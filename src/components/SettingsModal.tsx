import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  Download,
  FileText,
  HardDrive,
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
      setParseError('Please paste a valid JSON config.');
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
        setParseError('Could not read backup file.');
      }
    };
    reader.readAsText(file);
  };

  const usedMb = (storageStats.usedBytes / (1024 * 1024)).toFixed(2);
  const limitGb = (storageStats.limitBytes / (1024 * 1024 * 1024)).toFixed(0);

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
        className="w-[min(94vw,520px)] max-h-[88dvh] flex flex-col telemetry-panel telemetry-reticle shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
          <h1 id="settings-title" className="font-display text-base font-bold">
            Settings
          </h1>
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
          {/* Appearance */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
              Appearance
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: 'Auto', Icon: Monitor },
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold border transition-colors cursor-pointer ${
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

          {/* Storage Usage */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <HardDrive size={14} className="text-[#FF4F00]" />
                Cloud Storage
              </div>
              <span
                className={`font-mono text-xs font-bold ${
                  storageStats.percent >= 85
                    ? 'text-[#FF4F00]'
                    : storageStats.percent >= 70
                      ? 'text-amber-400'
                      : 'text-[#35D07F]'
                }`}
              >
                {storageStats.percent.toFixed(1)}% used
              </span>
            </div>
            <div className="h-2 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.max(2, Math.min(100, storageStats.percent))}%`,
                  backgroundColor:
                    storageStats.percent >= 85
                      ? '#FF4F00'
                      : storageStats.percent >= 70
                        ? '#f59e0b'
                        : '#35D07F',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {usedMb} MB of {limitGb} GB used
              </span>
              <span className="text-[#35D07F]">
                {vercelCloudActive || cloudStatus === 'connected' ? 'Synced' : 'Local'}
              </span>
            </div>
            {storageStats.percent >= 85 && (
              <p className="text-xs text-[#FF4F00]">
                Storage is over 85% full. Save a backup below and delete older files to free up space.
              </p>
            )}
          </section>

          {/* Backup & Notes Export */}
          <section className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
            <div>
              <h2 className="text-xs font-semibold">Backup &amp; Downloads</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Download your group&apos;s notes anytime or restore from a saved file.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => exportWorkspaceMarkdown(workspace)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#FF4F00] cursor-pointer"
              >
                <FileText size={13} /> Notes (.md)
              </button>
              <button
                type="button"
                onClick={() => exportWorkspaceJSON(workspace)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#FF4F00] cursor-pointer"
              >
                <Download size={13} /> Full Backup
              </button>
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#35D07F] cursor-pointer">
                <Upload size={13} /> Restore
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>
          </section>

          {/* Collapsed Advanced Options (hidden by default for simplicity) */}
          <details className="border border-[var(--border-subtle)] bg-[var(--bg-canvas)] group">
            <summary className="px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer list-none">
              <span>Advanced Options (Custom AI Key &amp; Database)</span>
              <ChevronDown
                size={14}
                className="transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] space-y-4">
              <div className="space-y-2">
                <label className="block text-xs text-[var(--text-secondary)]">
                  Personal CHOTU AI Key (optional override)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={keyDraft}
                    onChange={(e) => {
                      setKeyDraft(e.target.value);
                      setKeySaved(false);
                    }}
                    placeholder="Using built-in group AI key"
                    className="flex-1 px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[#FF4F00] focus:outline-none text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSaveGeminiKey(keyDraft);
                      setKeySaved(true);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#FF4F00] hover:bg-[#e04600] text-white cursor-pointer"
                  >
                    {keySaved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-[var(--text-secondary)]">
                  Custom Firebase Sync (optional)
                </label>
                <input
                  type="text"
                  value={groupDraft}
                  onChange={(e) => setGroupDraft(e.target.value)}
                  placeholder="Room ID"
                  className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono"
                />
                <textarea
                  rows={3}
                  value={fbJson}
                  onChange={(e) => setFbJson(e.target.value)}
                  placeholder="Paste Firebase config JSON (optional)"
                  className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono"
                />
                {(parseError || cloudError) && (
                  <p className="text-xs text-[#FF4F00]">
                    {parseError || cloudError}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleConnect}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[#35D07F] text-[#161A1E] cursor-pointer"
                  >
                    Connect
                  </button>
                  {cloudStatus === 'connected' && !vercelCloudActive && (
                    <button
                      type="button"
                      onClick={onDisconnectCloud}
                      className="px-3 py-1.5 text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            </div>
          </details>
        </div>
      </motion.div>
    </dialog>
  );
}
