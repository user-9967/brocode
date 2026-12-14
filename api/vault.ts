import { get, put } from '@vercel/blob';

const PASSKEY = process.env.BROCODE_PASSKEY || 'CB108';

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

async function readJsonBlob<T>(pathname: string): Promise<T | null> {
  try {
    const res = await get(pathname, { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return JSON.parse(text) as T;
  } catch (err) {
    console.error(`Failed reading blob ${pathname}:`, err);
    return null;
  }
}

async function writeJsonBlob(pathname: string, data: unknown): Promise<void> {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
  });
}

export async function GET(req: Request): Promise<Response> {
  if (!isAuthorized(req)) return unauthorized();

  try {
    const [items, subjects, members, blackboard] = await Promise.all([
      readJsonBlob<unknown[]>(BLOB_PATHS.items),
      readJsonBlob<unknown[]>(BLOB_PATHS.subjects),
      readJsonBlob<unknown[]>(BLOB_PATHS.members),
      readJsonBlob<Record<string, unknown>>(BLOB_PATHS.blackboard),
    ]);

    return Response.json(
      {
        seeded: items !== null && subjects !== null && members !== null,
        items,
        subjects,
        members,
        blackboard,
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
    const body = (await req.json()) as VaultMutation;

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
          const existing = await readJsonBlob<unknown[]>(BLOB_PATHS.items);
          if (existing !== null) {
            return Response.json({ ok: true, skipped: true });
          }
        }
        await Promise.all([
          writeJsonBlob(BLOB_PATHS.items, ws.items ?? []),
          writeJsonBlob(BLOB_PATHS.subjects, ws.subjects ?? []),
          writeJsonBlob(BLOB_PATHS.members, ws.members ?? []),
          writeJsonBlob(BLOB_PATHS.blackboard, ws.blackboard ?? {}),
        ]);
        return Response.json({ ok: true });
      }

      case 'upsertItem': {
        const item = body.payload as { id: string };
        const items = (await readJsonBlob<Array<{ id: string }>>(BLOB_PATHS.items)) ?? [];
        const exists = items.some((i) => i.id === item.id);
        const next = exists
          ? items.map((i) => (i.id === item.id ? item : i))
          : [item, ...items];
        await writeJsonBlob(BLOB_PATHS.items, next);
        return Response.json({ ok: true });
      }

      case 'upsertItems': {
        const incoming = body.payload as Array<{ id: string }>;
        const items = (await readJsonBlob<Array<{ id: string }>>(BLOB_PATHS.items)) ?? [];
        const incomingIds = new Set(incoming.map((i) => i.id));
        const next = [...incoming, ...items.filter((i) => !incomingIds.has(i.id))];
        await writeJsonBlob(BLOB_PATHS.items, next);
        return Response.json({ ok: true });
      }

      case 'deleteItem': {
        const { id } = body.payload as { id: string };
        const items = (await readJsonBlob<Array<{ id: string }>>(BLOB_PATHS.items)) ?? [];
        const next = items.filter((i) => i.id !== id);
        await writeJsonBlob(BLOB_PATHS.items, next);
        return Response.json({ ok: true });
      }

      case 'upsertSubject': {
        const sub = body.payload as { id: string };
        const subjects =
          (await readJsonBlob<Array<{ id: string }>>(BLOB_PATHS.subjects)) ?? [];
        const exists = subjects.some((s) => s.id === sub.id);
        const next = exists
          ? subjects.map((s) => (s.id === sub.id ? sub : s))
          : [...subjects, sub];
        await writeJsonBlob(BLOB_PATHS.subjects, next);
        return Response.json({ ok: true });
      }

      case 'upsertMember': {
        const member = body.payload as { id: string };
        const members =
          (await readJsonBlob<Array<{ id: string }>>(BLOB_PATHS.members)) ?? [];
        const exists = members.some((m) => m.id === member.id);
        const next = exists
          ? members.map((m) => (m.id === member.id ? member : m))
          : [...members, member];
        await writeJsonBlob(BLOB_PATHS.members, next);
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
