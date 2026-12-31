import type BetterSqlite3 from 'better-sqlite3';
import type { KnowledgeOrchestratorBoundary, PromptAssemblyResult, SearchProvider } from '../../../electron/premium/contracts';
import type { KnowledgeDatabaseManager } from './KnowledgeDatabaseManager';
import {
  chunkDocument,
  extractTextFromFile,
  parseJobDescriptionHeuristic,
  parseResumeHeuristic,
  tokenizeKeywords,
} from './DocumentChunker';
import { NegotiationConversationTracker, textHasCompEvidence } from './NegotiationConversationTracker';
import { RoleInsightService } from './roleInsight/RoleInsightService';
import {
  DocType,
  type CompanyDossier,
  type KnowledgeDocumentRow,
  type StructuredJobFacts,
  type StructuredProfileFacts,
} from './types';

type GenerateFn = (contents: unknown[]) => Promise<string>;
type EmbedFn = (text: string) => Promise<number[]>;

const PRO_ACCESS_GLOBAL_KEY = '__nativelyKnowledgeProAccessV1__';

const INTRO_PATTERNS = [
  /\b(tell me about yourself|introduce yourself|walk me through your (?:background|resume|cv|experience)|give (?:me|us) a quick intro|who are you|your background)\b/i,
];

const GREETING_PATTERNS = [
  /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|how are you|nice to meet you)[!.,?\s]*$/i,
];

const FACTUAL_RECALL_PATTERNS = [
  /\b(your (?:resume|cv|background|experience|education|degree|skills|project|previous|last|current|role|job|company|cert)|where did you|when did you|how many years|which company|what did you build|what was your role)\b/i,
];

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

class CompanyResearchEngine {
  public searchProvider: (SearchProvider & { quotaExhausted?: boolean }) | null = null;
  private readonly db: KnowledgeDatabaseManager;
  private readonly getGenerateFn: () => GenerateFn | null;

  constructor(db: KnowledgeDatabaseManager, getGenerateFn: () => GenerateFn | null) {
    this.db = db;
    this.getGenerateFn = getGenerateFn;
  }

  public setSearchProvider(p: SearchProvider | null): void {
    this.searchProvider = (p as (SearchProvider & { quotaExhausted?: boolean }) | null) ?? null;
  }

  public getCachedDossier(company: string): CompanyDossier | null {
    return this.db.getCompanyDossier(company);
  }

  public async researchCompany(
    company: string,
    jdCtx: Partial<StructuredJobFacts> = {},
    forceRefresh = false,
  ): Promise<CompanyDossier | null> {
    const clean = company?.trim();
    if (!clean) return null;
    if (!forceRefresh) {
      const cached = this.getCachedDossier(clean);
      if (cached) return cached;
    }

    let sources: Array<{ title?: string; url?: string; snippet?: string }> = [];
    if (this.searchProvider) {
      try {
        const results = await this.searchProvider.search(
          `${clean} company overview products engineering culture ${jdCtx.title ?? ''}`.trim(),
        );
        if (Array.isArray(results)) {
          sources = results.slice(0, 6).map((r: any) => ({
            title: r?.title,
            url: r?.url ?? r?.link,
            snippet: r?.snippet ?? r?.content,
          }));
        }
      } catch {
        sources = [];
      }
    }

    let summary = sources.length
      ? sources.map((s) => `${s.title ?? 'Source'}: ${s.snippet ?? ''}`).join('\n').slice(0, 1200)
      : `Local research stub for ${clean}${jdCtx.title ? ` (${jdCtx.title})` : ''}. Add a search key or configure an LLM provider for richer summaries.`;

    const gen = this.getGenerateFn();
    if (gen && sources.length > 0) {
      try {
        const synthesized = await gen([
          `Summarize ${clean} concisely for an interview candidate based strictly on these search snippets. Keep it factual, 3-5 sentences:\n\n${sources
            .map((s) => `- ${s.title ?? ''}: ${s.snippet ?? ''} (${s.url ?? ''})`)
            .join('\n')}`,
        ]);
        if (synthesized?.trim()) summary = synthesized.trim();
      } catch {
        // Keep snippet summary
      }
    }

    const dossier: CompanyDossier = {
      company: clean,
      normalizedCompany: clean.toLowerCase(),
      summary,
      overview: summary,
      sources,
      interviewTips: [
        `Connect your concrete achievements to ${clean}'s ${jdCtx.title ?? 'target role'} priorities.`,
        'Prepare concise STAR examples backed by measurable outcomes.',
      ],
      updatedAt: new Date().toISOString(),
      cached: false,
    };
    this.db.saveCompanyDossier(dossier);
    return dossier;
  }
}

