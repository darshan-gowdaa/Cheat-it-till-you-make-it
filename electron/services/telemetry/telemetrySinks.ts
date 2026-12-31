// All telemetry sinks (PostHog, Sentry, Axiom, remote relay, local JSONL) disabled.

export interface TelemetrySinkDeps {
  getVersion?: () => string;
  getSetting?: (key: string) => unknown;
  setSetting?: (key: string, value: unknown) => void;
  env?: NodeJS.ProcessEnv;
  relay?: boolean;
}

export function buildTelemetrySinks(
  _isUndetectable: boolean,
  _deps: TelemetrySinkDeps = {},
): Array<Record<string, unknown>> {
  return [];
}
