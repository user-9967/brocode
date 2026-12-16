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
  VaultAttachment,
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

export function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeMemberName(name: string): string {
  return name
    .trim()
    .replace(/\s*\(founder\)\s*$/i, '')
    .replace(/\s+founder\s*$/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function isFounderEntity(entity?: {
  id?: string;
  userId?: string;
  name?: string;
  isFounder?: boolean;
} | null): boolean {
  if (!entity) return false;
  return Boolean(
    entity.isFounder ||
      entity.id === 'seed-ismail' ||
      entity.userId === 'seed-ismail' ||
      (entity.name && normalizeMemberName(entity.name) === 'ismail')
  );
}

export function makeAuthorStamp(user: UserProfile) {
  return {
    userId: user.id,
    name: user.name,
    avatarType: user.avatarType,
    avatarValue: user.avatarValue,
    color: user.color,
    timestamp: new Date().toISOString(),
    isFounder: isFounderEntity(user),
  };
}

export function loadFounderToken(): string {
  try {
    return sessionStorage.getItem('brocode_founder_token_v1') ?? '';
  } catch {
    return '';
  }
}

export function saveFounderToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem('brocode_founder_token_v1', token);
    } else {
      sessionStorage.removeItem('brocode_founder_token_v1');
    }
  } catch {
    // Ignore
  }
}

