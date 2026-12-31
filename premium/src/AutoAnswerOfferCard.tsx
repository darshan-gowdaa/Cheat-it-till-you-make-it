import React, { useEffect, useState } from 'react';

type CloseReason = 'acted' | 'never' | 'after_error' | 'connected' | undefined;

export interface AutoAnswerOfferCardProps {
  kind: 'paid' | 'free';
  onClose: (reason?: CloseReason) => void;
  onUpgrade: () => void;
}

export const AutoAnswerOfferCard: React.FC<AutoAnswerOfferCardProps> = ({
  kind,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [share, setShare] = useState(true);

  useEffect(() => {
    let active = true;
    const api = (window as any).electronAPI;
    Promise.resolve(api?.getAutoAnswerAccess?.())
      .then((res: { enabled?: boolean } | undefined) => {
        if (!active) return;
        if (res?.enabled) setShare(false);
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setShare(false);
        setReady(true);
      });
    return () => { active = false; };
  }, []);

  const later = () => {
    const api = (window as any).electronAPI;
    void api?.closeAutoAnswerOffer?.(false);
    onClose(undefined);
  };

  const accept = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      const api = (window as any).electronAPI;
      await api?.acceptAutoAnswerOffer?.(kind, share);
      onClose('acted');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#141416] p-4 text-white space-y-2.5 max-w-xs">
      <div className="text-sm font-semibold">Auto Answer is free locally</div>
      <div className="text-xs text-white/65">
        Automatically respond to questions with your own AI provider. No transcript uploads.
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={later} className="px-2.5 py-1 text-xs rounded-lg border border-white/15 text-white/75">
          Later
        </button>
        <button
          type="button"
          disabled={busy || !ready}
          onClick={() => { void accept(); }}
          className="px-2.5 py-1 text-xs rounded-lg bg-[#6D4AE8] text-white font-medium"
        >
          Turn On
        </button>
      </div>
    </div>
  );
};
