export const MIN_PEAK: number;
export const QUIET_MS: number;
export const QUIET_AFTER_SIGNAL_MS: number;
export const QUIET_SAME_CONTAINER_MS: number;
export const WINDOW_MS: number;
export const HITS_REQUIRED: number;
export const SWITCH_COOLDOWN_MS: number;

export interface OutputRouteObservation {
  nowMs: number;
  quietSinceMs: number;
  heardSignal: boolean;
  capturedId: string;
  capturedContainerId?: string;
  explicit: boolean;
  defaultId: string;
  commsId: string;
  peaks: { id: string; peak: number; containerId?: string }[];
}

export type OutputRouteDecision =
  | { type: 'none' }
  | { type: 'switch' | 'warn'; deviceId: string };

export class OutputRouteMismatchDetector {
  constructor();
  reset(): void;
  /** Devices already warned about in this meeting. */
  readonly warned: ReadonlySet<string>;
  observe(s: OutputRouteObservation): OutputRouteDecision;
}
