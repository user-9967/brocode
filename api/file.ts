import { randomBytes } from 'node:crypto';
import { get, put } from '@vercel/blob';

const PASSKEY = process.env.BROCODE_PASSKEY || 'CB108';
const MAX_FILE_BYTES = 4_000_000; // Stay safely under Vercel's 4.5 MB Function limit

function unauthorized() {
  return Response.json({ error: 'Unauthorized' }, { status: 401 });
}

function getKey(req: Request, url?: URL): string {
  return (
    req.headers.get('x-brocode-key') ??
    url?.searchParams.get('key') ??
    ''
  ).trim();
}

function inferMimeFromFilename(name: string): string | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    txt: 'text/plain; charset=utf-8',
    md: 'text/markdown; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    json: 'application/json; charset=utf-8',
    log: 'text/plain; charset=utf-8',
    c: 'text/plain; charset=utf-8',
    cpp: 'text/plain; charset=utf-8',
    h: 'text/plain; charset=utf-8',
    hpp: 'text/plain; charset=utf-8',
    py: 'text/plain; charset=utf-8',
    java: 'text/plain; charset=utf-8',
    sql: 'text/plain; charset=utf-8',
    sh: 'text/plain; charset=utf-8',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    mp4: 'video/mp4',
    webm: 'video/webm',
  };
  return map[ext] ?? null;
}

export async function POST(req: Request): Promise<Response> {
  if (getKey(req) !== PASSKEY) return unauthorized();

  try {
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_FILE_BYTES) {
      return Response.json(
        { error: 'File too large (max 4 MB per file on free cloud storage).' },
        { status: 413 }
      );
    }

    const encodedName = req.headers.get('x-file-name') ?? 'syllabus-file';
    let originalName = 'syllabus-file';
    try {
      originalName = decodeURIComponent(encodedName).trim() || 'syllabus-file';
    } catch {
      originalName = encodedName.trim() || 'syllabus-file';
    }
    const headerType =
      req.headers.get('content-type')?.split(';')[0]?.trim() || '';
    const mimeType =
      (!headerType || headerType === 'application/octet-stream'
        ? inferMimeFromFilename(originalName)
        : headerType) || 'application/octet-stream';

    const buf = await req.arrayBuffer();
    if (buf.byteLength === 0) {
      return Response.json({ error: 'File is empty.' }, { status: 400 });
    }
    if (buf.byteLength > MAX_FILE_BYTES) {
      return Response.json(
        { error: 'File too large (max 4 MB per file on free cloud storage).' },
        { status: 413 }
      );
    }

    const safeName =
      originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'file';
    const pathname = `brocode/files/${randomBytes(6).toString('hex')}-${safeName}`;

    const blob = await put(pathname, Buffer.from(buf), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: mimeType,
    });

    return Response.json({
      ok: true,
      attachment: {
        id: `att-${randomBytes(6).toString('hex')}`,
        name: originalName,
        size: buf.byteLength,
        mimeType,
        pathname: blob.pathname,
        uploadedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('POST /api/file failed:', err);
    return Response.json({ error: 'File upload failed.' }, { status: 500 });
  }
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (getKey(req, url) !== PASSKEY) return unauthorized();

  const pathname = url.searchParams.get('path') ?? '';
  if (!pathname.startsWith('brocode/files/') || pathname.includes('..')) {
    return Response.json({ error: 'Invalid file path.' }, { status: 400 });
  }

  try {
    const res = await get(pathname, { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) {
      return Response.json({ error: 'File not found.' }, { status: 404 });
    }

    const requestedName =
      url.searchParams.get('name')?.replace(/["\r\n]/g, '_') ||
      pathname.split('/').pop()?.replace(/^[0-9a-f]+-/, '') ||
      'file';
    const forceDownload = url.searchParams.get('download') === '1';
    const storedType = res.blob.contentType || 'application/octet-stream';
    const rawType =
      storedType === 'application/octet-stream'
        ? inferMimeFromFilename(requestedName) ?? storedType
        : storedType;
    const isScriptable =
      rawType.includes('html') || rawType.includes('svg') || rawType.includes('javascript');
    const disposition =
      forceDownload || isScriptable ? 'attachment' : 'inline';

    return new Response(res.stream, {
      status: 200,
      headers: {
        'Content-Type': isScriptable ? 'text/plain; charset=utf-8' : rawType,
        'Content-Disposition': `${disposition}; filename="${requestedName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (err) {
    console.error('GET /api/file failed:', err);
    return Response.json({ error: 'Could not load file.' }, { status: 500 });
  }
}
