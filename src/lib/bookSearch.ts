// Shared in-book word search helpers (Qur'an + hadith readers).
// Matching is script-aware: Arabic diacritics/tatweel are stripped and
// alef/ya/ta-marbuta variants folded, Latin transliteration diacritics
// are stripped (ḥ→h, ā→a), so "miswak", "siwak" and "سواك" all find
// each other via the small synonym table below.

const ARABIC_FOLD: Record<string, string> = {
  'آ': 'ا', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي',
};

/** Normalize one string for searching, keeping an index map back into
 *  the original so snippets can be cut from the untouched text. */
export function normalizeWithMap(text: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    // Arabic vowel marks, superscript alef, tatweel, Qur'anic marks
    if (/[ً-ٰٟۖ-ۭـ]/.test(ch)) continue;
    const folded = ARABIC_FOLD[ch] ?? ch;
    // NFD + strip combining marks folds ḥ→h, ā→a, é→e …
    const stripped = folded.normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (const c of stripped.toLowerCase()) {
      if (c === 'ʿ' || c === 'ʾ' || c === "'" || c === '’' || c === '`') continue;
      norm += /[-_/]/.test(c) ? ' ' : c;
      map.push(i);
    }
  }
  return { norm, map };
}

export const normalizeForSearch = (text: string) => normalizeWithMap(text).norm;

/** Query term → equivalent terms (normalized). Kept deliberately tiny:
 *  only well-known alternate spellings/transliterations. */
const SYNONYMS: Record<string, string[]> = {
  miswak: ['miswak', 'siwak', 'سواك', 'مسواك'],
  siwak: ['siwak', 'miswak', 'سواك', 'مسواك'],
  'سواك': ['سواك', 'مسواك', 'siwak', 'miswak'],
  'مسواك': ['مسواك', 'سواك', 'siwak', 'miswak'],
  salah: ['salah', 'salat', 'صلاه'],
  salat: ['salat', 'salah', 'صلاه'],
  zakah: ['zakah', 'zakat', 'زكاه'],
  zakat: ['zakat', 'zakah', 'زكاه'],
  sawm: ['sawm', 'siyam', 'صوم', 'صيام'],
  siyam: ['siyam', 'sawm', 'صيام', 'صوم'],
};

/** Split a query into term groups; every group must match (AND),
 *  any synonym inside a group may match (OR). */
export function queryGroups(query: string): string[][] {
  return normalizeForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => (SYNONYMS[term] ?? [term]).map(normalizeForSearch));
}

export const isArabicQuery = (query: string) => /[؀-ۿ]/.test(query);

/** Does the combined normalized fields contain every query group? */
export function matchesGroups(normFields: string[], groups: string[][]): boolean {
  return groups.every((group) =>
    group.some((term) => normFields.some((f) => f.includes(term))),
  );
}

/** Snippet of the original text around the first matched term. */
export function makeSnippet(text: string, groups: string[][], radius = 90): string {
  if (!text) return '';
  const { norm, map } = normalizeWithMap(text);
  let best = -1;
  let bestLen = 0;
  for (const group of groups) {
    for (const term of group) {
      const idx = norm.indexOf(term);
      if (idx >= 0 && (best < 0 || idx < best)) { best = idx; bestLen = term.length; }
    }
  }
  if (best < 0) return text.length > radius * 2 ? `${text.slice(0, radius * 2).trim()}…` : text;
  const startOrig = map[best] ?? 0;
  const endOrig = map[Math.min(best + bestLen - 1, map.length - 1)] ?? startOrig;
  const from = Math.max(0, startOrig - radius);
  const to = Math.min(text.length, endOrig + 1 + radius);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

export const SEARCH_RESULT_LIMIT = 100;
