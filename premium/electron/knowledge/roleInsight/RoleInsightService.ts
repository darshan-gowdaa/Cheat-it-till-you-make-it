import crypto from 'node:crypto';
import type { KnowledgeDatabaseManager } from '../KnowledgeDatabaseManager';
import { tokenizeKeywords } from '../DocumentChunker';
import type {
  RoleInsightReport,
  RoleInsightRequirement,
  StructuredJobFacts,
  StructuredProfileFacts,
} from '../types';

export class AnalysisCancelledError extends Error {
  constructor(message = 'Role Insight analysis cancelled.') {
    super(message);
    this.name = 'AnalysisCancelledError';
  }
}

export class MissingSourceError extends Error {
  public readonly missing: string[];
  constructor(missing: string[], message?: string) {
    super(message ?? `Missing required sources: ${missing.join(', ')}`);
    this.name = 'MissingSourceError';
    this.missing = missing;
  }
}

function hashText(text: string): string {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
}

function extractRequirements(jdText: string, jdFacts?: StructuredJobFacts | null): string[] {
  const fromFacts = Array.isArray(jdFacts?.requirements) ? jdFacts!.requirements : [];
  if (fromFacts.length >= 3) return fromFacts.slice(0, 20);
  const lines = jdText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bullets = lines
    .filter((l) => /^[-•*\d.)]+\s+/.test(l))
    .map((l) => l.replace(/^[-•*\d.)]+\s+/, '').trim())
    .filter((l) => l.length >= 15 && l.length <= 260);
  if (bullets.length > 0) return bullets.slice(0, 20);
  return lines
    .filter((l) => /\b(must|require|proficien|experience|familiar|strong|knowledge|ability|degree|years?)\b/i.test(l) && l.length >= 20)
    .slice(0, 15);
}

function categorize(text: string): RoleInsightRequirement['category'] {
  if (/\b(degree|bachelor|master|phd|bs|ms|university|computer science)\b/i.test(text)) return 'education';
  if (/\b(communication|collaborat|mentor|leadership|stakeholder|cross-functional|ownership)\b/i.test(text)) return 'soft';
  if (/\b(\d+\+?\s*years?|led|built|scaled|delivered|shipped|track record)\b/i.test(text)) return 'experience';
  if (/\b(typescript|javascript|python|java|go|rust|sql|react|node|aws|gcp|azure|docker|kubernetes|api|llm|ml|system|architecture)\b/i.test(text)) return 'technical';
  return 'domain';
}

export class RoleInsightService {
  private readonly db: KnowledgeDatabaseManager;
  private readonly getDocs: () => {
    resume: { raw_text?: string | null; structured_data?: StructuredProfileFacts | null; source_uri?: string } | null;
    jd: { raw_text?: string | null; structured_data?: StructuredJobFacts | null; source_uri?: string } | null;
  };
  private analysing = false;
  private stage: string | null = null;
  private cancelled = false;
  private lastError: { diagnosticId?: string; message?: string } | null = null;
  private onProgress?: (payload: { stage: string | null; analysing: boolean }) => void;

  constructor(
    db: KnowledgeDatabaseManager,
    getDocs: () => {
      resume: { raw_text?: string | null; structured_data?: StructuredProfileFacts | null; source_uri?: string } | null;
      jd: { raw_text?: string | null; structured_data?: StructuredJobFacts | null; source_uri?: string } | null;
    },
    onProgress?: (payload: { stage: string | null; analysing: boolean }) => void,
  ) {
    this.db = db;
    this.getDocs = getDocs;
    this.onProgress = onProgress;
  }

  public setProgressListener(fn: (payload: { stage: string | null; analysing: boolean }) => void): void {
    this.onProgress = fn;
  }

  private emitProgress(stage: string | null, analysing: boolean): void {
    this.stage = stage;
    this.analysing = analysing;
    try { this.onProgress?.({ stage, analysing }); } catch { /* ignore listener error */ }
  }

  private isOutdated(report: RoleInsightReport | null): { outdated: boolean; reasons: string[] } {
    if (!report) return { outdated: false, reasons: [] };
    const { resume, jd } = this.getDocs();
    const reasons: string[] = [];
    if (resume?.raw_text && report.sourceHashes?.resumeHash && hashText(resume.raw_text) !== report.sourceHashes.resumeHash) {
      reasons.push('Resume updated since last analysis');
    }
    if (jd?.raw_text && report.sourceHashes?.jdHash && hashText(jd.raw_text) !== report.sourceHashes.jdHash) {
      reasons.push('Job description updated since last analysis');
    }
    return { outdated: reasons.length > 0, reasons };
  }

