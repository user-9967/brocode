import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  getDocs,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  FirebaseConfig,
  LiveBlackboardState,
  StorageStats,
  Subject,
  ThemePreference,
  UserProfile,
  VaultItem,
  WorkspaceState,
} from '../types';
import { SEED_ITEMS, SEED_MEMBERS, SEED_SUBJECTS } from '../data/seedData';

const STORAGE_KEYS = {
  WORKSPACE: 'brocode_workspace_v1',
  CURRENT_USER: 'brocode_current_user_v1',
  FIREBASE_CONFIG: 'brocode_firebase_config_v1',
  GEMINI_KEY: 'brocode_gemini_key_v1',
  THEME: 'color-scheme',
} as const;

export function getDefaultWorkspace(): WorkspaceState {
  return {
    groupName: 'BROCODE // MISSION VAULT',
    groupCode: 'CB108',
    members: SEED_MEMBERS,
    subjects: SEED_SUBJECTS,
    items: SEED_ITEMS,
    blackboard: {
      title: 'LIVE_BLACKBOARD // SHARED SCRATCHPAD',
      liveNotes:
        '// Quick Lecture Notes & Shared Scratchpad\n// Anyone in the group can type here simultaneously.\n\n- Remember: Merge Sort space complexity = O(n)\n- Banker’s Algorithm: Need[i] = Max[i] - Allocation[i]',
      strokes: [],
      snapshots: [],
    },
  };
}

const CHANNEL_NAME = 'brocode_live_sync_v1';

export function broadcastWorkspaceUpdate(state: WorkspaceState): void {
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(state);
    channel.close();
  } catch {
    // BroadcastChannel unsupported
  }
}

export function subscribeLocalBroadcast(
  onUpdate: (state: WorkspaceState) => void
): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (e) => {
      if (e.data && e.data.items && e.data.subjects) {
        onUpdate(e.data as WorkspaceState);
      }
    };
  } catch {
    // Ignore
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEYS.WORKSPACE && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue) as WorkspaceState;
        if (parsed.items && parsed.subjects) onUpdate(parsed);
      } catch {
        // Ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    channel?.close();
    window.removeEventListener('storage', onStorage);
  };
}

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WORKSPACE);
    if (!raw) return getDefaultWorkspace();
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!parsed.items || !parsed.subjects || !parsed.members) {
      return getDefaultWorkspace();
    }
    return parsed;
  } catch {
    return getDefaultWorkspace();
  }
}

export function saveWorkspaceLocal(
  state: WorkspaceState
): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(STORAGE_KEYS.WORKSPACE, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Browser storage quota exceeded. Export a JSON backup or connect Firebase.';
    return { ok: false, error: msg };
  }
}

export function loadCurrentUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function saveCurrentUser(user: UserProfile | null): void {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  } catch {
    // Ignore
  }
}

export function loadGeminiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, key.trim());
    } else {
      localStorage.removeItem(STORAGE_KEYS.GEMINI_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadFirebaseConfig(): { config: FirebaseConfig | null; groupId: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FIREBASE_CONFIG);
    if (raw) {
      return JSON.parse(raw) as { config: FirebaseConfig | null; groupId: string };
    }
    const envCfg = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined;
    if (envCfg) {
      return {
        config: JSON.parse(envCfg) as FirebaseConfig,
        groupId: (import.meta.env.VITE_FIREBASE_GROUP as string | undefined) || 'brocode-cb108',
      };
    }
    return { config: null, groupId: 'brocode-cb108' };
  } catch {
    return { config: null, groupId: 'brocode-cb108' };
  }
}

export function saveFirebaseConfig(config: FirebaseConfig | null, groupId: string): void {
  try {
    if (config) {
      localStorage.setItem(STORAGE_KEYS.FIREBASE_CONFIG, JSON.stringify({ config, groupId }));
    } else {
      localStorage.removeItem(STORAGE_KEYS.FIREBASE_CONFIG);
    }
  } catch {
    // Ignore
  }
}

export function getThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.THEME);
    if (stored === 'light' || stored === 'dark') return stored;
    return 'system';
  } catch {
    return 'system';
  }
}

