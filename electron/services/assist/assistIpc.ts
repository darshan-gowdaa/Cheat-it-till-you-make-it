// assistIpc.ts
//
// The renderer's way in to the assist features (AssistService). Registered
// once from ipcHandlers, like registerDiagramIpc. Every handler answers
// without throwing: a failure comes back as an empty result or `{ ok: false }`
// with the cause in words.

import { observeMeetingDeletes } from '../../db/meetingDeleteObservers';
import { getAssistService } from './AssistService';

type SafeHandle = (channel: string, listener: (event: any, ...args: any[]) => any) => void;

export function registerAssistIpc(
  safeHandle: SafeHandle,
  opts: {
    getSetting(key: string): unknown;
    setSetting(key: string, value: unknown): boolean;
  },
): void {
  const svc = () => getAssistService();
  observeMeetingDeletes((target) => ({ commit: () => svc()?.meetingsDeleted(target), abort: () => {} }));

  safeHandle('assist:get-daily-brief', async (_e, events: unknown) => {
    try { return svc()?.getDailyBrief(events as any) ?? { meetings: [] }; } catch { return { meetings: [] }; }
  });
  safeHandle('assist:get-meeting-brief', async (_e, event: unknown, o?: { refresh?: boolean }) => {
    const s = svc();
    if (!s) return { ok: false, error: 'Cheat it till you make it! is still starting. Try again in a moment.' };
    try {
      return { ok: true, brief: await s.getMeetingBrief(event as any, { refresh: o?.refresh === true }) };
    } catch {
      return { ok: false, error: 'The brief could not be put together for this event.' };
    }
  });
  safeHandle('assist:get-catch-up', async () => {
    try { return svc()?.getCatchUp() ?? null; } catch { return null; }
  });
  safeHandle('assist:dismiss-catch-up', async (_e, key: unknown) => {
    if (typeof key !== 'string') return { ok: false };
    try { svc()?.dismissCatchUp(key); return { ok: true }; } catch { return { ok: false }; }
  });
  safeHandle('assist:get-live-recap', async () => {
    try { return svc()?.getLiveRecap() ?? null; } catch { return null; }
  });
  safeHandle('assist:dismiss-live-recap', async () => {
    try { svc()?.dismissLiveRecap(); } catch { /* nothing to hide */ }
    return { ok: true };
  });
  // Settings › Calendar: the catch-up after back-to-back meetings. Unset = on.
  safeHandle('assist:get-catch-up-enabled', async () => opts.getSetting('assistCatchUpEnabled') !== false);
  safeHandle('assist:set-catch-up-enabled', async (_e, on: unknown) => {
    if (typeof on !== 'boolean') return { success: false };
    if (!opts.setSetting('assistCatchUpEnabled', on)) return { success: false, error: 'settings_store_degraded' };
    return { success: true };
  });
}