  public getStatus() {
    const { resume, jd } = this.getDocs();
    const report = this.db.getRoleInsightReport<RoleInsightReport>();
    const outdatedInfo = this.isOutdated(report);
    return {
      hasResume: Boolean(resume?.raw_text?.trim()),
      hasJobDescription: Boolean(jd?.raw_text?.trim()),
      hasAnalysis: Boolean(report),
      analysing: this.analysing,
      stage: this.stage,
      outdated: outdatedInfo.outdated,
      outdatedReasons: outdatedInfo.reasons,
      resumeName: resume?.structured_data?.name ?? resume?.source_uri ?? '',
      jdTitle: jd?.structured_data?.title ?? '',
      jdCompany: jd?.structured_data?.company ?? '',
    };
  }

  public getReport(analysisId?: string): RoleInsightReport | null {
    const report = this.db.getRoleInsightReport<RoleInsightReport>(analysisId);
    if (!report) return null;
    const { outdated, reasons } = this.isOutdated(report);
    return { ...report, outdated, outdatedReasons: reasons };
  }

  public maybeAutoRefresh(): boolean {
    return false;
  }

  public listHistory(limit = 20) {
    return this.db.listRoleInsightHistory(limit);
  }

  public getLastError() {
    return this.lastError;
  }

  public cancel(): void {
    this.cancelled = true;
    this.emitProgress(null, false);
  }

  public async analyse(opts: { jobUrl?: string; skipExternalVerification?: boolean } = {}): Promise<RoleInsightReport> {
    this.cancelled = false;
    this.lastError = null;
    const { resume, jd } = this.getDocs();
    const missing: string[] = [];
    if (!resume?.raw_text?.trim()) missing.push('resume');
    if (!jd?.raw_text?.trim()) missing.push('job_description');
    if (missing.length > 0) {
      throw new MissingSourceError(missing);
    }

    this.emitProgress('Extracting job requirements', true);
    const resumeText = resume!.raw_text!;
    const jdText = jd!.raw_text!;
    const resumeTokens = new Set(tokenizeKeywords(resumeText));
    const resumeLines = resumeText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 12);

    if (this.cancelled) throw new AnalysisCancelledError();

    const rawReqs = extractRequirements(jdText, jd?.structured_data);
    this.emitProgress('Matching requirements against profile', true);

    const requirements: RoleInsightRequirement[] = rawReqs.map((text, idx) => {
      const reqTokens = tokenizeKeywords(text);
      const matchedTokens = reqTokens.filter((t) => resumeTokens.has(t));
      const ratio = reqTokens.length > 0 ? matchedTokens.length / reqTokens.length : 0;
      const mandatory = /\b(must|required|minimum|essential|mandatory|\d+\+?\s*years?)\b/i.test(text);
      const priority: RoleInsightRequirement['priority'] = mandatory ? 'high' : idx < 6 ? 'high' : idx < 12 ? 'medium' : 'low';
      const status: RoleInsightRequirement['status'] =
        ratio >= 0.55 ? 'matched' : ratio >= 0.25 ? 'partial' : reqTokens.length <= 2 ? 'needs_clarification' : 'gap';

      let bestLine = '';
      let bestHits = 0;
      for (const line of resumeLines) {
        const lower = line.toLowerCase();
        const hits = matchedTokens.filter((t) => lower.includes(t)).length;
        if (hits > bestHits) {
          bestHits = hits;
          bestLine = line;
        }
      }

      return {
        id: `req-${idx + 1}`,
        text,
        category: categorize(text),
        priority,
        mandatory,
        status,
        score: Math.round(Math.min(1, ratio * 1.25) * 100),
        evidence: bestLine ? bestLine.slice(0, 220) : undefined,
        gapNote: status === 'gap' ? `Missing clear evidence for: ${reqTokens.slice(0, 4).join(', ')}` : undefined,
        clarificationQuestion:
          status === 'gap' || status === 'needs_clarification'
            ? `Do you have hands-on examples demonstrating: "${text.slice(0, 120)}"?`
            : undefined,
      };
    });

    if (this.cancelled) throw new AnalysisCancelledError();

