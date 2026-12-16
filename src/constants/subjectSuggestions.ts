import type { Subject } from '../types';

export interface SubjectSuggestion {
  name: string;
  code: string;
  semester: string;
  credits: number;
  color?: string;
  source: 'vault' | 'recent' | 'recommended';
  existingSubjectId?: string;
}

const HISTORY_STORAGE_KEY = 'brocode_subject_history_v1';

const PRESET_SUBJECTS: Array<Omit<SubjectSuggestion, 'source'>> = [
  { name: 'Data Structures & Algorithms', code: 'CS301', semester: 'Semester 3', credits: 4 },
  { name: 'Operating Systems', code: 'CS302', semester: 'Semester 3', credits: 4 },
  { name: 'Database Management Systems', code: 'CS303', semester: 'Semester 3', credits: 3 },
  { name: 'Computer Networks', code: 'CS304', semester: 'Semester 4', credits: 4 },
  { name: 'Computer Organization & Architecture', code: 'CS305', semester: 'Semester 3', credits: 4 },
  { name: 'Design & Analysis of Algorithms', code: 'CS306', semester: 'Semester 4', credits: 4 },
  { name: 'Software Engineering', code: 'CS307', semester: 'Semester 4', credits: 3 },
  { name: 'Web Technologies & Full Stack', code: 'CS308', semester: 'Semester 4', credits: 3 },
  { name: 'Object Oriented Programming', code: 'CS202', semester: 'Semester 2', credits: 4 },
  { name: 'Discrete Mathematics', code: 'MA201', semester: 'Semester 3', credits: 4 },
  { name: 'Theory of Computation', code: 'CS401', semester: 'Semester 5', credits: 4 },
  { name: 'Compiler Design', code: 'CS402', semester: 'Semester 6', credits: 4 },
  { name: 'Artificial Intelligence', code: 'CS403', semester: 'Semester 5', credits: 4 },
  { name: 'Machine Learning', code: 'CS404', semester: 'Semester 6', credits: 4 },
  { name: 'Deep Learning', code: 'CS405', semester: 'Semester 7', credits: 3 },
  { name: 'Cloud Computing', code: 'CS406', semester: 'Semester 6', credits: 3 },
  { name: 'Cybersecurity & Cryptography', code: 'CS407', semester: 'Semester 6', credits: 3 },
  { name: 'Big Data Analytics', code: 'CS408', semester: 'Semester 7', credits: 3 },
  { name: 'Internet of Things (IoT)', code: 'CS409', semester: 'Semester 6', credits: 3 },
  { name: 'Distributed Systems', code: 'CS410', semester: 'Semester 7', credits: 4 },
  { name: 'Natural Language Processing', code: 'CS411', semester: 'Semester 7', credits: 3 },
  { name: 'Computer Graphics', code: 'CS412', semester: 'Semester 5', credits: 3 },
  { name: 'Digital Logic & Microprocessors', code: 'EC201', semester: 'Semester 3', credits: 4 },
  { name: 'Signals & Systems', code: 'EC301', semester: 'Semester 4', credits: 4 },
  { name: 'Engineering Mathematics I', code: 'MA101', semester: 'Semester 1', credits: 4 },
  { name: 'Engineering Mathematics II', code: 'MA102', semester: 'Semester 2', credits: 4 },
  { name: 'Probability & Statistics', code: 'MA202', semester: 'Semester 4', credits: 3 },
  { name: 'Linear Algebra', code: 'MA203', semester: 'Semester 3', credits: 3 },
  { name: 'Engineering Physics', code: 'PH101', semester: 'Semester 1', credits: 3 },
  { name: 'Engineering Chemistry', code: 'CH101', semester: 'Semester 1', credits: 3 },
  { name: 'Python Programming Lab', code: 'CS102', semester: 'Semester 1', credits: 2 },
  { name: 'C Programming Fundamentals', code: 'CS101', semester: 'Semester 1', credits: 4 },
];

export function suggestSubjectCode(name: string): string {
  const words = name
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['and', 'of', 'the', 'for', 'in', 'to'].includes(w.toLowerCase()));
  if (words.length === 0) return 'SUB101';
  if (words.length === 1) {
    return `${words[0].slice(0, 3).toUpperCase()}101`;
  }
  const initials = words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
  return `${initials}101`;
}

export function loadSubjectHistory(): Array<Omit<SubjectSuggestion, 'source'>> {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Omit<SubjectSuggestion, 'source'>>;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function rememberSubjectName(entry: {
  name: string;
  code: string;
  semester: string;
  credits: number;
  color?: string;
}): void {
  const cleanName = entry.name.trim();
  if (cleanName.length < 2) return;
  try {
    const existing = loadSubjectHistory();
    const norm = cleanName.toLowerCase();
    const next = [
      {
        name: cleanName,
        code: entry.code.trim().toUpperCase() || suggestSubjectCode(cleanName),
        semester: entry.semester.trim() || 'Semester 3',
        credits: entry.credits || 4,
        color: entry.color,
      },
      ...existing.filter((item) => item.name.trim().toLowerCase() !== norm),
    ].slice(0, 30);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
}

function scoreMatch(candidate: SubjectSuggestion, q: string): number {
  if (!q) {
    return candidate.source === 'vault' ? 100 : candidate.source === 'recent' ? 60 : 20;
  }
  const name = candidate.name.toLowerCase();
  const code = candidate.code.toLowerCase();
  if (name === q || code === q) return 200;
  let score = 0;
  if (name.startsWith(q)) score += 120;
  else if (name.split(/\s+/).some((word) => word.startsWith(q))) score += 90;
  else if (code.startsWith(q)) score += 85;
  else if (name.includes(q) || code.includes(q)) score += 50;
  else {
    // Subsequence match for abbreviations like "ds" -> "Data Structures", "cn" -> "Computer Networks"
    const initials = name
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('');
    if (initials.includes(q)) score += 65;
  }
  if (score === 0) return 0;
  if (candidate.source === 'vault') score += 30;
  else if (candidate.source === 'recent') score += 15;
  return score;
}

export function getRankedSubjectSuggestions(
  query: string,
  vaultSubjects: Subject[]
): SubjectSuggestion[] {
  const q = query.trim().toLowerCase();
  const seen = new Set<string>();
  const all: SubjectSuggestion[] = [];

  for (const s of vaultSubjects) {
    const key = s.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    all.push({
      name: s.name,
      code: s.code,
      semester: s.semester,
      credits: s.credits,
      color: s.color,
      source: 'vault',
      existingSubjectId: s.id,
    });
  }

  for (const h of loadSubjectHistory()) {
    const key = h.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    all.push({ ...h, source: 'recent' });
  }

  for (const p of PRESET_SUBJECTS) {
    const key = p.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    all.push({ ...p, source: 'recommended' });
  }

  return all
    .map((item) => ({ item, score: scoreMatch(item, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((entry) => entry.item);
}
