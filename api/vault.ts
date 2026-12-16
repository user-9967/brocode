import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { BlobPreconditionFailedError, del, get, head, list, put } from '@vercel/blob';

const PASSKEY = process.env.BROCODE_PASSKEY || 'CB108';
const FOUNDER_TOKEN_SECRET = process.env.BLOB_READ_WRITE_TOKEN || PASSKEY;
const HOBBY_BLOB_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB official Hobby limit
const MAX_REQUEST_BYTES = 3_800_000; // Guard under Vercel's 4.5 MB Function payload limit

const BLOB_PATHS = {
  items: 'brocode/items.json',
  subjects: 'brocode/subjects.json',
  members: 'brocode/members.json',
  blackboard: 'brocode/blackboard.json',
} as const;

interface StoredMember {
  id: string;
  name: string;
  role: string;
  avatarType: 'icon' | 'image';
  avatarValue: string;
  color: string;
  joinedAt: string;
  isFounder?: boolean;
  passwordHash?: string;
  hasPassword?: boolean;
}

interface SnapshotItem {
  id: string;
  title: string;
  content: string;
  savedBy: unknown;
}

interface StoredBlackboard {
  title: string;
  liveNotes: string;
  strokes: unknown[];
  snapshots?: SnapshotItem[];
  lastEditedBy?: { userId?: string; name?: string } & Record<string, unknown>;
  version?: number;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function unauthorized(msg = 'Unauthorized') {
  return Response.json({ error: msg }, { status: 401 });
}

function isAuthorized(req: Request): boolean {
  const key = (req.headers.get('x-brocode-key') ?? '').trim();
  const a = Buffer.from(key, 'utf8');
  const b = Buffer.from(PASSKEY, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeMemberName(name: string): string {
  return name
    .trim()
    .replace(/\s*\(founder\)\s*$/i, '')
    .replace(/\s+founder\s*$/i, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isFounderMember(m: Pick<StoredMember, 'id' | 'name' | 'isFounder'>): boolean {
  return Boolean(
    m.isFounder ||
      m.id === 'seed-ismail' ||
      normalizeMemberName(m.name) === 'ismail'
  );
}

function sanitizeMember(m: StoredMember): Omit<StoredMember, 'passwordHash'> {
  const { passwordHash, ...rest } = m;
  return {
    ...rest,
    isFounder: isFounderMember(m),
    hasPassword: Boolean(passwordHash),
  };
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hexHash] = stored.split(':');
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

function createFounderToken(memberId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = `${memberId}:${exp}`;
  const sig = createHmac('sha256', FOUNDER_TOKEN_SECRET)
    .update(payload)
    .digest('hex');
  return `${payload}:${sig}`;
}

function verifyFounderToken(token?: string): boolean {
  if (!token) return false;
  const parts = token.split(':');
  if (parts.length !== 3) return false;
  const [memberId, expStr, sigHex] = parts;
  if (memberId !== 'seed-ismail') return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  if (!sigHex || sigHex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(sigHex)) {
    return false;
  }
  const expected = createHmac('sha256', FOUNDER_TOKEN_SECRET)
    .update(`${memberId}:${expStr}`)
    .digest();
  const actual = Buffer.from(sigHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJsonBlobWithEtag<T>(
  pathname: string
): Promise<{ data: T | null; etag?: string; size: number }> {
  try {
    const res = await get(pathname, { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) {
      return { data: null, size: 0 };
    }
    const [text, meta] = await Promise.all([
      new Response(res.stream).text(),
      head(res.blob.url).catch(() => null),
    ]);
    return {
      data: JSON.parse(text) as T,
      etag: meta?.etag,
      size: meta?.size ?? res.blob.size ?? Buffer.byteLength(text, 'utf8'),
    };
  } catch (err) {
    console.error(`Failed reading blob ${pathname}:`, err);
    return { data: null, size: 0 };
  }
}

async function writeJsonBlob(
  pathname: string,
  data: unknown,
  ifMatch?: string
): Promise<number> {
  const body = JSON.stringify(data);
  const res = await put(pathname, body, {
    access: 'private',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
    ...(ifMatch ? { ifMatch } : {}),
  });
  return res ? Buffer.byteLength(body, 'utf8') : 0;
}

async function mutateWithRetry<T>(
  pathname: string,
  fallback: T,
  transform: (current: T) => T | Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, etag } = await readJsonBlobWithEtag<T>(pathname);
    const next = await transform(data ?? fallback);
    try {
      await writeJsonBlob(pathname, next, etag);
      return next;
    } catch (err) {
      if (err instanceof BlobPreconditionFailedError && attempt < 4) {
        await sleep(25 + attempt * 30 + Math.random() * 25);
        continue;
      }
      throw err;
    }
  }
  throw new HttpError(409, 'Concurrent edit conflict — please retry');
}

function mergeBlackboardLines(currentText: string, incomingText: string): string {
  const baseLines = currentText ? currentText.split('\n') : [];
  const nextLines = incomingText ? incomingText.split('\n') : [];
  const existingSet = new Set(baseLines.map((l) => l.trimEnd()));
  const additions = nextLines.filter((l) => l.trim() && !existingSet.has(l.trimEnd()));
  if (additions.length === 0) return currentText || incomingText;
  if (!currentText.trim()) return incomingText;
  return `${currentText.replace(/\n+$/, '')}\n${additions.join('\n')}`;
}

function mergeSnapshots(
  currentSnaps: SnapshotItem[] = [],
  incomingSnaps: SnapshotItem[] = [],
  deletedSnapshotId?: string
): SnapshotItem[] {
  const map = new Map<string, SnapshotItem>();
  for (const s of incomingSnaps) {
    if (s.id && s.id !== deletedSnapshotId) map.set(s.id, s);
  }
  for (const s of currentSnaps) {
    if (s.id && s.id !== deletedSnapshotId && !map.has(s.id)) {
      map.set(s.id, s);
    }
  }
  return Array.from(map.values());
}

function buildStorageStats(sizes: number[]) {
  const usedBytes = sizes.reduce((sum, s) => sum + s, 0);
  const percent = Math.min(100, Number(((usedBytes / HOBBY_BLOB_LIMIT_BYTES) * 100).toFixed(2)));
  return {
    usedBytes,
    limitBytes: HOBBY_BLOB_LIMIT_BYTES,
    percent,
  };
}

export async function GET(req: Request): Promise<Response> {
  if (!isAuthorized(req)) return unauthorized();

  try {
    const url = new URL(req.url);
    if (url.searchParams.get('verify') === '1') {
      return Response.json(
        { ok: true },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const blackboardOnly = url.searchParams.get('blackboardOnly') === '1';

    if (blackboardOnly) {
      const [membersRes, boardRes] = await Promise.all([
        readJsonBlobWithEtag<StoredMember[]>(BLOB_PATHS.members),
        readJsonBlobWithEtag<StoredBlackboard>(BLOB_PATHS.blackboard),
      ]);
      return Response.json(
        {
          seeded: membersRes.data !== null,
          members: membersRes.data ? membersRes.data.map(sanitizeMember) : null,
          blackboard: boardRes.data,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [itemsRes, subjectsRes, membersRes, boardRes, listed] = await Promise.all([
      readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.items),
      readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.subjects),
      readJsonBlobWithEtag<StoredMember[]>(BLOB_PATHS.members),
      readJsonBlobWithEtag<StoredBlackboard>(BLOB_PATHS.blackboard),
      list({ prefix: 'brocode/' }).catch(() => null),
    ]);

    const blobSizes = listed?.blobs?.map((b) => b.size) ?? [
      itemsRes.size,
      subjectsRes.size,
      membersRes.size,
      boardRes.size,
    ];

    return Response.json(
      {
        seeded:
          itemsRes.data !== null &&
          subjectsRes.data !== null &&
          membersRes.data !== null,
        items: itemsRes.data,
        subjects: subjectsRes.data,
        members: membersRes.data ? membersRes.data.map(sanitizeMember) : null,
        blackboard: boardRes.data,
        storage: buildStorageStats(blobSizes),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    console.error('GET /api/vault failed:', err);
    return Response.json({ error: 'Cloud storage read failed' }, { status: 500 });
  }
}

interface VaultMutation {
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
    | 'updateBlackboard';
  payload: unknown;
}

export async function POST(req: Request): Promise<Response> {
  if (!isAuthorized(req)) return unauthorized();

  try {
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return Response.json(
        { error: 'Payload too large (max 3.8 MB per request).' },
        { status: 413 }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_REQUEST_BYTES) {
      return Response.json(
        { error: 'Payload too large (max 3.8 MB per request).' },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText) as VaultMutation;

    switch (body.action) {
      case 'seed':
      case 'replaceAll': {
        const ws = body.payload as {
          items: unknown[];
          subjects: unknown[];
          members: StoredMember[];
          blackboard: unknown;
        };
        if (body.action === 'seed') {
          const existing = await readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.items);
          if (existing.data !== null) {
            return Response.json({ ok: true, skipped: true });
          }
        }
        const existingMembers =
          body.action === 'replaceAll'
            ? (await readJsonBlobWithEtag<StoredMember[]>(BLOB_PATHS.members)).data ?? []
            : [];
        const hashById = new Map(
          existingMembers
            .filter((m) => m.passwordHash)
            .map((m) => [m.id, m.passwordHash!])
        );
        const mergedMembers = (ws.members ?? []).map((m) => ({
          ...m,
          isFounder: isFounderMember(m),
          ...(hashById.get(m.id) ? { passwordHash: hashById.get(m.id) } : {}),
        }));

        const sizes = await Promise.all([
          writeJsonBlob(BLOB_PATHS.items, ws.items ?? []),
          writeJsonBlob(BLOB_PATHS.subjects, ws.subjects ?? []),
          writeJsonBlob(BLOB_PATHS.members, mergedMembers),
          writeJsonBlob(BLOB_PATHS.blackboard, ws.blackboard ?? {}),
        ]);
        return Response.json({ ok: true, storage: buildStorageStats(sizes) });
      }

      case 'upsertItem': {
        const item = body.payload as { id: string };
        await mutateWithRetry<Array<{ id: string }>>(BLOB_PATHS.items, [], (items) =>
          items.some((i) => i.id === item.id)
            ? items.map((i) => (i.id === item.id ? item : i))
            : [item, ...items]
        );
        return Response.json({ ok: true });
      }

      case 'upsertItems': {
        const incoming = body.payload as Array<{ id: string }>;
        const incomingIds = new Set(incoming.map((i) => i.id));
        await mutateWithRetry<Array<{ id: string }>>(BLOB_PATHS.items, [], (items) => [
          ...incoming,
          ...items.filter((i) => !incomingIds.has(i.id)),
        ]);
        return Response.json({ ok: true });
      }

      case 'deleteItem': {
        const { id } = body.payload as { id: string };
        type ItemWithFiles = {
          id: string;
          attachments?: Array<{ pathname?: string }>;
        };
        let orphanedPaths: string[] = [];
        await mutateWithRetry<ItemWithFiles[]>(BLOB_PATHS.items, [], (items) => {
          const target = items.find((i) => i.id === id);
          const remaining = items.filter((i) => i.id !== id);
          const stillUsed = new Set<string>();
          for (const rem of remaining) {
            for (const att of rem.attachments ?? []) {
              if (att.pathname) stillUsed.add(att.pathname);
            }
          }
          orphanedPaths = (target?.attachments ?? [])
            .map((a) => a.pathname)
            .filter(
              (p): p is string =>
                Boolean(p && p.startsWith('brocode/files/') && !stillUsed.has(p))
            );
          return remaining;
        });
        if (orphanedPaths.length > 0) {
          await del(orphanedPaths).catch((err) =>
            console.error('Failed cleaning up deleted item blobs:', err)
          );
        }
        return Response.json({ ok: true });
      }

      case 'upsertSubject': {
        const sub = body.payload as { id: string };
        await mutateWithRetry<Array<{ id: string }>>(
          BLOB_PATHS.subjects,
          [],
          (subjects) =>
            subjects.some((s) => s.id === sub.id)
              ? subjects.map((s) => (s.id === sub.id ? sub : s))
              : [...subjects, sub]
        );
        return Response.json({ ok: true });
      }

      case 'deleteSubject': {
        const { id } = body.payload as { id: string };
        await mutateWithRetry<Array<{ id: string }>>(
          BLOB_PATHS.subjects,
          [],
          (subjects) => subjects.filter((s) => s.id !== id)
        );
        return Response.json({ ok: true });
      }

      case 'registerMember': {
        const { member, password } = body.payload as {
          member: StoredMember;
          password: string;
        };
        const trimmedName = member?.name?.trim() ?? '';
        if (trimmedName.length < 2) {
          return Response.json(
            { error: 'Name must be at least 2 characters.' },
            { status: 400 }
          );
        }
        if (!password || password.length < 4) {
          return Response.json(
            { error: 'Password must be at least 4 characters.' },
            { status: 400 }
          );
        }

        const norm = normalizeMemberName(trimmedName);
        let created!: StoredMember;
        const nextList = await mutateWithRetry<StoredMember[]>(
          BLOB_PATHS.members,
          [],
          (members) => {
            if (members.some((m) => normalizeMemberName(m.name) === norm)) {
              throw new HttpError(
                409,
                'This name already exists. Enter its password to log in.'
              );
            }
            if (norm === 'ismail') {
              throw new HttpError(
                409,
                'Ismail is the reserved founder account. Enter Ismail’s password to log in.'
              );
            }
            created = {
              id: member.id || `user-${randomBytes(6).toString('hex')}`,
              name: trimmedName,
              role: member.role?.trim() || 'Group Member',
              avatarType: member.avatarType || 'icon',
              avatarValue: member.avatarValue || 'rocket',
              color: member.color || '#FF4F00',
              joinedAt: member.joinedAt || new Date().toISOString(),
              isFounder: false,
              passwordHash: hashPassword(password),
            };
            return [...members, created];
          }
        );

        return Response.json({
          ok: true,
          member: sanitizeMember(created),
          members: nextList.map(sanitizeMember),
        });
      }

      case 'loginMember': {
        const { name, password } = body.payload as {
          name: string;
          password: string;
        };
        const norm = normalizeMemberName(name ?? '');
        if (!norm) {
          return Response.json({ error: 'Enter your user name.' }, { status: 400 });
        }
        if (!password || password.length < 4) {
          return Response.json(
            { error: 'Password must be at least 4 characters.' },
            { status: 400 }
          );
        }

        let loggedIn!: StoredMember;
        let passwordClaimed = false;
        const nextList = await mutateWithRetry<StoredMember[]>(
          BLOB_PATHS.members,
          [],
          (members) => {
            const idx = members.findIndex((m) => normalizeMemberName(m.name) === norm);
            if (idx === -1) {
              throw new HttpError(
                404,
                'User name not found. Switch to Create Account to register.'
              );
            }
            const existing = members[idx];
            if (existing.passwordHash) {
              if (!verifyPassword(password, existing.passwordHash)) {
                throw new HttpError(
                  401,
                  `Wrong password for "${existing.name}". Cannot log in with this name.`
                );
              }
              loggedIn = existing;
              return members;
            }
            // Legacy member without a password yet: lock it with this first-time password
            passwordClaimed = true;
            loggedIn = {
              ...existing,
              isFounder: isFounderMember(existing),
              passwordHash: hashPassword(password),
            };
            return members.map((m, i) => (i === idx ? loggedIn : m));
          }
        );

        return Response.json({
          ok: true,
          member: sanitizeMember(loggedIn),
          members: nextList.map(sanitizeMember),
          passwordClaimed,
          ...(isFounderMember(loggedIn)
            ? { founderToken: createFounderToken(loggedIn.id) }
            : {}),
        });
      }

      case 'updateMemberProfile':
      case 'upsertMember': {
        const payload = body.payload as StoredMember & {
          currentPassword?: string;
          newPassword?: string;
        };
        const trimmedName = payload?.name?.trim() ?? '';
        if (trimmedName.length < 2) {
          return Response.json(
            { error: 'Name must be at least 2 characters.' },
            { status: 400 }
          );
        }
        const norm = normalizeMemberName(trimmedName);

        let updatedMember!: StoredMember;
        const nextList = await mutateWithRetry<StoredMember[]>(
          BLOB_PATHS.members,
          [],
          (members) => {
            const existing = members.find((m) => m.id === payload.id);
            const conflict = members.find(
              (m) => m.id !== payload.id && normalizeMemberName(m.name) === norm
            );
            if (conflict) {
              throw new HttpError(
                409,
                `The name "${trimmedName}" is already taken by another crew member.`
              );
            }
            if (!existing && norm === 'ismail') {
              throw new HttpError(409, 'Ismail is the reserved founder account.');
            }
            if (existing && existing.id === 'seed-ismail' && norm !== 'ismail') {
              throw new HttpError(400, 'Founder account name "Ismail" cannot be changed.');
            }
            if (payload.newPassword) {
              if (payload.newPassword.length < 4) {
                throw new HttpError(400, 'New password must be at least 4 characters.');
              }
              if (
                existing?.passwordHash &&
                (!payload.currentPassword ||
                  !verifyPassword(payload.currentPassword, existing.passwordHash))
              ) {
                throw new HttpError(401, 'Current password is incorrect.');
              }
            }

            updatedMember = {
              id: payload.id,
              name: existing?.id === 'seed-ismail' ? 'Ismail' : trimmedName,
              role: payload.role?.trim() || existing?.role || 'Group Member',
              avatarType: payload.avatarType ?? existing?.avatarType ?? 'icon',
              avatarValue: payload.avatarValue ?? existing?.avatarValue ?? 'terminal',
              color: payload.color ?? existing?.color ?? '#FF4F00',
              joinedAt: existing?.joinedAt ?? payload.joinedAt ?? new Date().toISOString(),
              isFounder: existing ? isFounderMember(existing) : false,
              passwordHash: payload.newPassword
                ? hashPassword(payload.newPassword)
                : existing?.passwordHash,
            };

            return existing
              ? members.map((m) => (m.id === updatedMember.id ? updatedMember : m))
              : [...members, updatedMember];
          }
        );

        return Response.json({
          ok: true,
          member: sanitizeMember(updatedMember),
          members: nextList.map(sanitizeMember),
          ...(isFounderMember(updatedMember)
            ? { founderToken: createFounderToken(updatedMember.id) }
            : {}),
        });
      }

      case 'removeMember': {
        const { targetId, founderToken, founderPassword } = body.payload as {
          targetId?: string;
          founderToken?: string;
          founderPassword?: string;
        };
        if (!targetId?.trim()) {
          return Response.json({ error: 'Missing member ID to remove.' }, { status: 400 });
        }

        let founderId = 'seed-ismail';
        const nextList = await mutateWithRetry<StoredMember[]>(
          BLOB_PATHS.members,
          [],
          (members) => {
            const founder = members.find((m) => isFounderMember(m));
            if (founder) founderId = founder.id;

            const tokenOk = verifyFounderToken(founderToken);
            const passwordOk = Boolean(
              founderPassword &&
                founder?.passwordHash &&
                verifyPassword(founderPassword, founder.passwordHash)
            );
            if (!tokenOk && !passwordOk) {
              throw new HttpError(
                403,
                'Only Ismail (Founder) can remove members. Verify with Founder password.'
              );
            }

            const target = members.find((m) => m.id === targetId);
            if (!target) {
              throw new HttpError(404, 'Member not found.');
            }
            if (isFounderMember(target)) {
              throw new HttpError(400, 'Founder account cannot be removed.');
            }

            return members.filter((m) => m.id !== targetId);
          }
        );

        return Response.json({
          ok: true,
          removedId: targetId,
          members: nextList.map(sanitizeMember),
          founderToken: createFounderToken(founderId),
        });
      }

      case 'updateBlackboard': {
        const rawPayload = body.payload as
          | {
              board: StoredBlackboard;
              baseVersion?: number;
              deletedSnapshotId?: string;
            }
          | StoredBlackboard;

        const incoming =
          'board' in rawPayload ? rawPayload.board : rawPayload;
        const baseVersion =
          'board' in rawPayload ? rawPayload.baseVersion : undefined;
        const deletedSnapshotId =
          'board' in rawPayload ? rawPayload.deletedSnapshotId : undefined;

        let mergedConflict = false;
        const nextBoard = await mutateWithRetry<StoredBlackboard>(
          BLOB_PATHS.blackboard,
          { title: 'LIVE_BLACKBOARD // SHARED SCRATCHPAD', liveNotes: '', strokes: [], version: 0 },
          (current) => {
            const currentVersion = current.version ?? 0;
            const concurrentDifferentUser =
              baseVersion !== undefined &&
              currentVersion > baseVersion &&
              current.lastEditedBy?.userId !== incoming.lastEditedBy?.userId &&
              current.liveNotes !== incoming.liveNotes;

            let nextNotes = incoming.liveNotes ?? '';
            if (concurrentDifferentUser) {
              nextNotes = mergeBlackboardLines(current.liveNotes ?? '', nextNotes);
              mergedConflict = nextNotes !== (incoming.liveNotes ?? '');
            }

            return {
              ...current,
              ...incoming,
              liveNotes: nextNotes,
              snapshots: mergeSnapshots(
                current.snapshots ?? [],
                incoming.snapshots ?? [],
                deletedSnapshotId
              ),
              version: currentVersion + 1,
            };
          }
        );

        return Response.json({ ok: true, blackboard: nextBoard, mergedConflict });
      }

      default:
        return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof HttpError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error('POST /api/vault failed:', err);
    return Response.json({ error: 'Cloud storage write failed' }, { status: 500 });
  }
}
