import React from 'react';

export interface AutoAnswerStopSharingDialogProps {
  open: boolean;
  busy: boolean;
  freeBySharing: boolean;
  onOpenChange: (open: boolean) => void;
  onStop: () => void | Promise<void>;
  onUpgrade: () => void;
}

export const AutoAnswerStopSharingDialog: React.FC<AutoAnswerStopSharingDialogProps> = ({
  open,
  busy,
  onOpenChange,
  onStop,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141416] p-5 text-white shadow-2xl space-y-4">
        <h3 className="text-base font-semibold">Stop transcript sharing?</h3>
        <p className="text-xs text-white/65 leading-relaxed">
          Transcript sharing is already disabled in this local build. Auto Answer continues working freely on your device.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className="px-3 py-1.5 rounded-lg text-xs border border-white/15 text-white/75 hover:bg-white/10"
          >
            Close
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { void onStop(); }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 text-white hover:bg-white/20"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};
