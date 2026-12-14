import { GoogleGenAI } from '@google/genai';

const PASSKEY = process.env.BROCODE_PASSKEY || 'CB108';
const MODEL = 'gemini-3.5-flash-lite';

function isAuthorized(req: Request): boolean {
  const key = req.headers.get('x-brocode-key') ?? '';
  return key.trim() === PASSKEY;
}

export async function POST(req: Request): Promise<Response> {
  if (!isAuthorized(req)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const customKey = (req.headers.get('x-gemini-key') ?? '').trim();
  const apiKey = customKey || process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    return Response.json(
      { error: 'GEMINI_API_KEY is not configured' },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      mode: 'ask' | 'search' | 'autotag';
      prompt: string;
    };
    if (!body.prompt?.trim()) {
      return Response.json({ error: 'Missing prompt' }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: body.prompt,
    });

    return Response.json({ text: res.text ?? '' });
  } catch (err) {
    console.error('POST /api/ai failed:', err);
    const msg = err instanceof Error ? err.message : 'AI generation failed';
    return Response.json({ error: msg }, { status: 500 });
  }
}
