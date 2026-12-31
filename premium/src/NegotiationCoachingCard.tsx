import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

export interface NegotiationCoachingCardProps {
  tacticalNote: string;
  exactScript: string;
  showSilenceTimer: boolean;
  phase: string;
  theirOffer: number | null;
  yourTarget: number | null;
  currency: string;
  interfaceTheme?: unknown;
  isLightTheme: boolean;
  onSilenceTimerEnd: () => void;
}

export const NegotiationCoachingCard: React.FC<NegotiationCoachingCardProps> = ({
  tacticalNote,
  exactScript,
  showSilenceTimer,
  phase,
  theirOffer,
  yourTarget,
  currency,
  isLightTheme,
  onSilenceTimerEnd,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    if (!showSilenceTimer) return;
    setSecondsLeft(5);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          onSilenceTimerEnd?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [showSilenceTimer, exactScript, onSilenceTimerEnd]);

  const bg = isLightTheme ? 'rgba(255,255,255,0.92)' : 'rgba(20,20,24,0.92)';
  const fg = isLightTheme ? '#111111' : '#f4f4f5';
  const muted = isLightTheme ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
  const border = isLightTheme ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';

  return (
    <div
      style={{
        background: bg,
        color: fg,
        border: `1px solid ${border}`,
        borderRadius: 12,
        padding: '12px 14px',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#a78bfa' }}>
          Negotiation Coach · {phase || 'live'}
        </span>
        {showSilenceTimer && secondsLeft > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#fbbf24' }}>
            <Clock size={12} /> Pause {secondsLeft}s
          </span>
        )}
      </div>

      {(theirOffer != null || yourTarget != null) && (
        <div style={{ display: 'flex', gap: 12, fontSize: 11, color: muted }}>
          {theirOffer != null && (
            <span>Offer: <strong style={{ color: fg }}>{currency} {theirOffer.toLocaleString()}</strong></span>
          )}
          {yourTarget != null && (
            <span>Target: <strong style={{ color: '#34d399' }}>{currency} {yourTarget.toLocaleString()}</strong></span>
          )}
        </div>
      )}

      {exactScript && (
        <div style={{ fontSize: 13, lineHeight: 1.45, fontWeight: 500 }}>
          “{exactScript}”
        </div>
      )}

      {tacticalNote && (
        <div style={{ fontSize: 11, lineHeight: 1.4, color: muted }}>
          {tacticalNote}
        </div>
      )}
    </div>
  );
};
