import { GoogleGenAI } from '@google/genai';
import type { Subject, VaultItem } from '../types';

const MODEL = 'gemini-3.5-flash-lite';

export interface SearchMatch {
  item: VaultItem;
  score: number;
  reason: string;
}

function getActivePasskey(): string {
  try {
    return sessionStorage.getItem('brocode_passkey_v1') || 'CB108';
  } catch {
    return 'CB108';
  }
}

async function generateViaBackendOrClient(
  apiKey: string,
  mode: 'ask' | 'search' | 'autotag',
  prompt: string
): Promise<string> {
  // Prefer secure server-side /api/ai route (uses encrypted Vercel GEMINI_API_KEY or optional override)
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-brocode-key': getActivePasskey(),
        ...(apiKey.trim() ? { 'x-gemini-key': apiKey.trim() } : {}),
      },
      body: JSON.stringify({ mode, prompt }),
    });
    if (res.ok) {
      const data = (await res.json()) as { text?: string };
      return data.text ?? '';
    }
    if (res.status !== 404 && !apiKey.trim()) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `AI request failed (${res.status})`);
    }
  } catch (err) {
    if (!apiKey.trim()) throw err;
  }

  // Fallback for static/local dev when /api/ai is not running
  if (!apiKey.trim()) {
    throw new Error('Add your Gemini API Key in Settings to use AI features.');
  }
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const res = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
  });
  return res.text ?? '';
}

/**
 * Local fuzzy + token scorer that works instantly offline.
 */
export function localSmartSearch(
  query: string,
  items: VaultItem[],
  subjects: Subject[]
): SearchMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return items.slice(0, 8).map((item) => ({
      item,
      score: item.isPinned ? 2 : 1,
      reason: item.isPinned ? 'Pinned topic' : 'Recent entry',
    }));
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const scored: SearchMatch[] = [];
  for (const item of items) {
    const sub = subjectMap.get(item.subjectId);
    const haystack = [
      item.title,
      item.summary,
      item.unit,
      item.markdown,
      item.tags.join(' '),
      sub?.name ?? '',
      sub?.code ?? '',
      item.labFields?.aim ?? '',
      item.labFields?.algorithm ?? '',
      (item.attachments ?? []).map((a) => a.name).join(' '),
      item.codeBlocks.map((c) => `${c.filename} ${c.language} ${c.code}`).join(' '),
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    const matchedTokens: string[] = [];

    if (item.title.toLowerCase().includes(q)) score += 12;
    if (item.tags.some((t) => t.toLowerCase().includes(q))) score += 8;

    for (const token of tokens) {
      if (haystack.includes(token)) {
        score += 3;
        matchedTokens.push(token);
      }
    }

    if (score > 0) {
      scored.push({
        item,
        score,
        reason:
          matchedTokens.length > 0
            ? `Matched: ${matchedTokens.slice(0, 3).join(', ')}`
            : 'Topic match',
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score);
}

function buildVaultContext(items: VaultItem[], subjects: Subject[]): string {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  return items
    .slice(0, 35)
    .map((item) => {
      const sub = subjectMap.get(item.subjectId);
      const codePreview = item.codeBlocks
        .map((c) => `[${c.filename} (${c.language})]\n${c.code.slice(0, 500)}`)
        .join('\n');
      const labPreview = item.labFields
        ? `Aim: ${item.labFields.aim}\nAlgorithm: ${item.labFields.algorithm}`
        : '';
      const filesPreview =
        item.attachments && item.attachments.length > 0
          ? `Files: ${item.attachments.map((a) => a.name).join(', ')}`
          : '';
      return `ID: ${item.id}
Type: ${item.type} | Subject: ${sub?.code ?? ''} ${sub?.name ?? ''} | Unit: ${item.unit}
Title: ${item.title}
Tags: ${item.tags.join(', ')}
Summary: ${item.summary}
Notes: ${item.markdown.slice(0, 700)}
${filesPreview}
${labPreview}
${codePreview}`;
    })
    .join('\n---\n');
}

export async function aiSemanticSearch(
  apiKey: string,
  query: string,
  items: VaultItem[],
  subjects: Subject[]
): Promise<SearchMatch[]> {
  try {
    const context = buildVaultContext(items, subjects);
    const prompt = `You are a college study vault search engine.
Given the user's search query and the group's vault items below, return a JSON array of up to 6 matching items ranked by relevance.
Each element MUST have: {"id": "<item id>", "reason": "<short 4-8 word explanation of why it matches>"}.
Return ONLY valid JSON array, no markdown fences.

Query: "${query}"

Vault Items:
${context}`;

    const raw = await generateViaBackendOrClient(apiKey, 'search', prompt);
    const text = raw.trim().replace(/^```json\s*|\s*```$/g, '');
    const parsed = JSON.parse(text) as Array<{ id: string; reason: string }>;
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const matches: SearchMatch[] = [];

    parsed.forEach((entry, idx) => {
      const found = itemMap.get(entry.id);
      if (found) {
        matches.push({
          item: found,
          score: 100 - idx,
          reason: entry.reason || 'AI semantic match',
        });
      }
    });

    return matches.length > 0 ? matches : localSmartSearch(query, items, subjects);
  } catch {
    return localSmartSearch(query, items, subjects);
  }
}

export async function askStudyAssistant(
  apiKey: string,
  question: string,
  items: VaultItem[],
  subjects: Subject[],
  focusedItem?: VaultItem | null
): Promise<string> {
  const context = focusedItem
    ? buildVaultContext([focusedItem], subjects)
    : buildVaultContext(items, subjects);

  const prompt = `You are BroCode AI (CHOTU), a helpful college study assistant for a group of engineering/CS students.
Answer the student's question clearly, concisely, and accurately using the group's vault material below when relevant.
If explaining code or lab experiments, be practical and exam/viva-focused. Use clean Markdown formatting.
IMPORTANT: Never use LaTeX math delimiters like $...$ or $$...$$. Write formulas, Big-O complexity, and symbols in plain Unicode or inline code (for example: \`O(n log n)\`, ≈ 1.386 log₂ n, ≤, →).

Student Question: ${question}

Group Vault Context:
${context}`;

  const text = await generateViaBackendOrClient(apiKey, 'ask', prompt);
  return text || 'No response generated.';
}

export async function aiAutoTagAndSummarize(
  apiKey: string,
  title: string,
  content: string
): Promise<{ summary: string; tags: string[] } | null> {
  try {
    const raw = await generateViaBackendOrClient(
      apiKey,
      'autotag',
      `Summarize this college note/lab in 1 concise sentence (max 22 words) and suggest 3-4 short tags.
Return ONLY valid JSON: {"summary": "...", "tags": ["Tag1", "Tag2", "Tag3"]}.
Title: ${title}
Content: ${content.slice(0, 2500)}`
    );
    const text = raw.trim().replace(/^```json\s*|\s*```$/g, '');
    return JSON.parse(text) as { summary: string; tags: string[] };
  } catch {
    return null;
  }
}