export class KnowledgeOrchestrator implements KnowledgeOrchestratorBoundary {
  public readonly db: KnowledgeDatabaseManager;
  public activeResume: (KnowledgeDocumentRow & { structured_data: StructuredProfileFacts | null }) | null = null;
  public activeJD: (KnowledgeDocumentRow & { structured_data: StructuredJobFacts | null }) | null = null;
  public customContext: { text?: unknown } | string | null = null;
  public persona: { text?: unknown } | string | null = null;

  private knowledgeModeEnabled = false;
  private generateFn: GenerateFn | null = null;
  private liveCoachingFn: GenerateFn | null = null;
  private embedFn: EmbedFn | null = null;
  private embedQueryFn: EmbedFn | null = null;
  private activeSpaceFn: (() => string | undefined) | null = null;
  private searchProviderResolver: (() => SearchProvider | null) | null = null;
  private companyResearchAllowedFn: (() => boolean) | null = null;
  private conversationContextProvider: (() => { recentInterviewerComp: boolean; lastInterviewerTurn?: string } | null) | null = null;
  private readonly negotiationTracker = new NegotiationConversationTracker();
  private readonly companyResearch: CompanyResearchEngine;
  private roleInsightService: RoleInsightService | null = null;
  private readonly ingestingTypes = new Set<string>();
  private lastNegotiationScript: Record<string, unknown> | null = null;
  private lastCoverLetter: Record<string, unknown> | null = null;

  public static setProAccessCheck(fn: () => boolean): void {
    (globalThis as Record<string, unknown>)[PRO_ACCESS_GLOBAL_KEY] = fn;
  }

  private static isProAllowed(): boolean {
    const fn = (globalThis as Record<string, unknown>)[PRO_ACCESS_GLOBAL_KEY];
    if (typeof fn === 'function') {
      try { return Boolean((fn as () => boolean)()); } catch { return true; }
    }
    return true;
  }

  constructor(db: KnowledgeDatabaseManager) {
    this.db = db;
    this.companyResearch = new CompanyResearchEngine(db, () => this.generateFn);
    this.reloadActiveDocs();
  }

  private reloadActiveDocs(): void {
    try {
      const r = this.db.getLatestDocument(DocType.RESUME);
      this.activeResume = r
        ? { ...r, structured_data: (r.structured_data as StructuredProfileFacts | null) ?? null }
        : null;
      const jd = this.db.getLatestDocument(DocType.JD);
      this.activeJD = jd
        ? { ...jd, structured_data: (jd.structured_data as StructuredJobFacts | null) ?? null }
        : null;
    } catch {
      this.activeResume = null;
      this.activeJD = null;
    }
  }

  public isKnowledgeModeSwitchedOn(): boolean {
    return this.knowledgeModeEnabled;
  }

  public isKnowledgeMode(): boolean {
    return (
      KnowledgeOrchestrator.isProAllowed() &&
      this.knowledgeModeEnabled &&
      Boolean(this.activeResume?.raw_text?.trim() || this.activeJD?.raw_text?.trim())
    );
  }

  public setKnowledgeMode(enabled: boolean): void {
    this.knowledgeModeEnabled = Boolean(enabled);
  }

  public setGenerateContentFn(fn: GenerateFn): void { this.generateFn = fn; }
  public setLiveCoachingContentFn(fn: GenerateFn): void { this.liveCoachingFn = fn; }
  public setEmbedFn(fn: EmbedFn): void { this.embedFn = fn; }
  public setEmbedWithMetadataFn(_fn: (text: string) => Promise<{ embedding: number[]; [k: string]: unknown }>): void { /* optional */ }
  public setEmbedBatchWithMetadataFn(_fn: (texts: string[]) => Promise<unknown[]>): void { /* optional */ }
  public setEmbedQueryFn(fn: EmbedFn): void { this.embedQueryFn = fn; }
  public setFastQueryEmbedFn(_fn: () => { dimensions: number | null; space: string | null; embed: (text: string) => Promise<number[] | null> }): void { /* optional */ }
  public setActiveSpaceFn(fn: () => string | undefined): void { this.activeSpaceFn = fn; }
  public setOneCallAtATimeFn(_fn: () => boolean): void { /* optional */ }
  public setAnswersAtOnceFn(_fn: () => number): void { /* optional */ }
  public setSearchProviderResolver(fn: () => SearchProvider | null): void {
    this.searchProviderResolver = fn;
    try { this.companyResearch.setSearchProvider(fn()); } catch { /* ignore */ }
  }
  public setCompanyResearchAllowedFn(fn: () => boolean): void { this.companyResearchAllowedFn = fn; }
  public setConversationContextProvider(fn: () => { recentInterviewerComp: boolean; lastInterviewerTurn?: string } | null): void {
    this.conversationContextProvider = fn;
  }
  public async ensureEmbeddingSpace(): Promise<void> { /* local SQLite needs no external setup */ }

