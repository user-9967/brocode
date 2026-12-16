import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Edit3,
  FileText,
  FlaskConical,
  FolderPlus,
  FolderUp,
  Lock,
  Paperclip,
  PenTool,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { Unsubscribe } from 'firebase/firestore';
import type {
  FirebaseConfig,
  ItemType,
  LiveBlackboardState,
  StorageStats,
  Subject,
  ThemePreference,
  UserProfile,
  VaultItem,
  WorkspaceState,
} from './types';
import {
  applyThemePreference,
  broadcastWorkspaceUpdate,
  connectFirebaseSync,
  createUniqueId,
  deleteItemFromCloud,
  deleteSubjectFromCloud,
  estimateLocalStorageStats,
  fetchVercelCloudVault,
  getDefaultWorkspace,
  getThemePreference,
  isFounderEntity,
  loadCurrentUser,
  loadFirebaseConfig,
  loadGeminiKey,
  loadWorkspace,
  makeAuthorStamp,
  mutateVercelCloudVault,
  removeMemberFromCloud,
  saveCurrentUser,
  saveFirebaseConfig,
  saveFounderToken,
  saveGeminiKey,
  saveWorkspaceLocal,
  subscribeLocalBroadcast,
  syncBlackboardToCloud,
  syncItemToCloud,
  syncSubjectToCloud,
} from './services/storage';
import { AuthorChip, CleanAvatarBadge } from './components/AvatarBadge';
import { OnboardingModal } from './components/OnboardingModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { ItemEditorModal } from './components/ItemEditorModal';
import { CommandSearchModal } from './components/CommandSearchModal';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { SettingsModal } from './components/SettingsModal';
import { SubjectModal } from './components/SubjectModal';
import { LiveBlackboard } from './components/LiveBlackboard';
import { FolderUploadModal } from './components/FolderUploadModal';
import { AccessGate } from './components/AccessGate';
import { ConfirmDialog } from './components/ConfirmDialog';

type WorkspaceMode = 'vault' | 'blackboard';
type FilterTab = 'all' | ItemType;

const TYPE_META: Record<
  ItemType,
  { label: string; Icon: typeof BookOpen; accent: string }
> = {
  syllabus: { label: 'SYLLABUS', Icon: BookOpen, accent: 'text-[#38BDF8]' },
  note: { label: 'NOTE', Icon: FileText, accent: 'text-[var(--text-primary)]' },
  code: { label: 'CODE', Icon: Code2, accent: 'text-[#35D07F]' },
  lab: { label: 'LAB_VAULT', Icon: FlaskConical, accent: 'text-[#FF4F00]' },
};

