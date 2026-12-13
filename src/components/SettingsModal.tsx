import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Cloud,
  Download,
  FileText,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { FirebaseConfig, ThemePreference, WorkspaceState } from '../types';
import {
  exportWorkspaceJSON,
  exportWorkspaceMarkdown,
} from '../services/storage';

interface SettingsModalProps {
  open: boolean;
  theme: ThemePreference;
  geminiKey: string;
  firebaseConfig: FirebaseConfig | null;
  groupId: string;
  cloudStatus: 'local' | 'connected' | 'error';
  cloudError?: string;
  workspace: WorkspaceState;
  onChangeTheme: (pref: ThemePreference) => void;
  onSaveGeminiKey: (key: string) => void;
  onConnectCloud: (config: FirebaseConfig, groupId: string) => void;
  onDisconnectCloud: () => void;
  onImportWorkspace: (state: WorkspaceState) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  theme,
  geminiKey,
  firebaseConfig,
  groupId,
  cloudStatus,
  cloudError,
  workspace,
  onChangeTheme,
  onSaveGeminiKey,
  onConnectCloud,
  onDisconnectCloud,
  onImportWorkspace,
  onClose,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [keyDraft, setKeyDraft] = useState(geminiKey);
  const [fbJson, setFbJson] = useState(
    firebaseConfig ? JSON.stringify(firebaseConfig, null, 2) : ''
  );
  const [groupDraft, setGroupDraft] = useState(groupId || 'brocode-main');
  const [parseError, setParseError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleConnect = () => {
    setParseError('');
    try {
      const parsed = JSON.parse(fbJson) as FirebaseConfig;
      if (!parsed.apiKey || !parsed.projectId) {
        setParseError('Config must include at least apiKey and projectId.');
        return;
      }
      onConnectCloud(parsed, groupDraft.trim() || 'brocode-main');
    } catch {
      setParseError('Invalid JSON. Paste the firebaseConfig JSON object.');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as WorkspaceState;
        if (parsed.items && parsed.subjects && parsed.members) {
          onImportWorkspace(parsed);
          onClose();
        }
      } catch {
        setParseError('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-[min(94vw,600px)] max-h-[88dvh] flex flex-col rounded-2xl glass-panel shadow-2xl overflow-hidden"
      >
        <div className="p-5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h1 id="settings-title" className="text-lg font-bold">
            Workspace Settings, AI & Permanent Sync
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          {/* Theme 3-state control */}
          <section>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
              Appearance
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: 'System', Icon: Monitor },
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    theme === id
                      ? 'bg-indigo-600 text-white border-indigo-500'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Gemini AI Key */}
          <section className="p-4 rounded-xl surface-card space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound size={16} className="text-indigo-400" />
              Gemini AI Key (Smart Search & Study Assistant)
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Stored locally in your browser. Enables semantic topic search, 1-click auto-tagging, and AI viva prep.
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIza..."
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => onSaveGeminiKey(keyDraft)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </section>

          {/* Firebase Permanent Cloud Sync */}
          <section className="p-4 rounded-xl surface-card space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Cloud size={16} className="text-cyan-400" />
                Permanent Group Cloud Sync (Firebase Firestore)
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                  cloudStatus === 'connected'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : cloudStatus === 'error'
                      ? 'bg-red-500/15 text-red-400'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {cloudStatus === 'connected'
                  ? 'Live Synced'
                  : cloudStatus === 'error'
                    ? 'Sync Error'
                    : 'Local Mode'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Paste your Firebase Web App config JSON and share the same Group Room ID with classmates so every syllabus, note, and lab stays synced forever.
            </p>
            <input
              type="text"
              value={groupDraft}
              onChange={(e) => setGroupDraft(e.target.value)}
              placeholder="Group Room ID (e.g. cs-sem3-squad)"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono"
            />
            <textarea
              rows={4}
              value={fbJson}
              onChange={(e) => setFbJson(e.target.value)}
              placeholder='{"apiKey": "...", "authDomain": "...", "projectId": "...", "storageBucket": "...", "messagingSenderId": "...", "appId": "..."}'
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono"
            />
            {(parseError || cloudError) && (
              <p className="text-xs text-red-400">{parseError || cloudError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleConnect}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 cursor-pointer"
              >
                Connect & Sync Forever
              </button>
              {cloudStatus === 'connected' && (
                <button
                  type="button"
                  onClick={onDisconnectCloud}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-[var(--bg-elevated)] hover:opacity-80 cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </section>

          {/* Permanent Export / Backup */}
          <section className="p-4 rounded-xl surface-card space-y-2.5">
            <div className="text-sm font-semibold">Backup & Export</div>
            <p className="text-xs text-[var(--text-secondary)]">
              Download your group’s entire syllabus, notes, code, and lab vault anytime.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportWorkspaceJSON(workspace)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] cursor-pointer"
              >
                <Download size={14} /> Export JSON Backup
              </button>
              <button
                type="button"
                onClick={() => exportWorkspaceMarkdown(workspace)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] cursor-pointer"
              >
                <FileText size={14} /> Export Markdown Notes
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] cursor-pointer">
                <Upload size={14} /> Restore JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>
          </section>
        </div>
      </motion.div>
    </dialog>
  );
}