  public attachRoleInsight(_sqliteDb: BetterSqlite3.Database): void {
    this.roleInsightService = new RoleInsightService(this.db, () => ({
      resume: this.activeResume,
      jd: this.activeJD,
    }));
  }

  public getRoleInsightService(): RoleInsightService | null {
    if (!this.roleInsightService) {
      this.roleInsightService = new RoleInsightService(this.db, () => ({
        resume: this.activeResume,
        jd: this.activeJD,
      }));
    }
    return this.roleInsightService;
  }

  public isIngesting(docType: DocType): boolean {
    return this.ingestingTypes.has(docType);
  }

  public getAOTPipeline(): { isRunning(): boolean } {
    return { isRunning: () => this.ingestingTypes.size > 0 };
  }

  public async ingestDocument(
    filePath: string,
    docType: DocType,
  ): Promise<{ success: boolean; error?: string; summary?: Record<string, unknown> }> {
    this.ingestingTypes.add(docType);
    try {
      const rawText = await extractTextFromFile(filePath);
      if (!rawText.trim()) {
        return { success: false, error: 'Document contained no readable text.' };
      }

      const structured =
        docType === DocType.RESUME
          ? parseResumeHeuristic(rawText)
          : parseJobDescriptionHeuristic(rawText);

      const saved = this.db.saveDocument(docType, filePath, rawText, structured as Record<string, unknown>);
      const chunks = chunkDocument(rawText);
      const space = this.activeSpaceFn?.() ?? undefined;

      const nodes: Array<{
        node_type: string;
        title: string;
        content: string;
        keywords: string[];
        embedding?: number[] | null;
        embedding_space?: string | null;
      }> = [];

      for (const ch of chunks) {
        let embedding: number[] | null = null;
        if (this.embedFn) {
          try {
            const vec = await this.embedFn(ch.content.slice(0, 1500));
            if (Array.isArray(vec) && vec.length > 0) embedding = vec;
          } catch {
            embedding = null;
          }
        }
        nodes.push({
          node_type: ch.nodeType,
          title: ch.title,
          content: ch.content,
          keywords: ch.keywords,
          embedding,
          embedding_space: embedding ? space ?? 'local' : null,
        });
      }
      this.db.replaceNodes(saved.id, nodes);
      this.reloadActiveDocs();
      this.knowledgeModeEnabled = true;

      return {
        success: true,
        summary: structured as Record<string, unknown>,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      this.ingestingTypes.delete(docType);
    }
  }

  public deleteDocumentsByType(docType: DocType): void {
    this.db.deleteDocumentsByType(docType);
    this.reloadActiveDocs();
    if (!this.activeResume && !this.activeJD) {
      this.knowledgeModeEnabled = false;
    }
  }

  public getStatus() {
    this.reloadActiveDocs();
    const r = this.activeResume?.structured_data;
    return {
      hasResume: Boolean(this.activeResume?.raw_text?.trim()),
      hasActiveJD: Boolean(this.activeJD?.raw_text?.trim()),
      activeMode: this.knowledgeModeEnabled,
      resumeSummary: r
        ? {
            name: r.name,
            role: r.role,
            totalExperienceYears: r.totalExperienceYears,
          }
        : undefined,
    };
  }

  public getProfileData(): Record<string, unknown> | null {
    this.reloadActiveDocs();
    if (!this.activeResume && !this.activeJD) return null;
    const extras = this.db.getUserProfileExtras();
    return {
      ...(this.activeResume?.structured_data ?? {}),
      hasResume: Boolean(this.activeResume?.raw_text?.trim()),
      hasActiveJD: Boolean(this.activeJD?.raw_text?.trim()),
      activeJD: this.activeJD?.structured_data ?? undefined,
      sourceUri: this.activeResume?.source_uri,
      jdSourceUri: this.activeJD?.source_uri,
      savedClaims: extras.savedClaims ?? [],
    };
  }

  public feedForDepthScoring(_text: string): void { /* local scoring hook */ }

  public feedInterviewerUtterance(text: string): void {
    if (text) this.negotiationTracker.ingestUtterance(text);
  }

  public beginMeeting(_meetingId: string): void {
    this.negotiationTracker.reset();
  }

  public getCompanyResearchEngine(): CompanyResearchEngine {
    if (this.searchProviderResolver) {
      try {
        const provider = this.searchProviderResolver();
        if (provider) this.companyResearch.setSearchProvider(provider);
      } catch {
        // ignore resolver error
      }
    }
    return this.companyResearch;
  }

  public getNegotiationTracker(): NegotiationConversationTracker {
    return this.negotiationTracker;
  }

  public resetNegotiationSession(): void {
    this.negotiationTracker.reset();
  }

  public getNegotiationScript(): Record<string, unknown> | null {
    return this.lastNegotiationScript;
  }

  public async generateNegotiationScriptOnDemand(): Promise<Record<string, unknown> | null> {
    const role = this.activeJD?.structured_data?.title ?? this.activeResume?.structured_data?.role ?? 'the role';
    const company = this.activeJD?.structured_data?.company ?? 'the company';
    const state = this.negotiationTracker.getState();
    let scriptText = `Thank you for the offer for ${role} at ${company}. I'm excited about the team and impact. Based on my background and market benchmarks for this scope, I was targeting closer to ${state.yourTarget ? `${state.currency} ${state.yourTarget.toLocaleString()}` : 'the top end of the band'}. Is there flexibility on base or equity?`;

    if (this.generateFn) {
      try {
        const prompt = `Draft a crisp, confident, collaborative salary negotiation script for ${role} at ${company}. Offer context: ${JSON.stringify(state)}. Profile summary: ${this.activeResume?.structured_data?.summary ?? ''}. Return plain text.`;
        const out = await this.generateFn([prompt]);
        if (out?.trim()) scriptText = out.trim();
      } catch {
        // fallback to heuristic script
      }
    }

    this.lastNegotiationScript = {
      exactScript: scriptText,
      tacticalNote: 'Anchor on scope and market data, pause after stating your number, and ask about total comp levers.',
      phase: state.phase,
      theirOffer: state.theirOffer,
      yourTarget: state.yourTarget,
      currency: state.currency,
      generatedAt: new Date().toISOString(),
    };
    return this.lastNegotiationScript;
  }

  public getCoverLetter(): Record<string, unknown> | null {
    return this.lastCoverLetter;
  }

  public async generateCoverLetterOnDemand(): Promise<Record<string, unknown> | null> {
    const name = this.activeResume?.structured_data?.name ?? 'Candidate';
    const role = this.activeJD?.structured_data?.title ?? 'the position';
    const company = this.activeJD?.structured_data?.company ?? 'your team';
    const skills = (this.activeResume?.structured_data?.skills ?? []).slice(0, 6).join(', ');
    let body = `Dear ${company} Hiring Team,\n\nI am excited to apply for ${role}. With hands-on experience in ${skills || 'relevant technologies'}, I bring strong execution and a track record of shipping reliable results.\n\nI would welcome the chance to discuss how my background fits ${company}'s goals.\n\nBest regards,\n${name}`;

    if (this.generateFn) {
      try {
        const prompt = `Write a sharp, grounded cover letter (3 short paragraphs) for ${role} at ${company}.\nResume:\n${(this.activeResume?.raw_text ?? '').slice(0, 3500)}\nJob description:\n${(this.activeJD?.raw_text ?? '').slice(0, 2500)}`;
        const out = await this.generateFn([prompt]);
        if (out?.trim()) body = out.trim();
      } catch {
        // keep template cover letter
      }
    }

    this.lastCoverLetter = {
      text: body,
      role,
      company,
      generatedAt: new Date().toISOString(),
    };
    return this.lastCoverLetter;
  }

  public async processQuestion(question: string): Promise<PromptAssemblyResult | null> {
    if (!this.isKnowledgeMode()) return null;
    const q = (question ?? '').trim();
    if (!q) return null;

    if (GREETING_PATTERNS.some((re) => re.test(q))) {
      return {
        isIntroQuestion: true,
        isBareGreeting: true,
        introResponse: 'Hi! Great to meet you — ready whenever you are.',
      };
    }

    // Live negotiation coaching
    const convCtx = this.conversationContextProvider?.() ?? null;
    const isComp = textHasCompEvidence(q) || Boolean(convCtx?.recentInterviewerComp);
    if (isComp) {
      this.negotiationTracker.ingestUtterance(q);
      const state = this.negotiationTracker.getState();
      let exactScript = state.yourTarget
        ? `I appreciate you sharing that. Based on scope and market data, I was hoping for closer to ${state.currency} ${state.yourTarget.toLocaleString()}. Is there flexibility in base or equity?`
        : 'Thank you for bringing up compensation. I am focused on the right total package for this scope — could you share the band budgeted for the role?';
      if (this.liveCoachingFn) {
        try {
          const out = await this.liveCoachingFn([
            `Give a 1-2 sentence confident live reply to this compensation turn: "${q}". Current offer state: ${JSON.stringify(state)}.`,
          ]);
          if (out?.trim()) exactScript = out.trim();
        } catch {
          // keep fallback
        }
      }
      return {
        liveNegotiationResponse: {
          exactScript,
          tacticalNote: 'State one calm number or ask for the band, then stop talking and let them respond.',
          currency: state.currency,
          theirOffer: state.theirOffer ?? undefined,
          yourTarget: state.yourTarget ?? undefined,
        },
      };
    }

    // Retrieve top matching chunks from local SQLite
    const nodes = this.db.getAllNodes();
    const qTokens = new Set(tokenizeKeywords(q));
    let qVec: number[] | null = null;
    if (this.embedQueryFn && nodes.some((n) => Array.isArray(n.embedding) && n.embedding.length > 0)) {
      try {
        const v = await this.embedQueryFn(q);
        if (Array.isArray(v) && v.length > 0) qVec = v;
      } catch {
        qVec = null;
      }
    }

    const scored = nodes
      .map((n) => {
        const kwOverlap = n.keywords.filter((k) => qTokens.has(k)).length;
        const kwScore = qTokens.size > 0 ? kwOverlap / qTokens.size : 0;
        const vecScore = qVec && n.embedding ? Math.max(0, cosineSimilarity(qVec, n.embedding)) : 0;
        return { node: n, score: vecScore > 0 ? vecScore * 0.7 + kwScore * 0.3 : kwScore };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const blocks: string[] = [];
    if (this.activeResume?.structured_data?.summary) {
      blocks.push(`[Candidate Summary]\n${this.activeResume.structured_data.summary}`);
    }
    if (this.activeJD?.structured_data?.title || this.activeJD?.structured_data?.company) {
      blocks.push(
        `[Target Role]\n${this.activeJD.structured_data.title ?? ''}${this.activeJD.structured_data.company ? ` at ${this.activeJD.structured_data.company}` : ''}`,
      );
    }
    for (const s of scored) {
      if (s.score > 0 || scored.length <= 3) {
        blocks.push(`[${s.node.title}]\n${s.node.content}`);
      }
    }
    if (blocks.length === 0 && this.activeResume?.raw_text) {
      blocks.push(`[Resume Excerpt]\n${this.activeResume.raw_text.slice(0, 1800)}`);
    }

    const isIntro = INTRO_PATTERNS.some((re) => re.test(q));
    const factualRecall = FACTUAL_RECALL_PATTERNS.some((re) => re.test(q));
    const contextBlock = blocks.join('\n\n').slice(0, 5000);
    const introResponse = isIntro && this.activeResume?.structured_data
      ? `I'm ${this.activeResume.structured_data.name ?? 'a candidate'}${this.activeResume.structured_data.role ? `, ${this.activeResume.structured_data.role}` : ''}${this.activeResume.structured_data.totalExperienceYears ? ` with ${this.activeResume.structured_data.totalExperienceYears}+ years of experience` : ''}. My focus spans ${(this.activeResume.structured_data.skills ?? []).slice(0, 5).join(', ')}.`
      : undefined;

    return {
      contextBlock,
      factualRecall,
      isIntroQuestion: isIntro,
      introResponse,
      systemPromptInjection: contextBlock
        ? 'Ground answers about the candidate directly in the provided Resume/JD context. Do not invent employers, titles, or metrics.'
        : undefined,
    };
  }

  public getGapAnalysis(): unknown { return this.getRoleInsightService()?.getReport() ?? null; }
  public getMockQuestions(): unknown[] { return []; }
  public getCultureMappings(): unknown[] { return []; }
}