export function loadCurrentUser(): UserProfile | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (!raw) {
      // Remove any legacy persistent login left by earlier versions (Lab PC safety)
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      return null;
    }
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function saveCurrentUser(user: UserProfile | null): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    if (user) {
      sessionStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
      if (!isFounderEntity(user)) {
        saveFounderToken(null);
      }
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      saveFounderToken(null);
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

export async function deleteSubjectFromCloud(
  config: FirebaseConfig,
  groupId: string,
  subjectId: string
): Promise<void> {
  const db = getDb(config);
  await deleteDoc(
    doc(db, 'workspaces', groupId || 'brocode-main', 'subjects', subjectId)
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

export async function removeMemberFromCloud(
  config: FirebaseConfig,
  groupId: string,
  memberId: string
): Promise<void> {
  const db = getDb(config);
  await deleteDoc(
    doc(db, 'workspaces', groupId || 'brocode-main', 'members', memberId)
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

export interface CloudMutationResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  error?: string;
  data?: T;
  offline?: boolean;
}

export async function fetchVercelCloudVault(
  passkey: string,
  options?: { blackboardOnly?: boolean }
): Promise<(Partial<WorkspaceState> & { storage?: StorageStats }) | null> {
  try {
    const qs = options?.blackboardOnly ? '?blackboardOnly=1' : '';
    const res = await fetch(`/api/vault${qs}`, {
      headers: { 'x-brocode-key': passkey },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      seeded: boolean;
      items?: VaultItem[] | null;
      subjects?: Subject[] | null;
      members: UserProfile[] | null;
      blackboard: LiveBlackboardState | null;
      storage?: StorageStats;
    };
    if (!data.seeded && !options?.blackboardOnly) {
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

export async function mutateVercelCloudVault<T = Record<string, unknown>>(
  passkey: string,
  action:
    | 'seed'
    | 'replaceAll'
    | 'upsertItem'
    | 'upsertItems'
    | 'deleteItem'
    | 'upsertSubject'
    | 'deleteSubject'
    | 'upsertMember'
    | 'registerMember'
    | 'loginMember'
    | 'updateMemberProfile'
    | 'removeMember'
    | 'updateBlackboard',
  payload: unknown
): Promise<CloudMutationResult<T>> {
  try {
    const res = await fetch('/api/vault', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-brocode-key': passkey,
      },
      body: JSON.stringify({ action, payload }),
    });
    const text = await res.text().catch(() => '');
    let parsed = {} as T & { error?: string };
    let hasJsonError = false;
    try {
      if (text) {
        parsed = JSON.parse(text) as T & { error?: string };
        hasJsonError = typeof parsed.error === 'string';
      }
    } catch {
      // Static 404 HTML page in local vite dev without Vercel functions
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: parsed.error || `Request failed (${res.status})`,
        offline: res.status === 404 && !hasJsonError,
      };
    }
    return { ok: true, status: res.status, data: parsed };
  } catch {
    return { ok: false, status: 0, error: 'Network error', offline: true };
  }
}

async function sha256Local(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return text;
}

export async function loginMemberWithPassword(
  passkey: string,
  name: string,
  password: string,
  localMembers: UserProfile[]
): Promise<{
  ok: boolean;
  error?: string;
  member?: UserProfile;
  members?: UserProfile[];
  passwordClaimed?: boolean;
}> {
  const res = await mutateVercelCloudVault<{
    member: UserProfile;
    members: UserProfile[];
    passwordClaimed?: boolean;
    founderToken?: string;
  }>(passkey, 'loginMember', { name, password });

  if (res.ok && res.data?.member) {
    if (res.data.founderToken) saveFounderToken(res.data.founderToken);
    return {
      ok: true,
      member: res.data.member,
      members: res.data.members,
      passwordClaimed: res.data.passwordClaimed,
    };
  }
  if (!res.offline) {
    return { ok: false, error: res.error || 'Login failed.' };
  }

  // Offline local dev fallback
  const norm = normalizeMemberName(name);
  const idx = localMembers.findIndex((m) => normalizeMemberName(m.name) === norm);
  if (idx === -1) {
    return { ok: false, error: 'User name not found. Create an account first.' };
  }
  const existing = localMembers[idx];
  const passHash = await sha256Local(password);
  if (existing.passwordHash) {
    if (existing.passwordHash !== passHash) {
      return { ok: false, error: `Wrong password for "${existing.name}".` };
    }
    return { ok: true, member: existing, members: localMembers };
  }
  const updated: UserProfile = {
    ...existing,
    isFounder: isFounderEntity(existing),
    hasPassword: true,
    passwordHash: passHash,
  };
  return {
    ok: true,
    member: updated,
    members: localMembers.map((m, i) => (i === idx ? updated : m)),
    passwordClaimed: true,
  };
}

export async function registerMemberWithPassword(
  passkey: string,
  member: UserProfile,
  password: string,
  localMembers: UserProfile[]
): Promise<{
  ok: boolean;
  error?: string;
  member?: UserProfile;
  members?: UserProfile[];
}> {
  const res = await mutateVercelCloudVault<{
    member: UserProfile;
    members: UserProfile[];
  }>(passkey, 'registerMember', { member, password });

  if (res.ok && res.data?.member) {
    return { ok: true, member: res.data.member, members: res.data.members };
  }
  if (!res.offline) {
    return { ok: false, error: res.error || 'Could not register account.' };
  }

  // Offline local dev fallback
  const norm = normalizeMemberName(member.name);
  if (norm === 'ismail' || localMembers.some((m) => normalizeMemberName(m.name) === norm)) {
    return {
      ok: false,
      error: 'This name already exists. Enter its password to log in.',
    };
  }
  const passHash = await sha256Local(password);
  const created: UserProfile = {
    ...member,
    isFounder: false,
    hasPassword: true,
    passwordHash: passHash,
  };
  return { ok: true, member: created, members: [...localMembers, created] };
}

export async function updateMemberProfileCloud(
  passkey: string,
  payload: UserProfile & { currentPassword?: string; newPassword?: string },
  localMembers: UserProfile[]
): Promise<{
  ok: boolean;
  error?: string;
  member?: UserProfile;
  members?: UserProfile[];
}> {
  const res = await mutateVercelCloudVault<{
    member: UserProfile;
    members: UserProfile[];
    founderToken?: string;
  }>(passkey, 'updateMemberProfile', payload);

  if (res.ok && res.data?.member) {
    if (res.data.founderToken) saveFounderToken(res.data.founderToken);
    return { ok: true, member: res.data.member, members: res.data.members };
  }
  if (!res.offline) {
    return { ok: false, error: res.error || 'Profile update failed.' };
  }

  const norm = normalizeMemberName(payload.name);
  if (localMembers.some((m) => m.id !== payload.id && normalizeMemberName(m.name) === norm)) {
    return { ok: false, error: 'That name is already taken.' };
  }
  const nextMembers = localMembers.map((m) => (m.id === payload.id ? payload : m));
  return { ok: true, member: payload, members: nextMembers };
}

export async function removeMemberAsFounder(
  passkey: string,
  targetId: string,
  localMembers: UserProfile[],
  founderPassword?: string
): Promise<{
  ok: boolean;
  error?: string;
  needsFounderPassword?: boolean;
  members?: UserProfile[];
}> {
  const founderToken = loadFounderToken();
  const res = await mutateVercelCloudVault<{
    removedId: string;
    members: UserProfile[];
    founderToken?: string;
  }>(passkey, 'removeMember', {
    targetId,
    ...(founderToken ? { founderToken } : {}),
    ...(founderPassword ? { founderPassword } : {}),
  });

  if (res.ok && res.data?.members) {
    if (res.data.founderToken) saveFounderToken(res.data.founderToken);
    return { ok: true, members: res.data.members };
  }
  if (!res.offline) {
    return {
      ok: false,
      error: res.error || 'Could not remove member.',
      needsFounderPassword: res.status === 403,
    };
  }

  // Offline local dev fallback
  const target = localMembers.find((m) => m.id === targetId);
  if (!target) return { ok: false, error: 'Member not found.' };
  if (isFounderEntity(target)) return { ok: false, error: 'Founder cannot be removed.' };
  return {
    ok: true,
    members: localMembers.filter((m) => m.id !== targetId),
  };
}

export function getAttachmentUrl(
  att: VaultAttachment,
  passkey: string,
  download = false
): string {
  if (att.localDataUrl) return att.localDataUrl;
  const params = new URLSearchParams({
    path: att.pathname,
    name: att.name,
    key: passkey || 'CB108',
    ...(download ? { download: '1' } : {}),
  });
  return `/api/file?${params.toString()}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function uploadVaultAttachment(
  passkey: string,
  file: File
): Promise<{ ok: boolean; attachment?: VaultAttachment; error?: string }> {
  const MAX_BYTES = 4_000_000;
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty.` };
  }
  if (file.size > MAX_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" is ${formatBytes(file.size)}. Max 4 MB per file.`,
    };
  }

  try {
    const res = await fetch('/api/file', {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'x-brocode-key': passkey || 'CB108',
        'x-file-name': encodeURIComponent(file.name),
      },
      body: file,
    });
    const text = await res.text().catch(() => '');
    let parsed: { attachment?: VaultAttachment; error?: string } = {};
    try {
      if (text) parsed = JSON.parse(text) as typeof parsed;
    } catch {
      // Non-JSON 404 in local vite dev
    }

    if (res.ok && parsed.attachment) {
      return { ok: true, attachment: parsed.attachment };
    }
    if (res.status !== 404 || parsed.error) {
      return {
        ok: false,
        error: parsed.error || `Upload failed (${res.status})`,
      };
    }
  } catch {
    // Offline fallback below for local Vite dev
  }

  // Local dev fallback when /api/file is not running
  if (file.size > 512_000) {
    return {
      ok: false,
      error: 'Cloud file server unavailable locally for files > 512 KB.',
    };
  }
  const localDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Read failed'));
    reader.readAsDataURL(file);
  });
  return {
    ok: true,
    attachment: {
      id: createUniqueId('att'),
      name: file.name,
      size: file.size,
      mimeType: file.type || 'application/octet-stream',
      pathname: `local/${file.name}`,
      uploadedAt: new Date().toISOString(),
      localDataUrl,
    },
  };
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
