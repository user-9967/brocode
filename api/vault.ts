import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

const PASSKEY = process.env.BROCODE_PASSKEY || 'CB108';
const HOBBY_BLOB_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB official Hobby limit
const MAX_REQUEST_BYTES = 3_800_000; // Guard under Vercel's 4.5 MB Function payload limit

const BLOB_PATHS = {
  items: 'brocode/items.json',
  subjects: 'brocode/subjects.json',
  members: 'brocode/members.json',
  blackboard: 'brocode/blackboard.json',
} as const;

function unauthorized() {
  return Response.json({ error: 'Unauthorized' }, { status: 401 });
}

function isAuthorized(req: Request): boolean {
  const key = req.headers.get('x-brocode-key') ?? '';
  return key.trim() === PASSKEY;
}

async function readJsonBlobWithEtag<T>(
  pathname: string
): Promise<{ data: T | null; etag?: string; size: number }> {
  try {
    const res = await get(pathname, { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) {
      return { data: null, size: 0 };
    }
    const text = await new Response(res.stream).text();
    return {
      data: JSON.parse(text) as T,
      etag: res.blob.etag,
      size: res.blob.size ?? Buffer.byteLength(text, 'utf8'),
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
  transform: (current: T) => T
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, etag } = await readJsonBlobWithEtag<T>(pathname);
    const next = transform(data ?? fallback);
    try {
      await writeJsonBlob(pathname, next, etag);
      return;
    } catch (err) {
      if (err instanceof BlobPreconditionFailedError && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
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
    const [itemsRes, subjectsRes, membersRes, boardRes] = await Promise.all([
      readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.items),
      readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.subjects),
      readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.members),
      readJsonBlobWithEtag<Record<string, unknown>>(BLOB_PATHS.blackboard),
    ]);

    return Response.json(
      {
        seeded:
          itemsRes.data !== null &&
          subjectsRes.data !== null &&
          membersRes.data !== null,
        items: itemsRes.data,
        subjects: subjectsRes.data,
        members: membersRes.data,
        blackboard: boardRes.data,
        storage: buildStorageStats([
          itemsRes.size,
          subjectsRes.size,
          membersRes.size,
          boardRes.size,
        ]),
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
    | 'upsertMember'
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
          members: unknown[];
          blackboard: unknown;
        };
        if (body.action === 'seed') {
          const existing = await readJsonBlobWithEtag<unknown[]>(BLOB_PATHS.items);
          if (existing.data !== null) {
            return Response.json({ ok: true, skipped: true });
          }
        }
        const sizes = await Promise.all([
          writeJsonBlob(BLOB_PATHS.items, ws.items ?? []),
          writeJsonBlob(BLOB_PATHS.subjects, ws.subjects ?? []),
          writeJsonBlob(BLOB_PATHS.members, ws.members ?? []),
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
        await mutateWithRetry<Array<{ id: string }>>(BLOB_PATHS.items, [], (items) =>
          items.filter((i) => i.id !== id)
        );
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

      case 'upsertMember': {
        const member = body.payload as { id: string };
        await mutateWithRetry<Array<{ id: string }>>(
          BLOB_PATHS.members,
          [],
          (members) =>
            members.some((m) => m.id === member.id)
              ? members.map((m) => (m.id === member.id ? member : m))
              : [...members, member]
        );
        return Response.json({ ok: true });
      }

      case 'updateBlackboard': {
        await writeJsonBlob(BLOB_PATHS.blackboard, body.payload);
        return Response.json({ ok: true });
      }

      default:
        return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (err) {
    console.error('POST /api/vault failed:', err);
    return Response.json({ error: 'Cloud storage write failed' }, { status: 500 });
  }
}
