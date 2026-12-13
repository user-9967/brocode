import { GoogleGenAI } from '@google/genai';
import type { Subject, VaultItem } from '../types';

export interface SearchMatch {
  item: VaultItem;
  score: number;
  reason: string;
}

/**
 * Local fuzzy + token scorer that works instantly even without an API key.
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
      return `ID: ${item.id}
Type: ${item.type} | Subject: ${sub?.code ?? ''} ${sub?.name ?? ''} | Unit: ${item.unit}
Title: ${item.title}
Tags: ${item.tags.join(', ')}
Summary: ${item.summary}
Notes: ${item.markdown.slice(0, 700)}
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
  if (!apiKey.trim()) {
    return localSmartSearch(query, items, subjects);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const context = buildVaultContext(items, subjects);
    const prompt = `You are a college study vault search engine.
Given the user's search query and the group's vault items below, return a JSON array of up to 6 matching items ranked by relevance.
Each element MUST have: {"id": "<item id>", "reason": "<short 4-8 word explanation of why it matches>"}.
Return ONLY valid JSON array, no markdown fences.

Query: "${query}"

Vault Items:
${context}`;

    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const text = (res.text ?? '').trim().replace(/^```json\s*|\s*```$/g, '');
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
  if (!apiKey.trim()) {
    return 'Add your **Gemini API Key** in **Settings** to unlock full AI explanations, unit summaries, and viva prep grounded in your group’s notes.';
  }

  const ai = new GoogleGenAI({ apiKey });
  const context = focusedItem
    ? buildVaultContext([focusedItem], subjects)
    : buildVaultContext(items, subjects);

  const prompt = `You are BroCode AI, a helpful college study assistant for a group of engineering/CS students.
Answer the student's question clearly, concisely, and accurately using the group's vault material below when relevant.
If explaining code or lab experiments, be practical and exam/viva-focused. Use markdown formatting.

Student Question: ${question}

Group Vault Context:
${context}`;

  const res = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
  });

  return res.text ?? 'No response generated.';
}

export async function aiAutoTagAndSummarize(
  apiKey: string,
  title: string,
  content: string
): Promise<{ summary: string; tags: string[] } | null> {
  if (!apiKey.trim()) return null;
  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Summarize this college note/lab in 1 concise sentence (max 22 words) and suggest 3-4 short tags.
Return ONLY valid JSON: {"summary": "...", "tags": ["Tag1", "Tag2", "Tag3"]}.
Title: ${title}
Content: ${content.slice(0, 2500)}`,
    });
    const text = (res.text ?? '').trim().replace(/^```json\s*|\s*```$/g, '');
    return JSON.parse(text) as { summary: string; tags: string[] };
  } catch {
    return null;
  }
}