export function applyThemePreference(pref: ThemePreference): void {
  try {
    if (pref === 'system') {
      localStorage.removeItem(STORAGE_KEYS.THEME);
    } else {
      localStorage.setItem(STORAGE_KEYS.THEME, pref);
    }
  } catch {
    // Ignore
  }
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
  }
}

let activeApp: FirebaseApp | null = null;

function getDb(config: FirebaseConfig) {
  if (!activeApp) {
    const existing = getApps().find((a) => a.name === 'brocode-sync');
    activeApp = existing ?? initializeApp(config, 'brocode-sync');
  }
  return getFirestore(activeApp);
}

/**
 * Granular subcollection sync so concurrent edits to items, subjects, members,
 * and the Live Blackboard never overwrite each other.
 */
export async function connectFirebaseSync(
  config: FirebaseConfig,
  groupId: string,
  localState: WorkspaceState,
  onPatch: (patch: Partial<WorkspaceState>) => void,
  onStatus: (status: 'connected' | 'error', message?: string) => void
): Promise<Unsubscribe | null> {
  try {
    if (activeApp) {
      await deleteApp(activeApp);
      activeApp = null;
    }
    const db = getDb(config);
    const gid = groupId || 'brocode-main';

    const itemsCol = collection(db, 'workspaces', gid, 'items');
    const subjectsCol = collection(db, 'workspaces', gid, 'subjects');
    const membersCol = collection(db, 'workspaces', gid, 'members');
    const boardRef = doc(db, 'workspaces', gid, 'meta', 'blackboard');

    // Seed remote subcollections if empty
    const existingItems = await getDocs(itemsCol);
    if (existingItems.empty) {
      const batch = writeBatch(db);
      localState.items.forEach((it) => batch.set(doc(itemsCol, it.id), it));
      localState.subjects.forEach((sub) => batch.set(doc(subjectsCol, sub.id), sub));
      localState.members.forEach((m) => batch.set(doc(membersCol, m.id), m));
      if (localState.blackboard) {
        batch.set(boardRef, localState.blackboard);
      }
      await batch.commit();
    }

    onStatus('connected');

    const unsubItems = onSnapshot(
      itemsCol,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as VaultItem);
        onPatch({ items });
      },
      (err) => onStatus('error', err.message)
    );

    const unsubSubjects = onSnapshot(
      subjectsCol,
      (snap) => {
        const subjects = snap.docs.map((d) => d.data() as Subject);
        if (subjects.length > 0) onPatch({ subjects });
      },
      (err) => onStatus('error', err.message)
    );

    const unsubMembers = onSnapshot(
      membersCol,
      (snap) => {
        const members = snap.docs.map((d) => d.data() as UserProfile);
        if (members.length > 0) onPatch({ members });
      },
      (err) => onStatus('error', err.message)
    );

    const unsubBoard = onSnapshot(
      boardRef,
      (snap) => {
        if (snap.exists()) {
          onPatch({ blackboard: snap.data() as LiveBlackboardState });
        }
      },
      (err) => onStatus('error', err.message)
    );

    return () => {
      unsubItems();
      unsubSubjects();
      unsubMembers();
      unsubBoard();
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Firebase connection failed';
    onStatus('error', msg);
    return null;
  }
}

export async function syncItemToCloud(
  config: FirebaseConfig,
  groupId: string,
  item: VaultItem
): Promise<void> {
  const db = getDb(config);
  await setDoc(doc(db, 'workspaces', groupId || 'brocode-main', 'items', item.id), item);
}

export async function deleteItemFromCloud(
  config: FirebaseConfig,
  groupId: string,
  itemId: string
): Promise<void> {
  const db = getDb(config);
  await deleteDoc(doc(db, 'workspaces', groupId || 'brocode-main', 'items', itemId));
}

export async function syncSubjectToCloud(
  config: FirebaseConfig,
  groupId: string,
  subject: Subject
): Promise<void> {
  const db = getDb(config);
  await setDoc(
    doc(db, 'workspaces', groupId || 'brocode-main', 'subjects', subject.id),
    subject
  );
}

