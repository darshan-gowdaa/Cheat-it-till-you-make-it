import type {
  AutoAnswerAccess,
  AutoAnswerDecider,
  AutoAnswerDeciderOptions,
  AutoAnswerEngine,
  AutoAnswerEngineHost,
  AutoAnswerJudgeRequest,
  AutoAnswerModelInstall,
  AutoAnswerModelInstaller,
  AutoAnswerModelInstallerDeps,
  AutoAnswerPremium,
  AutoAnswerQuestion,
  AutoAnswerSavingsLedger,
  AutoAnswerThresholds,
  AutoAnswerUsage,
  AutoAnswerUsageDeps,
  TrainingConsent,
  TrainingOfferedMeeting,
  TrainingUploader,
  TrainingUploaderDeps,
} from '../../../electron/premium/autoAnswer';

const noop = (): void => { /* local no-op */ };

const QUESTION_START_RE = /^(?:what|how|why|when|where|who|which|can|could|would|will|do|does|did|is|are|was|were|have|has|had|should|shall|tell me|walk me|explain|describe|compare|design|implement|write|debug)\b/i;

function scoreQuestionHeuristic(raw: string): { isQuestion: boolean; confidence: number; answerability: number; dialogueAct: string } {
  const text = raw.trim();
  if (text.length < 10) return { isQuestion: false, confidence: 0, answerability: 0, dialogueAct: 'statement' };
  const wordCount = text.split(/\s+/).length;
  if (wordCount < 3) return { isQuestion: false, confidence: 0.1, answerability: 0.1, dialogueAct: 'short' };
  const hasQMark = text.includes('?');
  const startsQ = QUESTION_START_RE.test(text);
  const imperativePrompt = /\b(tell me about|walk me through|explain how|describe a time|design a|how would you|what is|what are|why did you|can you)\b/i.test(text);
  if (hasQMark && (startsQ || imperativePrompt || wordCount >= 5)) {
    return { isQuestion: true, confidence: 0.88, answerability: 0.85, dialogueAct: 'question' };
  }
  if (imperativePrompt) {
    return { isQuestion: true, confidence: 0.78, answerability: 0.8, dialogueAct: 'prompt' };
  }
  if (startsQ && wordCount >= 5) {
    return { isQuestion: true, confidence: 0.72, answerability: 0.72, dialogueAct: 'question' };
  }
  return { isQuestion: false, confidence: 0.25, answerability: 0.2, dialogueAct: 'statement' };
}

function createLocalEngine(host: AutoAnswerEngineHost, initialThresholds: AutoAnswerThresholds): AutoAnswerEngine {
  let _thresholds = initialThresholds;
  let pendingText = '';
  let lastSpeaker = '';
  let generation = 0;
  let manualPressSeq = 0;
  let heldForManual = false;
  let lastDispatchedText = '';

  const resetBuffer = () => {
    pendingText = '';
    lastSpeaker = '';
  };

  const evaluateBuffer = () => {
    if (!host.isEnabled() || !host.isMeetingActive() || !host.engineAccepting() || heldForManual) return;
    const text = pendingText.trim();
    if (!text || text === lastDispatchedText) return;
    const scored = scoreQuestionHeuristic(text);
    if (!scored.isQuestion) return;

    const currentGen = ++generation;
    const q: AutoAnswerQuestion = {
      id: `aa-${Date.now()}-${currentGen}`,
      text,
      confidence: scored.confidence,
      answerability: scored.answerability,
      dialogueAct: scored.dialogueAct,
      isFollowUp: lastDispatchedText.length > 0 && text.split(/\s+/).length <= 10,
      endpointSource: 'local_heuristic',
      candidateGeneration: currentGen,
    };

    host.noteCandidate?.(q.id, currentGen);
    lastDispatchedText = text;
    pendingText = '';

    void (async () => {
      if (host.judgeCandidate) {
        try {
          const decision = await host.judgeCandidate({ text, recentTurns: host.recentTurns() });
          if (decision && /\b(skip|no|ignore|false)\b/i.test(decision.trim())) {
            return;
          }
        } catch {
          // Proceed on heuristic match if judge fails
        }
      }
      if (!host.isEnabled() || !host.isMeetingActive() || currentGen !== generation) return;
      await host.dispatch(q, { reuseSpeculative: false });
    })();
  };

  return {
    setThresholds(t: AutoAnswerThresholds) { _thresholds = t; },
    onMeetingStart() { resetBuffer(); lastDispatchedText = ''; heldForManual = false; },
    onModeChanged() { resetBuffer(); },
    onMeetingStop() { resetBuffer(); heldForManual = false; },
    onEngineIdle() { /* ready for next turn */ },
    onProviderEndpoint() { evaluateBuffer(); },
    onLocalSpeechEnd() { evaluateBuffer(); },
    onLocalSpeechEndBeforeFinal() { /* wait for final transcript segment */ },
    onLocalSpeechStart() {
      if (host.answerStreamActive?.()) {
        host.cancelAutomaticAnswer?.('user_barge_in');
      }
    },
    onManualAnswerStarted(options?: { answersHeardSpeech?: boolean }): number {
      const id = ++manualPressSeq;
      if (options?.answersHeardSpeech) {
        heldForManual = true;
      }
      return id;
    },
    onManualPressOutcome(_press: number, answered: boolean) {
      heldForManual = false;
      if (!answered) evaluateBuffer();
    },
    ingest(segment) {
      if (!host.isEnabled() || !host.isMeetingActive()) return;
      const speaker = String(segment?.speaker ?? '').toLowerCase();
      // Only trigger on the other person's speech
      if (speaker === 'you' || speaker === 'user' || speaker === 'me' || speaker === 'mic') return;
      const text = String(segment?.text ?? '').trim();
      if (!text) return;
      if (speaker && speaker !== lastSpeaker) {
        lastSpeaker = speaker;
        pendingText = text;
      } else if (segment.final) {
        pendingText = `${pendingText} ${text}`.trim();
        evaluateBuffer();
      } else {
        pendingText = text;
      }
    },
  };
}

