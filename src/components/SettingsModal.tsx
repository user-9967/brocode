import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Cloud,
  Download,
  FileText,
  HardDrive,
  KeyRound,
  Monitor,
  Moon,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type {
  FirebaseConfig,
  StorageStats,
  ThemePreference,
  WorkspaceState,
} from '../types';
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
  vercelCloudActive?: boolean;
  storageStats: StorageStats;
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
  vercelCloudActive = false,
  storageStats,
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
  const [groupDraft, setGroupDraft] = useState(groupId || 'brocode-cb108');
  const [parseError, setParseError] = useState('');
  const [keySaved, setKeySaved] = useState(false);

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
      onConnectCloud(parsed, groupDraft.trim() || 'brocode-cb108');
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
        className="w-[min(94vw,620px)] max-h-[88dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#FF4F00]" />
            <h1 id="settings-title" className="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
              SYSTEM_SETTINGS // CONFIG & CLOUD
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Theme 3-state control */}
          <section>
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              01 // DISPLAY_SCHEME
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: 'SYSTEM', Icon: Monitor },
                  { id: 'light', label: 'LIGHT', Icon: Sun },
                  { id: 'dark', label: 'DARK', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                    theme === id
                      ? 'bg-[#FF4F00] text-white border-[#FF4F00]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={14} />
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Gemini AI Key */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
                <KeyRound size={14} className="text-[#FF4F00]" />
                02 // GEMINI_AI_KEY
              </div>
              {geminiKey && (
                <span className="font-mono text-[10px] text-[#35D07F]">
                  ● CONFIGURED
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Stored in your browser for semantic topic search, auto-tagging, and AI viva prep.
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => {
                  setKeyDraft(e.target.value);
                  setKeySaved(false);
                }}
                placeholder="AIza..."
                className="flex-1 px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveGeminiKey(keyDraft);
                  setKeySaved(true);
                }}
                className="px-4 py-2 font-mono text-xs font-bold bg-[#FF4F00] hover:bg-[#e04600] text-white cursor-pointer"
              >
                {keySaved ? 'SAVED' : 'SAVE_KEY'}
              </button>
            </div>
          </section>

          {/* Firebase Permanent Cloud Sync */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
                <Cloud size={14} className="text-[#35D07F]" />
                03 // GLOBAL_CLOUD_DB ({vercelCloudActive ? 'VERCEL BLOB' : 'FIREBASE'})
              </div>
              <span
                className={`font-mono text-[10px] font-bold px-2 py-0.5 border ${
                  cloudStatus === 'connected'
                    ? 'border-[#35D07F]/40 text-[#35D07F] bg-[#35D07F]/10'
                    : cloudStatus === 'error'
                      ? 'border-[#FF4F00]/40 text-[#FF4F00] bg-[#FF4F00]/10'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {cloudStatus === 'connected'
                  ? '● CONNECTED'
                  : cloudStatus === 'error'
                    ? '● ERROR'
                    : '○ NOT_LINKED'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {vercelCloudActive
                ? 'Private Vercel Blob Cloud Storage is active. All notes, syllabus, code, labs, and Live Blackboard entries are stored globally for your crew.'
                : 'Optional: Connect a Firebase Firestore project if you want secondary real-time sync.'}
            </p>
            <input
              type="text"
              value={groupDraft}
              onChange={(e) => setGroupDraft(e.target.value)}
              placeholder="Group Room ID (e.g. brocode-cb108)"
              className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#35D07F] focus:outline-none text-xs font-mono"
            />
            <textarea
              rows={4}
              value={fbJson}
              onChange={(e) => setFbJson(e.target.value)}
              placeholder='{"apiKey": "...", "authDomain": "...", "projectId": "...", "storageBucket": "...", "messagingSenderId": "...", "appId": "..."}'
              className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#35D07F] focus:outline-none text-xs font-mono"
            />
            {(parseError || cloudError) && (
              <p className="font-mono text-xs text-[#FF4F00]">
                {parseError || cloudError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleConnect}
                className="px-4 py-2 font-mono text-xs font-bold bg-[#35D07F] hover:bg-[#2bb86d] text-[#161A1E] cursor-pointer"
              >
                CONNECT_CLOUD_DB
              </button>
              {cloudStatus === 'connected' && (
                <button
                  type="button"
                  onClick={onDisconnectCloud}
                  className="px-3 py-2 font-mono text-xs border border-[var(--border-subtle)] hover:border-[#FF4F00] text-[var(--text-secondary)] cursor-pointer"
                >
                  DISCONNECT
                </button>
              )}
            </div>
          </section>

          {/* Cloud Storage Capacity Bar (hidden inside Settings) */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
                <HardDrive size={14} className="text-[#FF4F00]" />
                04 // STORAGE_CAPACITY
              </div>
              <span
                className={`font-mono text-[11px] font-bold ${
                  storageStats.percent >= 85
                    ? 'text-[#FF4F00]'
                    : storageStats.percent >= 70
                      ? 'text-amber-400'
                      : 'text-[#35D07F]'
                }`}
              >
                {storageStats.percent.toFixed(2)}% USED
              </span>
            </div>
            <div className="h-2.5 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.max(1, Math.min(100, storageStats.percent))}%`,
                  backgroundColor:
                    storageStats.percent >= 85
                      ? '#FF4F00'
                      : storageStats.percent >= 70
                        ? '#f59e0b'
                        : '#35D07F',
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--text-secondary)]">
              <span>
                {(storageStats.usedBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
                {(storageStats.limitBytes / (1024 * 1024 * 1024)).toFixed(2)} GB (FREE TIER)
              </span>
              <span>MAX UPLOAD: 2.5 MB / BATCH</span>
            </div>
            {storageStats.percent >= 85 && (
              <p className="font-mono text-[11px] text-[#FF4F00]">
                ALERT: Over 85% full — export a backup and remove older files to free space.
              </p>
            )}
          </section>

          {/* Permanent Export / Backup */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
            <div className="font-mono text-xs font-bold uppercase">
              05 // BACKUP_ARCHIVE
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Export or restore your entire vault as portable JSON or Markdown.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportWorkspaceJSON(workspace)}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#FF4F00] cursor-pointer"
              >
                <Download size={13} /> EXPORT_JSON
              </button>
              <button
                type="button"
                onClick={() => exportWorkspaceMarkdown(workspace)}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#FF4F00] cursor-pointer"
              >
                <FileText size={13} /> EXPORT_MD
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#35D07F] cursor-pointer">
                <Upload size={13} /> RESTORE_JSON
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
