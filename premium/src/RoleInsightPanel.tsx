import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Play,
  Square,
  Link2,
  FileText,
  Sparkles,
  History,
  Save,
} from 'lucide-react';

interface Requirement {
  id: string;
  text: string;
  category: string;
  priority: string;
  mandatory: boolean;
  status: 'matched' | 'partial' | 'gap' | 'needs_clarification';
  score: number;
  evidence?: string;
  gapNote?: string;
  clarificationQuestion?: string;
  clarificationAnswer?: string;
  userNote?: string;
}

interface Report {
  id: string;
  createdAt: string;
  updatedAt: string;
  resumeName: string;
  jdTitle: string;
  jdCompany: string;
  overallScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  requirements: Requirement[];
  outdated?: boolean;
}

export interface RoleInsightPanelProps {
  hasAccess: boolean;
  onNeedUpgrade: () => void;
  onGoToProfile: () => void;
}

const api = () => (window as any).electronAPI;

export const RoleInsightPanel: React.FC<RoleInsightPanelProps> = ({
  onGoToProfile,
}) => {
  const [status, setStatus] = useState<any>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [jdText, setJdText] = useState('');
  const [jdUrl, setJdUrl] = useState('');
  const [stage, setStage] = useState<string | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [claimDrafts, setClaimDrafts] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try {
      const [s, r, h] = await Promise.all([
        api()?.roleInsightGetStatus?.(),
        api()?.roleInsightGetReport?.(),
        api()?.roleInsightListHistory?.(),
      ]);
      if (s) setStatus(s);
      if (r?.success && r.report) setReport(r.report);
      if (h?.success && Array.isArray(h.history)) setHistory(h.history);
    } catch {
      // keep existing state
    }
  }, []);

  useEffect(() => {
    void refresh();
    const unsub = api()?.onRoleInsightProgress?.((p: { stage: string | null; analysing: boolean }) => {
      setStage(p?.stage ?? null);
      setAnalysing(Boolean(p?.analysing));
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [refresh]);

  const handlePasteJd = async () => {
    if (!jdText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api()?.roleInsightPasteJd?.(jdText.trim());
      if (res && res.success === false) setError(res.error || 'Failed to save job description.');
      else {
        setJdText('');
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportUrl = async () => {
    if (!jdUrl.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api()?.roleInsightImportJdUrl?.(jdUrl.trim());
      if (res && res.success === false) setError(res.error || 'Failed to import job URL.');
      else {
        setJdUrl('');
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyse = async () => {
    setError(null);
    setAnalysing(true);
    try {
      const res = await api()?.roleInsightAnalyse?.({});
      if (res?.success && res.report) {
        setReport(res.report);
        await refresh();
      } else if (res && res.success === false && !res.cancelled) {
        setError(res.error || 'Analysis failed. Make sure both a resume and job description are loaded.');
      }
    } finally {
      setAnalysing(false);
      setStage(null);
    }
  };

  const handleCorrection = async (reqId: string, kind: 'mark_matched' | 'mark_partial' | 'mark_gap') => {
    if (!report) return;
    const res = await api()?.roleInsightApplyCorrection?.({
      analysisId: report.id,
      requirementId: reqId,
      kind,
    });
    if (res?.success && res.report) setReport(res.report);
  };

  const handleSaveClaim = async (reqId: string) => {
    if (!report) return;
    const claim = (claimDrafts[reqId] ?? '').trim();
    if (!claim) return;
    const res = await api()?.roleInsightSaveToProfile?.({
      analysisId: report.id,
      requirementId: reqId,
      claim,
    });
    if (res?.success) {
      setClaimDrafts((prev) => ({ ...prev, [reqId]: '' }));
      await refresh();
    } else if (res?.error) {
      setError(res.error);
    }
  };

  const statusBadge = (s: Requirement['status']) => {
    if (s === 'matched') return { label: 'Matched', color: '#34d399', Icon: CheckCircle2 };
    if (s === 'partial') return { label: 'Partial', color: '#fbbf24', Icon: HelpCircle };
    if (s === 'gap') return { label: 'Gap', color: '#f87171', Icon: AlertCircle };
    return { label: 'Clarify', color: '#a78bfa', Icon: HelpCircle };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '8px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color="#a78bfa" /> Role Insight
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.65 }}>
            Local requirement extraction & resume match scoring.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {!status?.hasResume && (
            <button
              type="button"
              onClick={onGoToProfile}
              style={{
                fontSize: 12,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: 'inherit',
                cursor: 'pointer',
              }}
            >
              Upload Resume
            </button>
          )}
          {analysing ? (
            <button
              type="button"
              onClick={() => { void api()?.roleInsightCancel?.(); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid rgba(248,113,113,0.4)',
                background: 'rgba(248,113,113,0.15)',
                color: '#f87171',
                cursor: 'pointer',
              }}
            >
              <Square size={12} /> Cancel
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => { void handleAnalyse(); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                padding: '6px 12px',
                borderRadius: 8,
                border: 'none',
                background: '#6D4AE8',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              <Play size={12} /> Analyse Match
            </button>
          )}
        </div>
      </div>

      {stage && (
        <div style={{ fontSize: 12, color: '#a78bfa' }}>{stage}...</div>
      )}
      {error && (
        <div style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
          {error}
        </div>
      )}

      {/* Quick JD Input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Link2 size={13} style={{ position: 'absolute', left: 10, top: 9, opacity: 0.5 }} />
            <input
              type="url"
              value={jdUrl}
              onChange={(e) => setJdUrl(e.target.value)}
              placeholder="Import job posting URL..."
              style={{
                width: '100%',
                padding: '6px 10px 6px 28px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.1)',
                background: 'transparent',
                color: 'inherit',
                fontSize: 12,
              }}
            />
          </div>
          <button
            type="button"
            disabled={busy || !jdUrl.trim()}
            onClick={() => { void handleImportUrl(); }}
            style={{ fontSize: 12, padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'inherit', cursor: 'pointer' }}
          >
            Import URL
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <FileText size={13} style={{ position: 'absolute', left: 10, top: 9, opacity: 0.5 }} />
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={3}
              placeholder="Or paste job description text here..."
              style={{
                width: '100%',
                padding: '6px 10px 6px 28px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.1)',
                background: 'transparent',
                color: 'inherit',
                fontSize: 12,
                resize: 'vertical',
              }}
            />
          </div>
          <button
            type="button"
            disabled={busy || !jdText.trim()}
            onClick={() => { void handlePasteJd(); }}
            style={{ fontSize: 12, padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: 'inherit', cursor: 'pointer' }}
          >
            Save JD
          </button>
        </div>
      </div>

      {/* Report */}
      {report && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {report.jdTitle || 'Target Role'}{report.jdCompany ? ` · ${report.jdCompany}` : ''}
              </div>
              <div style={{ fontSize: 12, opacity: 0.65, marginTop: 2 }}>{report.summary}</div>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: report.overallScore >= 70 ? '#34d399' : report.overallScore >= 45 ? '#fbbf24' : '#f87171' }}>
              {report.overallScore}%
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {report.requirements.map((req) => {
              const badge = statusBadge(req.status);
              const BadgeIcon = badge.Icon;
              return (
                <div key={req.id} style={{ padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, flex: 1 }}>{req.text}</div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, color: badge.color, whiteSpace: 'nowrap' }}>
                      <BadgeIcon size={12} /> {badge.label} ({req.score}%)
                    </span>
                  </div>
                  {req.evidence && (
                    <div style={{ fontSize: 11, opacity: 0.7 }}>Evidence: {req.evidence}</div>
                  )}
                  {req.gapNote && req.status === 'gap' && (
                    <div style={{ fontSize: 11, color: '#f87171' }}>{req.gapNote}</div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                    <button type="button" onClick={() => { void handleCorrection(req.id, 'mark_matched'); }} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, border: '1px solid rgba(52,211,153,0.35)', background: 'rgba(52,211,153,0.1)', color: '#34d399', cursor: 'pointer' }}>Mark Matched</button>
                    <button type="button" onClick={() => { void handleCorrection(req.id, 'mark_partial'); }} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, border: '1px solid rgba(251,191,36,0.35)', background: 'rgba(251,191,36,0.1)', color: '#fbbf24', cursor: 'pointer' }}>Partial</button>
                    <button type="button" onClick={() => { void handleCorrection(req.id, 'mark_gap'); }} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, border: '1px solid rgba(248,113,113,0.35)', background: 'rgba(248,113,113,0.1)', color: '#f87171', cursor: 'pointer' }}>Gap</button>
                    <div style={{ display: 'flex', gap: 4, flex: 1, minWidth: 180 }}>
                      <input
                        type="text"
                        value={claimDrafts[req.id] ?? ''}
                        onChange={(e) => setClaimDrafts((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="Add proof to save to profile..."
                        style={{ flex: 1, fontSize: 11, padding: '3px 6px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)', background: 'transparent', color: 'inherit' }}
                      />
                      <button
                        type="button"
                        onClick={() => { void handleSaveClaim(req.id); }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, padding: '3px 7px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.06)', color: 'inherit', cursor: 'pointer' }}
                      >
                        <Save size={11} /> Save
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.6, display: 'flex', alignItems: 'center', gap: 5 }}>
            <History size={12} /> Recent Analyses
          </div>
          {history.slice(0, 5).map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={async () => {
                const res = await api()?.roleInsightGetReport?.(h.id);
                if (res?.success && res.report) setReport(res.report);
              }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.07)',
                background: 'rgba(255,255,255,0.02)',
                color: 'inherit',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span>{h.jdTitle || 'Untitled'}{h.jdCompany ? ` · ${h.jdCompany}` : ''}</span>
              <span style={{ opacity: 0.7 }}>{h.overallScore}%</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
