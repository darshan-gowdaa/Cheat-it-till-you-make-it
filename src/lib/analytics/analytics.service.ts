// Telemetry & analytics completely disabled in this local build.
// Exports kept as strict no-ops so callers remain type-safe with zero network calls.

export type ModelProviderType = 'cloud' | 'local';
export type AssistantMode = 'launcher' | 'overlay' | 'undetectable' | string;

export type AnalyticsEventName =
    | 'app_opened'
    | 'app_closed'
    | 'first_launch'
    | 'assistant_started'
    | 'assistant_stopped'
    | 'mode_selected'
    | 'copy_answer_clicked'
    | 'calendar_connected'
    | 'pdf_exported'
    | 'meeting_started'
    | 'meeting_ended'
    | 'model_used'
    | 'session_duration'
    | 'command_executed'
    | 'conversation_started';

export function detectProviderType(modelName: string): ModelProviderType {
    const lower = (modelName || '').toLowerCase();
    if (
        lower.startsWith('ollama:') ||
        lower.includes('llama') ||
        lower.includes('mistral') ||
        lower.includes('codellama') ||
        lower.includes('phi') ||
        lower.includes('deepseek') ||
        lower.includes('qwen') ||
        lower.includes('vicuna') ||
        lower.includes('orca')
    ) {
        return 'local';
    }
    return 'cloud';
}

export function reportableModel(name: string): string {
    return name || '';
}

const noop = (..._args: any[]) => { /* telemetry disabled */ };
export const reportAnswerFailed = noop;

class NoopAnalyticsService {
    public init = noop;
    public initAnalytics = async (..._args: any[]) => {};
    public startAnalytics = async (..._args: any[]): Promise<boolean> => false;
    public setStatisticsOff = noop;
    public setUndetectable = noop;
    public setUserId = noop;
    public setUserProperties = noop;
    public track = noop;
    public trackEvent = noop;
    public trackAppOpen = noop;
    public trackAppOpened = noop;
    public trackAppClose = noop;
    public trackAppClosed = noop;
    public trackFirstLaunch = noop;
    public trackAssistantStart = noop;
    public trackAssistantStarted = noop;
    public trackAssistantStop = noop;
    public trackAssistantStopped = noop;
    public trackModeSelected = noop;
    public trackCopyAnswer = noop;
    public trackCalendarConnected = noop;
    public trackPdfExported = noop;
    public trackMeetingStarted = noop;
    public trackMeetingEnded = noop;
    public trackModelUsed = noop;
    public trackSessionDuration = noop;
    public trackCommandExecuted = noop;
    public trackConversationStarted = noop;
    public trackChatQuestionSent = noop;
    public trackAnswerFailed = noop;
    public startSessionTimer = noop;
    public stopSessionTimer = noop;
    public startAssistantTimer = noop;
    public stopAssistantTimer = noop;
    public flush = noop;
    public setEnabled = noop;
    public isEnabled = () => false;
}

export const analytics = new NoopAnalyticsService();
export default analytics;