    const overallScore = requirements.length
      ? Math.round(requirements.reduce((acc, r) => acc + r.score, 0) / requirements.length)
      : 0;
    const strengths = requirements.filter((r) => r.status === 'matched').slice(0, 5).map((r) => r.text);
    const gaps = requirements.filter((r) => r.status === 'gap').slice(0, 5).map((r) => r.text);
    const now = new Date().toISOString();
    const report: RoleInsightReport = {
      id: `ri-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: now,
      updatedAt: now,
      resumeName: resume?.structured_data?.name ?? resume?.source_uri ?? 'Resume',
      jdTitle: jd?.structured_data?.title ?? 'Target Role',
      jdCompany: jd?.structured_data?.company ?? '',
      jobUrl: opts.jobUrl ?? jd?.structured_data?.url,
      overallScore,
      summary: `Local keyword & evidence match across ${requirements.length} extracted requirements: ${strengths.length} strong matches, ${gaps.length} gaps.`,
      strengths,
      gaps,
      requirements,
      outdated: false,
      outdatedReasons: [],
      sourceHashes: { resumeHash: hashText(resumeText), jdHash: hashText(jdText) },
    };

    this.db.saveRoleInsightReport(report as unknown as Record<string, unknown> & { id: string });
    this.emitProgress(null, false);
    return report;
  }

  public applyCorrection(args: {
    analysisId: string;
    requirementId: string | null;
    kind: string;
    detail?: string;
    evidenceText?: string;
    priority?: RoleInsightRequirement['priority'];
    mandatory?: boolean;
    evidenceId?: string;
  }): RoleInsightReport | null {
    const report = this.getReport(args.analysisId);
    if (!report) return null;
    if (args.requirementId) {
      const req = report.requirements.find((r) => r.id === args.requirementId);
      if (req) {
        if (args.kind === 'mark_matched' || args.kind === 'matched') {
          req.status = 'matched';
          req.score = 100;
        } else if (args.kind === 'mark_partial' || args.kind === 'partial') {
          req.status = 'partial';
          req.score = 60;
        } else if (args.kind === 'mark_gap' || args.kind === 'gap') {
          req.status = 'gap';
          req.score = 0;
        }
        if (args.evidenceText) req.evidence = args.evidenceText;
        if (args.detail) req.userNote = args.detail;
        if (args.priority) req.priority = args.priority;
        if (typeof args.mandatory === 'boolean') req.mandatory = args.mandatory;
        if (args.evidenceId) req.evidenceId = args.evidenceId;
      }
    }
    report.overallScore = report.requirements.length
      ? Math.round(report.requirements.reduce((acc, r) => acc + r.score, 0) / report.requirements.length)
      : 0;
    report.updatedAt = new Date().toISOString();
    this.db.saveRoleInsightReport(report as unknown as Record<string, unknown> & { id: string });
    return report;
  }

  public answerClarification(args: {
    analysisId: string;
    requirementId: string;
    answer: string;
    detail?: string;
  }): RoleInsightReport | null {
    const report = this.getReport(args.analysisId);
    if (!report) return null;
    const req = report.requirements.find((r) => r.id === args.requirementId);
    if (!req) return report;
    req.clarificationAnswer = args.answer;
    if (args.detail) req.userNote = args.detail;
    const yes = /^(yes|true|matched|strong|have)/i.test(args.answer.trim());
    if (yes) {
      req.status = 'matched';
      req.score = 90;
      if (args.detail) req.evidence = args.detail;
    } else if (/partial|some|limited/i.test(args.answer)) {
      req.status = 'partial';
      req.score = 55;
    }
    report.overallScore = report.requirements.length
      ? Math.round(report.requirements.reduce((acc, r) => acc + r.score, 0) / report.requirements.length)
      : 0;
    report.updatedAt = new Date().toISOString();
    this.db.saveRoleInsightReport(report as unknown as Record<string, unknown> & { id: string });
    return report;
  }

  public async saveToProfile(args: {
    analysisId: string;
    requirementId: string;
    claim: string;
  }): Promise<{ success: boolean; error?: string }> {
    const trimmed = args.claim?.trim();
    if (!trimmed) return { success: false, error: 'Claim cannot be empty' };
    const extras = this.db.getUserProfileExtras();
    const savedClaims = Array.isArray(extras.savedClaims) ? (extras.savedClaims as Array<Record<string, unknown>>) : [];
    savedClaims.push({
      analysisId: args.analysisId,
      requirementId: args.requirementId,
      claim: trimmed,
      savedAt: new Date().toISOString(),
    });
    this.db.setUserProfileExtras({ savedClaims });
    this.applyCorrection({
      analysisId: args.analysisId,
      requirementId: args.requirementId,
      kind: 'mark_matched',
      evidenceText: trimmed,
    });
    return { success: true };
  }
}