export function App() {
  const [passkey, setPasskey] = useState<string>(() => {
    try {
      return sessionStorage.getItem('brocode_passkey_v1') ?? '';
    } catch {
      return '';
    }
  });
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem('brocode_unlocked_v2') === '1' &&
        Boolean(sessionStorage.getItem('brocode_passkey_v1'))
      );
    } catch {
      return false;
    }
  });
  const [vercelCloudActive, setVercelCloudActive] = useState(false);
  const [cloudStorageStats, setCloudStorageStats] = useState<StorageStats | null>(null);
  const [storage85AlertOpen, setStorage85AlertOpen] = useState(false);
  const storage85ShownRef = useRef(false);
  const lastLocalEditRef = useRef<number>(0);
  const inFlightWritesRef = useRef<number>(0);
  const hasUnsyncedEditRef = useRef<boolean>(false);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    kind: 'ok' | 'err';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, kind: 'ok' | 'err' = 'ok') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, kind });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  };
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    loadCurrentUser()
  );
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const evictIfRemoved = (members?: UserProfile[]) => {
    const signedIn = currentUserRef.current;
    if (
      signedIn &&
      !isFounderEntity(signedIn) &&
      members &&
      !members.some((m) => m.id === signedIn.id)
    ) {
      saveCurrentUser(null);
      setCurrentUser(null);
      setOnboardingOpen(true);
      showToast('Your access was removed by the Founder', 'err');
    }
  };
  const [theme, setTheme] = useState<ThemePreference>(() => getThemePreference());
  const [geminiKey, setGeminiKey] = useState<string>(() => loadGeminiKey());
  const [fbState, setFbState] = useState(() => loadFirebaseConfig());
  const [cloudStatus, setCloudStatus] = useState<'local' | 'connected' | 'error'>(
    'local'
  );
  const [cloudError, setCloudError] = useState<string>('');
  const [storageWarning, setStorageWarning] = useState<string>('');
  const unsubRef = useRef<Unsubscribe | null>(null);
  const boardTimerRef = useRef<number | null>(null);

  // Simple 2-mode Mission Control navigation
  const [mode, setMode] = useState<WorkspaceMode>('vault');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Modals & drawers
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => !loadCurrentUser()
  );
  const [viewingItem, setViewingItem] = useState<VaultItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiFocusItem, setAiFocusItem] = useState<VaultItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [folderUploadOpen, setFolderUploadOpen] = useState(false);

  const updateWorkspace = (updater: (prev: WorkspaceState) => WorkspaceState) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      const res = saveWorkspaceLocal(next);
      if (!res.ok) setStorageWarning(res.error ?? 'Storage quota exceeded');
      else if (storageWarning) setStorageWarning('');
      broadcastWorkspaceUpdate(next);
      return next;
    });
  };

  // Built-in Vercel Blob Cloud sync (auto-connects globally when unlocked)
  // Skipped when custom Firebase sync is active so backends don't overwrite each other.
  useEffect(() => {
    if (!unlocked || !passkey || fbState.config) return;
    const activeKey = passkey;
    let mounted = true;
    const isBoardMode = mode === 'blackboard';

    const pullCloud = async (blackboardOnly = false) => {
      if (inFlightWritesRef.current > 0 || hasUnsyncedEditRef.current) return;
      if (Date.now() - lastLocalEditRef.current < 2500) return;
      const patch = await fetchVercelCloudVault(
        activeKey,
        blackboardOnly ? { blackboardOnly: true } : undefined
      );
      if (!mounted || !patch) return;
      if (
        inFlightWritesRef.current > 0 ||
        hasUnsyncedEditRef.current ||
        Date.now() - lastLocalEditRef.current < 2500
      ) {
        return;
      }
      setVercelCloudActive(true);
      if (patch.storage) {
        setCloudStorageStats(patch.storage);
        if (patch.storage.percent >= 85 && !storage85ShownRef.current) {
          storage85ShownRef.current = true;
          setStorage85AlertOpen(true);
        }
      }
      evictIfRemoved(patch.members);
      setWorkspace((prev) => {
        const next: WorkspaceState = {
          ...prev,
          items: patch.items ?? prev.items,
          subjects: patch.subjects ?? prev.subjects,
          members: patch.members ?? prev.members,
          blackboard: patch.blackboard ?? prev.blackboard,
        };
        saveWorkspaceLocal(next);
        return next;
      });
    };

    pullCloud(false);
    const onFocus = () => pullCloud(false);
    window.addEventListener('focus', onFocus);
    const intervalMs = isBoardMode ? 4000 : 15000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pullCloud(isBoardMode);
      }
    }, intervalMs);

    return () => {
      mounted = false;
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, [unlocked, passkey, mode, fbState.config]);

  const resolvedViewingItem = useMemo(() => {
    if (!viewingItem) return null;
    return workspace.items.find((i) => i.id === viewingItem.id) ?? viewingItem;
  }, [workspace.items, viewingItem]);

  // Multi-tab instant sync (BroadcastChannel + storage events)
  useEffect(() => {
    return subscribeLocalBroadcast((incoming) => {
      evictIfRemoved(incoming.members);
      setWorkspace(incoming);
    });
  }, []);

  // Firebase persistent granular subcollection sync
  useEffect(() => {
    const config = fbState.config;
    const groupId = fbState.groupId;
    if (!config) return;
    let active = true;
    connectFirebaseSync(
      config,
      groupId,
      loadWorkspace(),
      (patch) => {
        if (!active) return;
        evictIfRemoved(patch.members);
      setWorkspace((prev) => {
          const next = { ...prev, ...patch };
          saveWorkspaceLocal(next);
          return next;
        });
      },
      (status, msg) => {
        if (!active) return;
        setCloudStatus(status);
        setCloudError(msg ?? '');
      }
    ).then((unsub) => {
      unsubRef.current = unsub;
    });
    return () => {
      active = false;
      unsubRef.current?.();
    };
  }, [fbState.config, fbState.groupId]);

  // Ctrl+K / Cmd+K search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const subjectMap = useMemo(
    () => new Map(workspace.subjects.map((s) => [s.id, s])),
    [workspace.subjects]
  );

  const filteredItems = useMemo(() => {
    return workspace.items
      .filter((item) => {
        if (selectedSubjectId !== 'all' && item.subjectId !== selectedSubjectId) {
          return false;
        }
        if (activeTab !== 'all' && item.type !== activeTab) return false;
        if (pinnedOnly && !item.isPinned) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return (
          new Date(b.lastEditedBy.timestamp).getTime() -
          new Date(a.lastEditedBy.timestamp).getTime()
        );
      });
  }, [workspace.items, selectedSubjectId, activeTab, pinnedOnly]);

  const blackboardState: LiveBlackboardState =
    workspace.blackboard ?? getDefaultWorkspace().blackboard!;

  const pushCloudMutation = async <T = Record<string, unknown>,>(
    action: Parameters<typeof mutateVercelCloudVault>[1],
    payload: unknown,
    successMsg?: string
  ) => {
    lastLocalEditRef.current = Date.now();
    inFlightWritesRef.current += 1;
    try {
      const res = await mutateVercelCloudVault<T>(passkey, action, payload);
      if (res.ok) {
        hasUnsyncedEditRef.current = false;
        setVercelCloudActive(true);
        if (successMsg) showToast(successMsg, 'ok');
      } else {
        hasUnsyncedEditRef.current = true;
        showToast(res.error || 'Cloud sync failed — saved locally', 'err');
      }
      return res;
    } finally {
      inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
    }
  };

  const handleAuthenticatedUser = (
    user: UserProfile,
    updatedMembers?: UserProfile[],
    message?: string
  ) => {
    setCurrentUser(user);
    saveCurrentUser(user);
    updateWorkspace((prev) => {
      if (updatedMembers) {
        return { ...prev, members: updatedMembers };
      }
      const exists = prev.members.some((m) => m.id === user.id);
      return {
        ...prev,
        members: exists
          ? prev.members.map((m) => (m.id === user.id ? user : m))
          : [...prev.members, user],
      };
    });
    if (message) showToast(message, 'ok');
    setOnboardingOpen(false);
  };

  const handleEnsureSubject = (draft: {
    name: string;
    code: string;
    semester: string;
    credits: number;
  }): Subject => {
    const norm = draft.name.trim().toLowerCase();
    const existing = workspace.subjects.find(
      (s) => s.name.trim().toLowerCase() === norm
    );
    if (existing) return existing;

    const palette = ['#FF4F00', '#38BDF8', '#35D07F', '#A855F7', '#F59E0B'];
    const created: Subject = {
      id: createUniqueId('sub'),
      name: draft.name.trim(),
      code: draft.code.trim().toUpperCase(),
      semester: draft.semester.trim() || 'Semester 3',
      credits: draft.credits || 4,
      color: palette[workspace.subjects.length % palette.length],
      icon: 'book',
      createdBy: makeAuthorStamp(currentUser!),
    };
    updateWorkspace((prev) => ({
      ...prev,
      subjects: [...prev.subjects, created],
    }));
    pushCloudMutation('upsertSubject', created);
    if (fbState.config && cloudStatus === 'connected') {
      syncSubjectToCloud(fbState.config, fbState.groupId, created).catch(() => {});
    }
    return created;
  };

  const handleSaveItem = (item: VaultItem) => {
    updateWorkspace((prev) => {
      const exists = prev.items.some((i) => i.id === item.id);
      return {
        ...prev,
        items: exists
          ? prev.items.map((i) => (i.id === item.id ? item : i))
          : [item, ...prev.items],
      };
    });
    pushCloudMutation('upsertItem', item, `Saved "${item.title}"`);
    if (fbState.config && cloudStatus === 'connected') {
      syncItemToCloud(fbState.config, fbState.groupId, item).catch(() => {});
    }
    setEditorOpen(false);
    setEditingItem(null);
    if (viewingItem?.id === item.id) setViewingItem(item);
  };

  const handlePublishBoardNote = (noteText: string, title?: string) => {
    if (!currentUser) return;
    const stamp = makeAuthorStamp(currentUser);
    setEditingItem({
      id: createUniqueId('item'),
      type: 'note',
      subjectId: workspace.subjects[0]?.id ?? '',
      semester: 'Semester 3',
      unit: 'Live Lecture',
      title: title?.trim() || 'Blackboard Lecture Note',
      summary: 'Captured from Live Blackboard',
      markdown: noteText,
      codeBlocks: [],
      tags: ['Live-Note'],
      isPinned: false,
      status: 'in-progress',
      createdBy: stamp,
      lastEditedBy: stamp,
      editHistory: [{ ...stamp, action: 'created', summary: 'Saved from Live Blackboard' }],
    });
    setEditorOpen(true);
  };

  const handleConnectCloud = async (config: FirebaseConfig, groupId: string) => {
    saveFirebaseConfig(config, groupId);
    setFbState({ config, groupId });
    unsubRef.current?.();
    const unsub = await connectFirebaseSync(
      config,
      groupId,
      workspace,
      (patch) => {
        evictIfRemoved(patch.members);
      setWorkspace((prev) => {
          const next = { ...prev, ...patch };
          saveWorkspaceLocal(next);
          return next;
        });
      },
      (status, msg) => {
        setCloudStatus(status);
        setCloudError(msg ?? '');
      }
    );
    unsubRef.current = unsub;
  };

  if (!unlocked || !passkey) {
    return (
      <AccessGate
        onUnlock={(enteredKey) => {
          try {
            sessionStorage.setItem('brocode_unlocked_v2', '1');
            sessionStorage.setItem('brocode_passkey_v1', enteredKey);
          } catch {
            // Ignore
          }
          setPasskey(enteredKey);
          setUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Header — Responsive for 320px phones to Desktop */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-6 py-2.5 space-y-2.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 bg-[#FF4F00] text-white font-mono font-bold text-sm flex items-center justify-center shrink-0">
              BC
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold tracking-wider uppercase truncate">
              BROCODE VAULT
            </div>
          </div>

          {/* Mobile-right utility icons (also visible on desktop right) */}
          <div className="flex items-center gap-1.5 lg:hidden">
            {currentUser && (
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                title={`Active: ${currentUser.name}`}
                className="p-1 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer"
              >
                <CleanAvatarBadge user={currentUser} size="xs" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
            >
              <Settings size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.removeItem('brocode_unlocked_v2');
                  sessionStorage.removeItem('brocode_passkey_v1');
                } catch {
                  // Ignore
                }
                saveFounderToken(null);
                setPasskey('');
                setUnlocked(false);
              }}
              aria-label="Lock Vault"
              className="p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#FF4F00] cursor-pointer"
            >
              <Lock size={15} />
            </button>
          </div>
        </div>

        {/* Navigation + Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-1">
          <nav className="flex items-center border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setMode('vault')}
              className={`px-2.5 sm:px-3 py-1.5 font-mono text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'vault'
                  ? 'bg-[#FF4F00] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              VAULT
            </button>
            <button
              type="button"
              onClick={() => setMode('blackboard')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 font-mono text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'blackboard'
                  ? 'bg-[#FF4F00] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PenTool size={12} />
              BLACKBOARD
            </button>
          </nav>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[#FF4F00] font-mono text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              <Search size={13} />
              <span className="hidden sm:inline">SEARCH</span>
              <kbd className="hidden md:inline text-[10px] px-1 bg-[var(--bg-elevated)]">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                setAiFocusItem(null);
                setAiOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border border-[var(--border-strong)] bg-[#161A1E] hover:border-[#FF4F00] font-mono text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles size={13} className="text-white" />
              <span>CHOTU</span>
            </button>

            <button
              type="button"
              onClick={() => setFolderUploadOpen(true)}
              title="Upload folder"
              aria-label="Upload folder"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#FF4F00] font-mono text-xs text-[var(--text-primary)] cursor-pointer"
            >
              <FolderUp size={13} className="text-[#FF4F00]" />
              <span className="hidden sm:inline">FOLDER</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-[#FF4F00] hover:bg-[#e04600] text-white font-mono text-xs font-bold cursor-pointer"
            >
              <Plus size={14} />
              <span>ADD</span>
            </button>

            {/* Desktop-only right utility icons */}
            <div className="hidden lg:flex items-center gap-1.5 ml-1">
              {currentUser && (
                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  title={`Active: ${currentUser.name} (Click to switch)`}
                  className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <CleanAvatarBadge user={currentUser} size="xs" />
                  <span className="font-mono text-xs">{currentUser.name}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Settings"
                className="p-2 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] cursor-pointer"
              >
                <Settings size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.removeItem('brocode_unlocked_v2');
                    sessionStorage.removeItem('brocode_passkey_v1');
                  } catch {
                    // Ignore
                  }
                  setPasskey('');
                  setUnlocked(false);
                }}
                title="Lock Vault"
                aria-label="Lock Vault"
                className="p-2 border border-[var(--border-subtle)] hover:border-[#FF4F00] text-[var(--text-secondary)] hover:text-[#FF4F00] cursor-pointer"
              >
                <Lock size={15} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 space-y-5">
        {storageWarning && (
          <div className="p-3 border border-[#FF4F00] bg-[#FF4F00]/10 font-mono text-xs text-[#FF4F00]">
            STORAGE_WARNING // {storageWarning}
          </div>
        )}
        {mode === 'blackboard' && currentUser ? (
          <LiveBlackboard
            board={blackboardState}
            currentUser={currentUser}
            onUpdateBoard={(nextBoard, meta) => {
              const prevSnaps = blackboardState.snapshots?.length ?? 0;
              const nextSnaps = nextBoard.snapshots?.length ?? 0;
              const snapSaved = nextSnaps > prevSnaps;
              const baseVersion = blackboardState.version ?? 0;
              const writeAt = Date.now();
              lastLocalEditRef.current = writeAt;
              updateWorkspace((prev) => ({ ...prev, blackboard: nextBoard }));
              if (boardTimerRef.current) window.clearTimeout(boardTimerRef.current);
              boardTimerRef.current = window.setTimeout(async () => {
                const res = await pushCloudMutation<{
                  blackboard?: LiveBlackboardState;
                  mergedConflict?: boolean;
                }>(
                  'updateBlackboard',
                  {
                    board: nextBoard,
                    baseVersion,
                    deletedSnapshotId: meta?.deletedSnapshotId,
                  },
                  snapSaved ? 'Blackboard snapshot saved forever' : undefined
                );
                if (res.ok && res.data?.blackboard) {
                  const serverBoard = res.data.blackboard;
                  if (lastLocalEditRef.current <= writeAt) {
                    updateWorkspace((prev) => ({
                      ...prev,
                      blackboard: serverBoard,
                    }));
                  }
                  if (res.data.mergedConflict) {
                    showToast('Merged concurrent blackboard edit', 'ok');
                  }
                }
                if (fbState.config && cloudStatus === 'connected') {
                  syncBlackboardToCloud(fbState.config, fbState.groupId, nextBoard).catch(
                    () => {}
                  );
                }
              }, snapSaved || meta?.deletedSnapshotId ? 50 : 450);
            }}
            onPublishNoteToVault={handlePublishBoardNote}
          />
        ) : (
          <>
            {/* Clean Telemetry Hero Strip */}
            <section className="telemetry-panel telemetry-reticle p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  BROCODE VAULT
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  College syllabus, notes, code snippets & laboratory records.
                </p>
              </div>
              <div className="px-4 py-2.5 bg-[#FF4F00] text-white shrink-0 flex items-center gap-4">
                <div>
                  <div className="font-mono text-[10px] uppercase opacity-90">
                    RECORDS
                  </div>
                  <div className="font-mono text-2xl font-bold leading-tight">
                    {workspace.items.length}
                  </div>
                </div>
                <div className="h-8 w-px bg-white/25" />
                <div>
                  <div className="font-mono text-[10px] uppercase opacity-90">
                    SUBJECTS
                  </div>
                  <div className="font-mono text-2xl font-bold leading-tight">
                    {workspace.subjects.length}
                  </div>
                </div>
              </div>
            </section>

            {/* Simple Filter Bar: Subjects + Type Tabs */}
            <div className="telemetry-panel p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Subject Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSubjectId('all')}
                  className={`px-2.5 py-1 font-mono text-xs border cursor-pointer ${
                    selectedSubjectId === 'all'
                      ? 'bg-[#EDEAE0] text-[#161A1E] border-[#EDEAE0] font-bold'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  ALL_SUBJECTS ({workspace.items.length})
                </button>
                {workspace.subjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    title={`${sub.code} — ${sub.name} (${sub.semester})`}
                    onClick={() => setSelectedSubjectId(sub.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs border cursor-pointer ${
                      selectedSubjectId === sub.id
                        ? 'bg-[#EDEAE0] text-[#161A1E] border-[#EDEAE0] font-bold'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span>{sub.code}</span>
                    <span className="hidden md:inline max-w-[130px] truncate opacity-80 font-sans font-normal text-[11px]">
                      {sub.name}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(true)}
                  title="Customize or add subjects"
                  className="inline-flex items-center gap-1 px-2 py-1 border border-dashed border-[var(--border-strong)] font-mono text-[11px] text-[var(--text-secondary)] hover:text-[#FF4F00] hover:border-[#FF4F00] cursor-pointer"
                >
                  {selectedSubjectId !== 'all' ? (
                    <>
                      <Edit3 size={12} />
                      <span className="hidden sm:inline">EDIT</span>
                    </>
                  ) : (
                    <>
                      <FolderPlus size={12} />
                      <span className="hidden sm:inline">SUBJECTS</span>
                    </>
                  )}
                </button>
              </div>

              {/* Type Filter + Pin */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'syllabus', 'note', 'code', 'lab'] as FilterTab[]).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-2.5 py-1 font-mono text-xs uppercase border cursor-pointer ${
                        activeTab === tab
                          ? 'border-[#FF4F00] text-[#FF4F00] bg-[#FF4F00]/10 font-bold'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setPinnedOnly((p) => !p)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 font-mono text-xs border cursor-pointer ${
                    pinnedOnly
                      ? 'border-[#35D07F] text-[#35D07F] bg-[#35D07F]/10'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Pin size={11} /> PINNED
                </button>
              </div>
            </div>

            {/* Modular 12-Col Telemetry Grid */}
            {filteredItems.length === 0 ? (
              <div className="telemetry-panel p-12 text-center space-y-3">
                <div className="font-mono text-xs text-[#FF4F00]">
                  STATUS // NO_RECORDS_FOUND
                </div>
                <p className="text-sm text-[var(--text-secondary)]">
                  Add syllabus topics, notes, code snippets, or lab experiments to your permanent vault.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <AnimatePresence mode="popLayout">
                  {filteredItems.map((item) => {
                    const sub = subjectMap.get(item.subjectId);
                    const meta = TYPE_META[item.type];
                    const Icon = meta.Icon;
                    return (
                      <motion.article
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        whileHover={{ y: -2 }}
                        onClick={() => setViewingItem(item)}
                        className="telemetry-panel telemetry-reticle p-4 flex flex-col justify-between gap-4 hover:border-[#FF4F00] transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[var(--border-subtle)]">
                            <span
                              className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold ${meta.accent}`}
                            >
                              <Icon size={12} />
                              {meta.label}
                            </span>
                            <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                              {sub && <span>{sub.code}</span>}
                              {item.isPinned && (
                                <Pin size={12} className="text-[#FF4F00]" />
                              )}
                            </div>
                          </div>

                          <div className="font-mono text-[11px] text-[var(--text-muted)] mb-1">
                            {item.unit}
                          </div>
                          <h3 className="font-display font-bold text-base leading-snug line-clamp-2">
                            {item.title}
                          </h3>
                          {item.summary && (
                            <p className="text-xs text-[var(--text-secondary)] mt-2 line-clamp-2 leading-relaxed">
                              {item.summary}
                            </p>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                          <AuthorChip stamp={item.lastEditedBy} />
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.status === 'mastered' && (
                              <span
                                title="Mastered"
                                className="inline-flex items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 border border-[#35D07F]/40 text-[#35D07F]"
                              >
                                <CheckCircle2 size={10} /> READY
                              </span>
                            )}
                            {item.attachments && item.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 border border-[#38BDF8]/40 text-[#38BDF8]">
                                <Paperclip size={10} /> {item.attachments.length}
                              </span>
                            )}
                            {item.codeBlocks.length > 0 && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 border border-[#35D07F]/40 text-[#35D07F]">
                                {item.codeBlocks.length} CODE
                              </span>
                            )}
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-4">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-2.5 font-mono text-xs text-[var(--text-secondary)]">
          <span>© 2026 Built by</span>
          <span className="font-bold text-[var(--text-primary)]">Ismail Shah</span>
          <span>·</span>
          <span className="px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold text-[11px]">
            IB products
          </span>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <OnboardingModal
        key={`onboarding-${onboardingOpen}-${currentUser?.id ?? 'anon'}`}
        open={onboardingOpen}
        canClose={Boolean(currentUser)}
        passkey={passkey}
        existingMembers={workspace.members}
        currentUser={currentUser}
        onAuthenticated={handleAuthenticatedUser}
        onMembersUpdated={(updatedMembers, removedId, message) => {
          updateWorkspace((prev) => ({ ...prev, members: updatedMembers }));
          if (fbState.config && cloudStatus === 'connected') {
            removeMemberFromCloud(fbState.config, fbState.groupId, removedId).catch(
              () => {}
            );
          }
          if (message) showToast(message, 'ok');
        }}
        onSignOut={() => {
          saveCurrentUser(null);
          setCurrentUser(null);
          showToast('Signed out from this browser');
        }}
        onClose={() => setOnboardingOpen(false)}
      />

      <ItemDetailModal
        item={resolvedViewingItem}
        subject={resolvedViewingItem ? subjectMap.get(resolvedViewingItem.subjectId) : undefined}
        passkey={passkey}
        onClose={() => setViewingItem(null)}
        onEdit={(item) => {
          setViewingItem(null);
          setEditingItem(item);
          setEditorOpen(true);
        }}
        onDelete={(id) => {
          updateWorkspace((prev) => ({
            ...prev,
            items: prev.items.filter((i) => i.id !== id),
          }));
          pushCloudMutation('deleteItem', { id }, 'Entry deleted');
          if (fbState.config && cloudStatus === 'connected') {
            deleteItemFromCloud(fbState.config, fbState.groupId, id).catch(() => {});
          }
          setViewingItem(null);
        }}
        onTogglePin={(id) => {
          let updated: VaultItem | null = null;
          updateWorkspace((prev) => ({
            ...prev,
            items: prev.items.map((i) => {
              if (i.id === id) {
                updated = { ...i, isPinned: !i.isPinned };
                return updated;
              }
              return i;
            }),
          }));
          if (updated) {
            const nextItem = updated as VaultItem;
            pushCloudMutation(
              'upsertItem',
              nextItem,
              nextItem.isPinned ? 'Pinned to top' : 'Unpinned'
            );
          }
          if (updated && fbState.config && cloudStatus === 'connected') {
            syncItemToCloud(fbState.config, fbState.groupId, updated).catch(() => {});
          }
          setViewingItem((prev) =>
            prev && prev.id === id ? { ...prev, isPinned: !prev.isPinned } : prev
          );
        }}
        onCycleStatus={(id, nextStatus) => {
          let updated: VaultItem | null = null;
          updateWorkspace((prev) => ({
            ...prev,
            items: prev.items.map((i) => {
              if (i.id === id) {
                updated = { ...i, status: nextStatus };
                return updated;
              }
              return i;
            }),
          }));
          if (updated) {
            const nextItem = updated as VaultItem;
            pushCloudMutation(
              'upsertItem',
              nextItem,
              `Marked as ${nextStatus.replace('-', ' ')}`
            );
          }
          if (updated && fbState.config && cloudStatus === 'connected') {
            syncItemToCloud(fbState.config, fbState.groupId, updated).catch(() => {});
          }
          setViewingItem((prev) =>
            prev && prev.id === id ? { ...prev, status: nextStatus } : prev
          );
        }}
        onAskAI={(item) => {
          setViewingItem(null);
          setAiFocusItem(item);
          setAiOpen(true);
        }}
      />

      {currentUser && (
        <>
          <ItemEditorModal
            key={editingItem?.id ?? `new-${activeTab}-${editorOpen}`}
            open={editorOpen}
            editingItem={editingItem}
            defaultType={activeTab === 'all' ? 'note' : activeTab}
            passkey={passkey}
            subjects={workspace.subjects}
            currentUser={currentUser}
            geminiKey={geminiKey}
            onClose={() => {
              setEditorOpen(false);
              setEditingItem(null);
            }}
            onEnsureSubject={handleEnsureSubject}
            onSave={handleSaveItem}
          />
          <SubjectModal
            key={`subject-${subjectModalOpen}-${selectedSubjectId}`}
            open={subjectModalOpen}
            subjects={workspace.subjects}
            initialEditId={selectedSubjectId !== 'all' ? selectedSubjectId : null}
            currentUser={currentUser}
            onClose={() => setSubjectModalOpen(false)}
            onSaveSubject={(sub: Subject, isEdit: boolean) => {
              updateWorkspace((prev) => ({
                ...prev,
                subjects: isEdit
                  ? prev.subjects.map((s) => (s.id === sub.id ? sub : s))
                  : [...prev.subjects, sub],
              }));
              pushCloudMutation(
                'upsertSubject',
                sub,
                isEdit ? `Updated ${sub.code} (${sub.name})` : `Added subject ${sub.code}`
              );
              if (fbState.config && cloudStatus === 'connected') {
                syncSubjectToCloud(fbState.config, fbState.groupId, sub).catch(() => {});
              }
            }}
            onDeleteSubject={(subjectId: string) => {
              const remaining = workspace.subjects.filter((s) => s.id !== subjectId);
              if (remaining.length === 0) return;
              const fallbackId = remaining[0].id;
              const movedItems = workspace.items.filter((i) => i.subjectId === subjectId);
              const nextItems = workspace.items.map((i) =>
                i.subjectId === subjectId ? { ...i, subjectId: fallbackId } : i
              );
              updateWorkspace((prev) => ({
                ...prev,
                subjects: prev.subjects.filter((s) => s.id !== subjectId),
                items: nextItems,
              }));
              if (selectedSubjectId === subjectId) setSelectedSubjectId('all');
              pushCloudMutation('deleteSubject', { id: subjectId }, 'Subject deleted');
              if (movedItems.length > 0) {
                pushCloudMutation(
                  'upsertItems',
                  movedItems.map((i) => ({ ...i, subjectId: fallbackId }))
                );
              }
              if (fbState.config && cloudStatus === 'connected') {
                deleteSubjectFromCloud(fbState.config, fbState.groupId, subjectId).catch(
                  () => {}
                );
              }
            }}
          />
          <FolderUploadModal
            key={`folder-${folderUploadOpen}`}
            open={folderUploadOpen}
            passkey={passkey}
            subjects={workspace.subjects}
            currentUser={currentUser}
            onClose={() => setFolderUploadOpen(false)}
            onEnsureSubject={handleEnsureSubject}
            onImportItems={(newItems) => {
              updateWorkspace((prev) => ({
                ...prev,
                items: [...newItems, ...prev.items],
              }));
              pushCloudMutation(
                'upsertItems',
                newItems,
                `Imported ${newItems.length} vault entry(ies)`
              );
              if (fbState.config && cloudStatus === 'connected') {
                newItems.forEach((it) => {
                  syncItemToCloud(fbState.config!, fbState.groupId, it).catch(() => {});
                });
              }
              setMode('vault');
            }}
          />
        </>
      )}

      <CommandSearchModal
        key={`search-${searchOpen}`}
        open={searchOpen}
        items={workspace.items}
        subjects={workspace.subjects}
        geminiKey={geminiKey}
        onClose={() => setSearchOpen(false)}
        onSelectItem={(item) => setViewingItem(item)}
      />

      <AIAssistantDrawer
        open={aiOpen}
        items={workspace.items}
        subjects={workspace.subjects}
        focusedItem={aiFocusItem}
        geminiKey={geminiKey}
        onClose={() => setAiOpen(false)}
        onClearFocus={() => setAiFocusItem(null)}
      />

      <SettingsModal
        key={`settings-${settingsOpen}`}
        open={settingsOpen}
        theme={theme}
        geminiKey={geminiKey}
        firebaseConfig={fbState.config}
        groupId={fbState.groupId}
        cloudStatus={fbState.config ? cloudStatus : vercelCloudActive ? 'connected' : cloudStatus}
        vercelCloudActive={vercelCloudActive}
        storageStats={cloudStorageStats ?? estimateLocalStorageStats(workspace)}
        cloudError={cloudError}
        workspace={workspace}
        onChangeTheme={(pref) => {
          setTheme(pref);
          applyThemePreference(pref);
        }}
        onSaveGeminiKey={(key) => {
          setGeminiKey(key);
          saveGeminiKey(key);
        }}
        onConnectCloud={handleConnectCloud}
        onDisconnectCloud={() => {
          unsubRef.current?.();
          unsubRef.current = null;
          saveFirebaseConfig(null, 'brocode-main');
          setFbState({ config: null, groupId: 'brocode-main' });
          setCloudStatus('local');
          setCloudError('');
        }}
        onImportWorkspace={(imported) => {
          updateWorkspace(() => imported);
          pushCloudMutation('replaceAll', imported, 'Workspace backup restored');
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {/* 85% Storage Capacity Alert Popup */}
      <ConfirmDialog
        open={storage85AlertOpen}
        title="STORAGE_LIMIT_WARNING (85%+)"
        message={`Cloud storage has reached ${(cloudStorageStats?.percent ?? 85).toFixed(1)}% of the 1 GB free tier limit. Open Settings to export a JSON/Markdown backup and shift older files out of the vault.`}
        confirmLabel="OPEN_SETTINGS"
        onCancel={() => setStorage85AlertOpen(false)}
        onConfirm={() => {
          setStorage85AlertOpen(false);
          setSettingsOpen(true);
        }}
      />

      {/* Snackbar / Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 telemetry-panel shadow-2xl font-mono text-xs flex items-center gap-2.5 ${
              toast.kind === 'err'
                ? 'border-[#FF4F00] text-[#FF4F00]'
                : 'border-[#35D07F] text-[var(--text-primary)]'
            }`}
          >
            <span
              className={`w-2 h-2 ${
                toast.kind === 'err' ? 'bg-[#FF4F00]' : 'bg-[#35D07F]'
              }`}
            />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