export async function syncMemberToCloud(
  config: FirebaseConfig,
  groupId: string,
  member: UserProfile
): Promise<void> {
  const db = getDb(config);
  await setDoc(
    doc(db, 'workspaces', groupId || 'brocode-main', 'members', member.id),
    member
  );
}

export async function syncBlackboardToCloud(
  config: FirebaseConfig,
  groupId: string,
  board: LiveBlackboardState
): Promise<void> {
  const db = getDb(config);
  await setDoc(
    doc(db, 'workspaces', groupId || 'brocode-main', 'meta', 'blackboard'),
    board
  );
}

/* ---------- Built-in Vercel Blob Cloud Backend (/api/vault) ---------- */

export async function fetchVercelCloudVault(
  passkey: string
): Promise<(Partial<WorkspaceState> & { storage?: StorageStats }) | null> {
  try {
    const res = await fetch('/api/vault', {
      headers: { 'x-brocode-key': passkey },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      seeded: boolean;
      items: VaultItem[] | null;
      subjects: Subject[] | null;
      members: UserProfile[] | null;
      blackboard: LiveBlackboardState | null;
      storage?: StorageStats;
    };
    if (!data.seeded) {
      const def = getDefaultWorkspace();
      await mutateVercelCloudVault(passkey, 'seed', def);
      return { ...def, storage: data.storage };
    }
    return {
      items: data.items ?? undefined,
      subjects: data.subjects ?? undefined,
      members: data.members ?? undefined,
      blackboard: data.blackboard ?? undefined,
      storage: data.storage,
    };
  } catch {
    return null;
  }
}

export function estimateLocalStorageStats(state: WorkspaceState): StorageStats {
  const bytes = new Blob([JSON.stringify(state)]).size;
  const limitBytes = 1024 * 1024 * 1024; // 1 GB Vercel Blob Hobby limit
  return {
    usedBytes: bytes,
    limitBytes,
    percent: Math.min(100, Number(((bytes / limitBytes) * 100).toFixed(2))),
  };
}

export async function mutateVercelCloudVault(
  passkey: string,
  action:
    | 'seed'
    | 'replaceAll'
    | 'upsertItem'
    | 'upsertItems'
    | 'deleteItem'
    | 'upsertSubject'
    | 'upsertMember'
    | 'updateBlackboard',
  payload: unknown
): Promise<boolean> {
  try {
    const res = await fetch('/api/vault', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-brocode-key': passkey,
      },
      body: JSON.stringify({ action, payload }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function exportWorkspaceJSON(state: WorkspaceState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `brocode-vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportWorkspaceMarkdown(state: WorkspaceState): void {
  const lines: string[] = [
    `# ${state.groupName}`,
    `Exported: ${new Date().toLocaleString()}`,
    '',
  ];

  for (const sub of state.subjects) {
    lines.push(`## ${sub.code}: ${sub.name} (${sub.semester})`);
    const subItems = state.items.filter((i) => i.subjectId === sub.id);
    for (const item of subItems) {
      lines.push(`### [${item.type.toUpperCase()}] ${item.title} (${item.unit})`);
      lines.push(`*Added by ${item.createdBy.name} • Last edited by ${item.lastEditedBy.name}*`);
      lines.push('');
      if (item.summary) lines.push(`> ${item.summary}\n`);
      if (item.markdown) lines.push(item.markdown + '\n');
      if (item.labFields) {
        lines.push(`- **Aim:** ${item.labFields.aim}`);
        lines.push(`- **Apparatus:** ${item.labFields.apparatus}`);
        lines.push(`- **Algorithm:**\n${item.labFields.algorithm}`);
        if (item.labFields.sampleOutput) {
          lines.push(`- **Output:**\n\`\`\`\n${item.labFields.sampleOutput}\n\`\`\``);
        }
        if (item.labFields.vivaQuestions.length > 0) {
          lines.push(`- **Viva Questions:**`);
          item.labFields.vivaQuestions.forEach((q) => lines.push(`  - ${q}`));
        }
        lines.push('');
      }
      for (const cb of item.codeBlocks) {
        lines.push(`**${cb.filename}**`);
        lines.push(`\`\`\`${cb.language}\n${cb.code}\n\`\`\`\n`);
      }
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `brocode-notes-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
