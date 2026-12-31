import React from 'react';

export interface AutoAnswerAccessDialogProps {
  open: boolean;
  proOptIn: boolean;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onUpgrade: () => void;
  intro: boolean;
  sharingOn: boolean;
  onTurnOn: () => void | Promise<void>;
  onShare: () => void | Promise<void>;
}

export const AutoAnswerAccessDialog: React.FC<AutoAnswerAccessDialogProps> = ({
  open,
  busy,
  onOpenChange,
  onTurnOn,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141416] p-5 text-white shadow-2xl space-y-4">
        <h3 className="text-base font-semibold">Enable Auto Answer</h3>
        <p className="text-xs text-white/65 leading-relaxed">
          Auto Answer listens for questions from the other speaker and responds using your configured AI provider. Transcripts never leave your device.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className="px-3 py-1.5 rounded-lg text-xs border border-white/15 text-white/75 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { void onTurnOn(); }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#6D4AE8] text-white hover:opacity-90"
          >
            Turn On
          </button>
        </div>
      </div>
    </div>
  );
};
