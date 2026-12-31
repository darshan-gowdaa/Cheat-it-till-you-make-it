import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2, Check, FileUp, Sparkles, BookOpen } from 'lucide-react';
import { useResolvedTheme } from '../../src/hooks/useResolvedTheme';

interface ModeRecord {
  id: string;
  name: string;
  templateType?: string;
  template_type?: string;
  customContext?: string;
  custom_context?: string;
  isBuiltin?: boolean;
  is_builtin?: number | boolean;
}

interface NoteSection {
  id: string;
  title: string;
  description: string;
}

interface ReferenceFile {
  id: string;
  fileName?: string;
  file_name?: string;
  name?: string;
  status?: string;
}

const TEMPLATE_TYPES = [
  { id: 'general', label: 'General' },
  { id: 'interview', label: 'Interview' },
  { id: 'technical', label: 'Technical' },
  { id: 'sales', label: 'Sales' },
  { id: 'recruiting', label: 'Recruiting' },
  { id: 'meet', label: 'Team Meet' },
  { id: 'lecture', label: 'Lecture' },
  { id: 'seminar', label: 'Seminar' },
  { id: 'call_center', label: 'Call Center' },
];

const api = () => (window as any).electronAPI;

const ModesSettings: React.FC<{
  onClose?: () => void;
  isPremium?: boolean;
  isLoaded?: boolean;
  isTrialActive?: boolean;
  onOpenNativelyAPI?: () => void;
}> = ({ onClose }) => {
  const theme = useResolvedTheme();
  const isLight = theme === 'light';

  const [modes, setModes] = useState<ModeRecord[]>([]);
  const [activeModeId, setActiveModeId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftPrompts, setDraftPrompts] = useState<Record<string, string>>({});
  const [noteSections, setNoteSections] = useState<NoteSection[]>([]);
  const [refFiles, setRefFiles] = useState<ReferenceFile[]>([]);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');
  const [showAddSection, setShowAddSection] = useState(false);
  const [brief, setBrief] = useState('');
  const [creatingFromBrief, setCreatingFromBrief] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [okfEnabled, setOkfEnabled] = useState(false);
  const [packs, setPacks] = useState<any[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);

  const selectedMode = modes.find((m) => m.id === selectedId) ?? null;
  const getPrompt = (m: ModeRecord) =>
    draftPrompts[m.id] !== undefined ? draftPrompts[m.id] : (m.customContext ?? m.custom_context ?? '');

  const loadModes = useCallback(async () => {
    try {
      const [allRes, activeRes, flagsRes] = await Promise.all([
        api()?.modesGetAll?.(),
        api()?.modesGetActive?.(),
        api()?.getIntelligenceFlags?.(),
      ]);
      const list: ModeRecord[] = Array.isArray(allRes)
        ? allRes
        : Array.isArray(allRes?.modes)
          ? allRes.modes
          : [];
      setModes(list);
      const actId =
        typeof activeRes === 'string'
          ? activeRes
          : activeRes?.mode?.id ?? activeRes?.id ?? null;
      setActiveModeId(actId);
      setOkfEnabled(Boolean(flagsRes?.okfKnowledgeUiEnabled));
      if (!initializedRef.current && list.length > 0) {
        initializedRef.current = true;
        setSelectedId(actId && list.some((m) => m.id === actId) ? actId : list[0].id);
      } else if (list.length > 0 && selectedId && !list.some((m) => m.id === selectedId)) {
        setSelectedId(list[0].id);
      }
    } catch {
      // keep state
    }
  }, [selectedId]);

  const loadModeDetails = useCallback(async (modeId: string | null) => {
    if (!modeId) {
      setNoteSections([]);
      setRefFiles([]);
      setPacks([]);
      return;
    }
    try {
      const [secRes, filesRes] = await Promise.all([
        api()?.modesGetNoteSections?.(modeId),
        api()?.modesGetReferenceFiles?.(modeId),
      ]);
      setNoteSections(Array.isArray(secRes) ? secRes : Array.isArray(secRes?.sections) ? secRes.sections : []);
      setRefFiles(Array.isArray(filesRes) ? filesRes : Array.isArray(filesRes?.files) ? filesRes.files : []);
      if (okfEnabled) {
        const packRes = await api()?.knowledgeListPacks?.(modeId);
        setPacks(Array.isArray(packRes) ? packRes : Array.isArray(packRes?.packs) ? packRes.packs : []);
      }
    } catch {
      // keep state
    }
  }, [okfEnabled]);

  useEffect(() => {
    void loadModes();
  }, [loadModes]);

  useEffect(() => {
    void loadModeDetails(selectedId);
  }, [selectedId, loadModeDetails]);

  const notify = (msg: string) => {
    setError(null);
    setMessage(msg);
    window.setTimeout(() => setMessage((m) => (m === msg ? null : m)), 2200);
  };

  const handleCreateMode = async () => {
    const res = await api()?.modesCreate?.({ name: 'Custom Mode', templateType: 'general' });
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not create mode.');
      return;
    }
    await loadModes();
    const newId = res?.mode?.id ?? res?.id;
    if (newId) setSelectedId(newId);
    notify('Mode created');
  };

  const handleGenerateFromBrief = async () => {
    if (!brief.trim()) return;
    setCreatingFromBrief(true);
    setError(null);
    try {
      const res = await api()?.modesGenerateFromBrief?.({ brief: brief.trim(), persist: true });
      if (res && res.success === false) {
        setError(res.error || res.message || 'Could not generate mode.');
        return;
      }
      setBrief('');
      await loadModes();
      const newId = res?.mode?.id ?? res?.id;
      if (newId) setSelectedId(newId);
      notify('Mode generated');
    } finally {
      setCreatingFromBrief(false);
    }
  };

  const handleSavePrompt = async () => {
    if (!selectedMode) return;
    const customContext = getPrompt(selectedMode);
    const res = await api()?.modesUpdate?.(selectedMode.id, { customContext });
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not save prompt.');
      return;
    }
    await loadModes();
    notify('Saved prompt');
  };

  const handleActivate = async (modeId: string) => {
    const next = activeModeId === modeId ? null : modeId;
    const res = await api()?.modesSetActive?.(next);
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not activate mode.');
      return;
    }
    setActiveModeId(next);
    notify(next ? 'Mode activated' : 'Reset to default');
  };

  const handleDeleteMode = async (modeId: string) => {
    const res = await api()?.modesDelete?.(modeId);
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not delete mode.');
      return;
    }
    if (selectedId === modeId) setSelectedId(null);
    await loadModes();
    notify('Mode deleted');
  };

  const commitRename = async (modeId: string) => {
    const name = renameDraft.trim();
    setRenamingId(null);
    if (!name) return;
    const res = await api()?.modesUpdate?.(modeId, { name });
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not rename mode.');
      return;
    }
    await loadModes();
  };

  const handleUploadFile = async () => {
    if (!selectedMode) return;
    const res = await api()?.modesUploadReferenceFile?.(selectedMode.id);
    if (res && res.success === false) {
      setError(res.error || res.message || 'Upload failed.');
      return;
    }
    await loadModeDetails(selectedMode.id);
  };

  const handleDeleteFile = async (fileId: string) => {
    await api()?.modesDeleteReferenceFile?.(fileId);
    await loadModeDetails(selectedId);
  };

  const handleAddSection = async () => {
    if (!selectedMode || !newSectionTitle.trim()) return;
    const res = await api()?.modesAddNoteSection?.(
      selectedMode.id,
      newSectionTitle.trim(),
      newSectionDesc.trim(),
    );
    if (res && res.success === false) {
      setError(res.error || res.message || 'Could not add section.');
      return;
    }
    setNewSectionTitle('');
    setNewSectionDesc('');
    setShowAddSection(false);
    await loadModeDetails(selectedMode.id);
  };

  const handleDeleteSection = async (id: string) => {
    await api()?.modesDeleteNoteSection?.(id);
    await loadModeDetails(selectedId);
  };

  const themeVars: React.CSSProperties = isLight
    ? ({
        '--mm-bg': '#FFFFFF',
        '--mm-sidebar': '#F6F6F7',
        '--mm-border': 'rgba(0,0,0,0.09)',
        '--mm-text': '#111111',
        '--mm-muted': 'rgba(0,0,0,0.58)',
        '--mm-active-blue': '#6D4AE8',
      } as React.CSSProperties)
    : ({
        '--mm-bg': '#111111',
        '--mm-sidebar': '#0A0A0A',
        '--mm-border': 'rgba(255,255,255,0.08)',
        '--mm-text': '#F4F4F5',
        '--mm-muted': 'rgba(255,255,255,0.55)',
        '--mm-active-blue': '#C4B3FB',
      } as React.CSSProperties);

  return (
    <div
      className="modes-manager-root"
      data-theme={theme}
      style={{
        ...themeVars,
        display: 'flex',
        height: '100%',
        background: 'var(--mm-bg)',
        color: 'var(--mm-text)',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
      }}
    >
      {/* Sidebar */}
      <div
        style={{
          width: 220,
          flexShrink: 0,
          background: 'var(--mm-sidebar)',
          borderRight: '1px solid var(--mm-border)',
          display: 'flex',
          flexDirection: 'column',
          padding: 12,
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 4px 8px' }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Modes</span>
          <button
            type="button"
            onClick={() => { void handleCreateMode(); }}
            title="New Mode"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              padding: '4px 8px',
              borderRadius: 7,
              border: '1px solid var(--mm-border)',
              background: 'transparent',
              color: 'var(--mm-text)',
              cursor: 'pointer',
            }}
          >
            <Plus size={12} /> New
          </button>
        </div>

        <div role="tablist" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
          {modes.map((m) => {
            const isSelected = m.id === selectedId;
            const isActive = m.id === activeModeId;
            return (
              <div
                key={m.id}
                role="tab"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => setSelectedId(m.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') setSelectedId(m.id); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '7px 9px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: isSelected ? 'rgba(109,74,232,0.16)' : 'transparent',
                  border: `1px solid ${isSelected ? 'var(--mm-active-blue)' : 'transparent'}`,
                  fontSize: 12,
                }}
              >
                {renamingId === m.id ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => { void commitRename(m.id); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void commitRename(m.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    style={{ width: '100%', fontSize: 12, background: 'transparent', color: 'var(--mm-text)', border: 'none', outline: 'none' }}
                  />
                ) : (
                  <span
                    onDoubleClick={() => {
                      setRenamingId(m.id);
                      setRenameDraft(m.name);
                    }}
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}
                  >
                    {m.name}
                  </span>
                )}
                {isActive && <Check size={12} color="var(--mm-active-blue)" />}
              </div>
            );
          })}
        </div>

        {/* Create from brief */}
        <div style={{ borderTop: '1px solid var(--mm-border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <textarea
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            rows={2}
            placeholder="Describe a mode to generate..."
            style={{
              width: '100%',
              fontSize: 11,
              padding: '6px 8px',
              borderRadius: 8,
              border: '1px solid var(--mm-border)',
              background: 'transparent',
              color: 'var(--mm-text)',
              resize: 'none',
            }}
          />
          <button
            type="button"
            disabled={creatingFromBrief || !brief.trim()}
            onClick={() => { void handleGenerateFromBrief(); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 600,
              padding: '6px 8px',
              borderRadius: 8,
              border: 'none',
              background: '#6D4AE8',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            <Sparkles size={12} /> Generate
          </button>
        </div>
      </div>

      {/* Main content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid var(--mm-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{selectedMode?.name ?? 'Select a Mode'}</h2>
            {message && <span style={{ fontSize: 11, color: '#34d399' }}>{message}</span>}
            {error && <span style={{ fontSize: 11, color: '#f87171' }}>{error}</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {selectedMode && (
              <>
                <button
                  type="button"
                  onClick={() => { void handleActivate(selectedMode.id); }}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: activeModeId === selectedMode.id ? '1px solid var(--mm-active-blue)' : 'none',
                    background: activeModeId === selectedMode.id ? 'transparent' : '#6D4AE8',
                    color: activeModeId === selectedMode.id ? 'var(--mm-active-blue)' : '#fff',
                    cursor: 'pointer',
                  }}
                >
                  {activeModeId === selectedMode.id ? 'Active' : 'Use Mode'}
                </button>
                {!selectedMode.isBuiltin && !selectedMode.is_builtin && (
                  <button
                    type="button"
                    onClick={() => { void handleDeleteMode(selectedMode.id); }}
                    style={{
                      padding: 6,
                      borderRadius: 8,
                      border: '1px solid var(--mm-border)',
                      background: 'transparent',
                      color: '#f87171',
                      cursor: 'pointer',
                    }}
                    title="Delete Mode"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                style={{ padding: 6, borderRadius: 8, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {selectedMode && (
          <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Template type */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--mm-muted)' }}>Template</label>
              <select
                value={selectedMode.templateType ?? selectedMode.template_type ?? 'general'}
                onChange={async (e) => {
                  await api()?.modesUpdate?.(selectedMode.id, { templateType: e.target.value });
                  await loadModes();
                }}
                style={{
                  fontSize: 12,
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--mm-border)',
                  background: 'var(--mm-bg)',
                  color: 'var(--mm-text)',
                }}
              >
                {TEMPLATE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* Real-time prompt */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Real-time Prompt</label>
                <span style={{ fontSize: 11, color: 'var(--mm-muted)' }}>
                  {getPrompt(selectedMode).length} / 1200
                </span>
              </div>
              <textarea
                maxLength={1200}
                rows={5}
                value={getPrompt(selectedMode)}
                onChange={(e) => setDraftPrompts((prev) => ({ ...prev, [selectedMode.id]: e.target.value }))}
                placeholder="Tell Cheat it till you make it! how to respond in this mode..."
                style={{
                  width: '100%',
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--mm-border)',
                  background: 'transparent',
                  color: 'var(--mm-text)',
                  fontSize: 12,
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
              />
              <div>
                <button
                  type="button"
                  onClick={() => { void handleSavePrompt(); }}
                  style={{ fontSize: 12, fontWeight: 600, padding: '6px 12px', borderRadius: 8, border: 'none', background: '#6D4AE8', color: '#fff', cursor: 'pointer' }}
                >
                  Save Prompt
                </button>
              </div>
            </div>

            {/* Reference files */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Reference Files</span>
                <button
                  type="button"
                  onClick={() => { void handleUploadFile(); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '5px 9px', borderRadius: 8, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)', cursor: 'pointer' }}
                >
                  <FileUp size={12} /> Upload File
                </button>
              </div>
              {refFiles.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--mm-muted)' }}>No reference files uploaded.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {refFiles.map((f) => (
                    <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--mm-border)', fontSize: 12 }}>
                      <span>{f.fileName ?? f.file_name ?? f.name ?? f.id}</span>
                      <button type="button" onClick={() => { void handleDeleteFile(f.id); }} style={{ border: 'none', background: 'transparent', color: '#f87171', cursor: 'pointer' }}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Note sections */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Meeting Note Sections</span>
                <button
                  type="button"
                  onClick={() => setShowAddSection((v) => !v)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '5px 9px', borderRadius: 8, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)', cursor: 'pointer' }}
                >
                  <Plus size={12} /> Add section
                </button>
              </div>
              {showAddSection && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 10, border: '1px solid var(--mm-border)' }}>
                  <input
                    type="text"
                    value={newSectionTitle}
                    onChange={(e) => setNewSectionTitle(e.target.value)}
                    placeholder="Section title"
                    style={{ fontSize: 12, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)' }}
                  />
                  <input
                    type="text"
                    value={newSectionDesc}
                    onChange={(e) => setNewSectionDesc(e.target.value)}
                    placeholder="Instructions for Cheat it till you make it!"
                    style={{ fontSize: 12, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)' }}
                  />
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button type="button" onClick={() => setShowAddSection(false)} style={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--mm-border)', background: 'transparent', color: 'var(--mm-text)' }}>Cancel</button>
                    <button type="button" onClick={() => { void handleAddSection(); }} style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: 'none', background: '#6D4AE8', color: '#fff' }}>Add</button>
                  </div>
                </div>
              )}
              {noteSections.map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--mm-border)' }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{s.title}</div>
                    {s.description && <div style={{ fontSize: 11, color: 'var(--mm-muted)' }}>{s.description}</div>}
                  </div>
                  <button type="button" onClick={() => { void handleDeleteSection(s.id); }} style={{ border: 'none', background: 'transparent', color: '#f87171', cursor: 'pointer' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {okfEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={13} /> Knowledge Packs ({packs.length})
                </div>
                {packs.map((p: any, idx: number) => (
                  <div key={p.id ?? idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--mm-border)', fontSize: 12 }}>
                    <span>{p.fileName ?? p.name ?? `Pack ${idx + 1}`}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" onClick={() => { void api()?.knowledgeRegeneratePack?.({ fileId: p.fileId ?? p.id, modeId: selectedMode.id, fileName: p.fileName ?? '' }); }} style={{ fontSize: 11 }}>Regenerate</button>
                      <button type="button" onClick={() => { void api()?.knowledgeExportPack?.(p.fileId ?? p.id); }} style={{ fontSize: 11 }}>Export</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModesSettings;