function createLocalDecider(o: AutoAnswerDeciderOptions): AutoAnswerDecider {
  return {
    async judgeCandidate(req: AutoAnswerJudgeRequest, signal?: AbortSignal): Promise<string | null> {
      const text = String((req as { text?: string })?.text ?? '');
      const scored = scoreQuestionHeuristic(text);
      if (!scored.isQuestion && scored.confidence < 0.3) {
        o.telemetry?.({
          name: 'auto_answer_decision',
          decisionMode: 'local_heuristic',
          decisionBackend: 'heuristic',
          escalated: false,
        });
        return 'no';
      }
      o.telemetry?.({
        name: 'auto_answer_decision',
        decisionMode: 'local_heuristic',
        decisionBackend: 'llm_judge',
        escalated: true,
      });
      return o.llmJudge(req, signal);
    },
    warmUp: noop,
    dispose: noop,
  };
}

function createLocalInstaller(_deps: AutoAnswerModelInstallerDeps): AutoAnswerModelInstaller {
  const statusObj: AutoAnswerModelInstall = { state: 'unsupported' };
  return {
    installedDir: () => null,
    previousDir: () => null,
    usableDir: () => null,
    pruneStale: noop,
    hadEarlierModel: () => false,
    linkBudgetLeft: () => false,
    status: () => statusObj,
    install: async () => statusObj,
    remove: noop,
  };
}

function createLocalSavingsLedger(): AutoAnswerSavingsLedger {
  let local = 0;
  let judged = 0;
  let tokensSpent = 0;
  return {
    recordJudgeCall(promptChars: number) {
      judged += 1;
      tokensSpent += Math.ceil(promptChars / 4);
    },
    recordLocalDecision() { local += 1; },
    markInstalled: noop,
    markRemoved: noop,
    flush: noop,
    summary: () => ({
      installedAt: null,
      before: { days: 7, judgeCalls: 0, tokens: 0, usd: 0 },
      after: {
        days: 1,
        moments: local + judged,
        local,
        judged,
        tokensSaved: local * 180,
        usdSaved: 0,
        tokensSpent,
        usdSpent: 0,
      },
      projection: null,
      reference: { model: 'local-heuristic', inPerM: 0, outPerM: 0, outTokensPerCall: 0, charsPerToken: 4 },
    }),
    wasRemovedAfterUse: () => false,
  };
}

function createNoopUploader(): TrainingUploader {
  return {
    meetingStarted: noop,
    noteAutoAnswerRan: noop,
    offerMeeting: noop,
    start: noop,
    stop: noop,
    flush: async () => { /* zero telemetry/transcript uploads */ },
    withdraw: noop,
  };
}

function createNoopUsage(_deps: AutoAnswerUsageDeps): AutoAnswerUsage {
  return {
    meetingStarted: noop,
    meetingEnded: noop,
    observe: noop,
    answerShown: noop,
    stopAwaitingAnswer: noop,
  };
}

export const autoAnswerPremium: AutoAnswerPremium = {
  available: true,
  createEngine: createLocalEngine,
  createUsageTelemetry: createNoopUsage,
  buildJudgePrompt(req: AutoAnswerJudgeRequest): string {
    const r = req as { text?: string; recentTurns?: Array<{ speaker?: string; text?: string }> };
    const turns = Array.isArray(r.recentTurns)
      ? r.recentTurns.slice(-6).map((t) => `${t.speaker ?? 'Speaker'}: ${t.text ?? ''}`).join('\n')
      : '';
    return `You decide if the other speaker just asked a real question meant for the user to answer right now.\nReply ONLY "yes" or "no".\n\nRecent context:\n${turns}\n\nLatest utterance:\n${r.text ?? ''}`;
  },
  acceptsLocalSpeechEndHint(sttProvider: string): boolean {
    return /whisper|local|parakeet|nemotron|cohere|rest/i.test(sttProvider);
  },
  autoAnswerAccess(_input: { proOrTrial: boolean; consent: unknown }): AutoAnswerAccess {
    return { allowed: true, basis: 'pro', uploads: false };
  },
  newTrainingConsent(now: Date = new Date()): TrainingConsent {
    return { version: 1, grantedAt: now.toISOString() };
  },
  createDecider: createLocalDecider,
  createModelInstaller: createLocalInstaller,
  createSavingsLedger: () => createLocalSavingsLedger(),
  createTrainingUploader: (_deps: TrainingUploaderDeps) => createNoopUploader(),
  setTrainingMeetingSink: noop,
  offerTrainingMeeting: (_m: TrainingOfferedMeeting) => { /* never uploads */ },
};
