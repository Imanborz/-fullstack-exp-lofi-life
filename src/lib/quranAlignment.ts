// src/lib/quranAlignment.ts
// Approximate word alignment between Arabic Qur'an words and an official
// verse translation, for languages Quran.com has NO word-by-word gloss
// for (45 of the site's 53 languages — only en/tr/bn/hi/id/fa/ur have a
// full gloss and ta a partial one; verified against the API 2026-12-29
// for every language code in languages.ts).
//
// There is no official word-alignment data for these translations, so
// this can never be exact: the translation is partitioned into one
// contiguous phrase per Arabic word and exactly that phrase highlights
// while the word is recited (one Arabic word is legitimately several
// words in translation — Bismillah = "in the name of Allah" — but never
// several scattered selections). The partition is estimated from:
//   - proper word segmentation for no-space scripts (Chinese, Japanese,
//     Thai, Khmer) via Intl.Segmenter — whitespace splitting made the
//     whole verse one token there, so the entire translation lit up;
//   - phrase weights from the English (or a closely related language's)
//     word gloss, with function words down-weighted because most
//     languages drop or attach them (articles, pronouns, auxiliaries);
//   - anchors: distinctive tokens shared between gloss/transliteration
//     and translation (Allah in its many spellings/scripts, proper
//     names, numbers), matched Unicode-wide, not just Latin;
//   - cognate anchors when the gloss comes from a related language
//     (Malay~Indonesian, Azerbaijani/Kazakh/Uzbek/Uyghur~Turkish,
//     Kurdish/Pashto/Tajik~Persian, Nepali~Hindi);
//   - translator additions in (parentheses)/[brackets] barely count
//     toward phrase length;
//   - verb-final (SOV) languages may have anchors out of Arabic order;
//     those are kept, so the highlight can jump back like the syntax
//     does, instead of discarding the anchor.
// The translation text itself is never altered.

export interface TranslationPart {
  text: string;
  isWord: boolean;
}

/** Languages whose syntax is broadly verb-final. */
const SOV_LANGUAGES = new Set([
  "ja", "ko", "az", "kk", "uz", "ug", "ku", "ps", "tg", "ne", "si",
  "am", "bm", "he", // Hebrew is SVO/VSO mixed; anchors kept either way
]);

/**
 * Site language -> related language Quran.com HAS a gloss for. The
 * related gloss is used only to weight/anchor the highlight partition;
 * it is never displayed as if it were the chosen language.
 */
export const RELATED_GLOSS_LANGUAGES: Record<string, string> = {
  ms: "id", // Malay ~ Indonesian
  az: "tr", kk: "tr", uz: "tr", ug: "tr", // Turkic ~ Turkish
  ku: "fa", ps: "fa", tg: "fa", // Iranic ~ Persian
  ne: "hi", // Nepali ~ Hindi
};

/** Split a translation into word / non-word parts, script-aware. */
export function segmentTranslation(
  text: string,
  language: string
): TranslationPart[] {
  const Segmenter = (Intl as any).Segmenter;
  if (typeof Segmenter === "function") {
    try {
      const seg = new Segmenter(language, { granularity: "word" });
      const parts: TranslationPart[] = [];
      for (const s of seg.segment(text)) {
        parts.push({ text: s.segment, isWord: !!s.isWordLike });
      }
      if (parts.some((p) => p.isWord)) return parts;
    } catch {
      // fall through to whitespace splitting
    }
  }
  return text
    .split(/(\s+)/)
    .filter((p) => p.length > 0)
    .map((p) => ({ text: p, isWord: p.trim().length > 0 }));
}

/** Lowercase, strip diacritics, keep letters/numbers of every script. */
export function normalizeToken(tok: string): string {
  return tok
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0652\u0670]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

const ALLAH_FORMS = new Set([
  "allah", "allaah", "allahut", "allahit", "allahu", "allaha", "allahi",
  "allahn", "allahın", "allahin", "alllah", "alllahut",
  "аллах", "аллаха", "аллаху", "الله", "اللہ", "אללה", "አላህ",
  "อัลลอฮ", "อัลลอฮฺ", "アッラー", "알라", "真主", "安拉", "អល់ឡោះ",
  "alla", "alloh", "aloh", "allahın", "ឡោះ", "អល់ឡោះ",
  // Translations that render Allah as "God" in the local word:
  "boha", "bohu", "bůh", "boga", "bogu", "bóg", "dumnezeu", "gud",
  "guds", "jumalan", "jumala", "dios", "deus", "dieu", "gott", "god",
  "mungu", "mwenyezi", "katonda", "rabbii", "eebe", "öebbi", "rebbi",
  "xwa", "xudê", "xwedê", "خوا", "خداوند", "하나님", "하나님의",
]);

function isAllahToken(norm: string): boolean {
  if (!norm) return false;
  if (ALLAH_FORMS.has(norm)) return true;
  // Inflected Latin forms: All-llahut (sq), Allahın (az/tr), Allah's …
  return /^a?l{2}ah/.test(norm) && norm.length <= 9;
}

const FUNCTION_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "at",
  "by", "for", "with", "from", "is", "are", "was", "were", "be", "been",
  "it", "its", "they", "them", "their", "he", "she", "we", "you", "i",
  "that", "this", "those", "these", "as", "not", "no", "will", "would",
  "shall", "do", "does", "did", "have", "has", "had", "who", "which",
  "what", "when", "then", "so", "if", "indeed", "verily",
]);

function glossWeight(gloss: string): number {
  const toks = gloss.split(/\s+/).filter(Boolean);
  if (!toks.length) return 1;
  let w = 0;
  for (const t of toks) {
    const norm = normalizeToken(t);
    if (/^\(.*\)$/.test(t) || /^\[.*\]$/.test(t)) w += 0.3;
    else if (FUNCTION_WORDS.has(norm)) w += 0.45;
    else w += 1;
  }
  return Math.max(w, 0.35);
}

export interface AlignmentInput {
  text: string;
  language: string;
  arabicWordCount: number;
  /** Gloss per Arabic word (English, or related-language gloss). */
  glossTexts?: string[];
  /** Transliteration per Arabic word, for proper-name anchors. */
  transliterations?: string[];
  /** True when glossTexts are a related language, enabling cognates. */
  relatedGloss?: boolean;
}

/**
 * One [start, end) word-token range per Arabic word (1-based position
 * p uses ranges[p-1]). Ranges partition the translation in order,
 * except SOV anchor jumps. Every range is non-empty when there are at
 * least as many tokens as Arabic words.
 */
export function alignTranslation(input: AlignmentInput): {
  parts: TranslationPart[];
  ranges: { start: number; end: number }[];
} {
  const parts = segmentTranslation(input.text, input.language);
  const tokens = parts.filter((p) => p.isWord);
  const tokenCount = tokens.length;
  const n = Math.max(input.arabicWordCount, input.glossTexts?.length ?? 0);
  if (!n || !tokenCount) return { parts, ranges: [] };

  // Token widths: translator additions barely stretch a phrase.
  let parenDepth = 0;
  const tokenWidth = tokens.map((t) => {
    const opens = (t.text.match(/[(\\[]/g) ?? []).length;
    const closes = (t.text.match(/[)\\]]/g) ?? []).length;
    const inside = parenDepth > 0 || opens > 0;
    parenDepth = Math.max(0, parenDepth + opens - closes);
    return inside ? 0.3 : /^\d+$/.test(t.text.trim()) ? 0.2 : 1;
  });
  // Cumulative weighted token position; token i spans [pos[i], pos[i+1]).
  const pos: number[] = [0];
  for (const w of tokenWidth) pos.push(pos[pos.length - 1] + w);
  const totalWidth = pos[tokenCount];

  const weights: number[] = [];
  for (let i = 0; i < n; i++) weights.push(glossWeight(input.glossTexts?.[i] ?? ""));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const cum: number[] = [0];
  for (const w of weights) cum.push(cum[cum.length - 1] + w / totalWeight);

  // ---- anchors -------------------------------------------------------
  const normTokens = tokens.map((t) => normalizeToken(t.text));
  const tokenCounts = new Map<string, number>();
  for (const t of normTokens) if (t) tokenCounts.set(t, (tokenCounts.get(t) ?? 0) + 1);

  // Which Arabic words could each anchor token belong to?
  const glossOf = (i: number) =>
    (input.glossTexts?.[i] ?? "").split(/\s+/).map(normalizeToken).filter(Boolean);
  const glossTokenWords = new Map<string, number[]>();
  for (let wi = 0; wi < n; wi++) {
    for (const t of new Set(glossOf(wi))) {
      const arr = glossTokenWords.get(t) ?? [];
      arr.push(wi);
      glossTokenWords.set(t, arr);
    }
  }
  const allahWords: number[] = [];
  for (let wi = 0; wi < n; wi++) {
    if (glossOf(wi).some(isAllahToken)) allahWords.push(wi);
  }

  interface Anchor { frac: number; tokenPos: number; strong?: boolean }
  const anchors: Anchor[] = [
    { frac: 0, tokenPos: 0 },
    { frac: 1, tokenPos: totalWidth },
  ];
  const anchorToken = new Map<number, number>();
  const addAnchor = (wi: number, tokenIndex: number, strong = false) => {
    const frac = (cum[wi] + cum[wi + 1]) / 2;
    const tokenPos = (pos[tokenIndex] + pos[tokenIndex + 1]) / 2;
    // Reject anchors implausibly far from where the word should fall —
    // usually a false cognate/name match in a long verse.
    if (Math.abs(tokenPos / totalWidth - frac) > 0.4) return;
    anchors.push({ frac, tokenPos, strong });
    if (!anchorToken.has(wi)) anchorToken.set(wi, tokenIndex);
  };

  normTokens.forEach((t, ti) => {
    if (!t) return;
    // Allah, in whatever spelling/script the translation uses. Pair
    // occurrences in order when the verse mentions Allah repeatedly.
    if (isAllahToken(t) && allahWords.length) {
      const occurrence = normTokens.slice(0, ti + 1).filter(isAllahToken).length - 1;
      const wi = allahWords[Math.min(occurrence, allahWords.length - 1)];
      addAnchor(wi, ti, true);
      return;
    }
    if (tokenCounts.get(t) !== 1) return;
    // Exact distinctive gloss token (names, numbers, cognates).
    const owners = glossTokenWords.get(t);
    if (owners?.length === 1 && (t.length >= 4 || /^\d+$/.test(t))) {
      addAnchor(owners[0], ti);
      return;
    }
    // Related-language cognate: shared stem of >=5 chars, unique owner.
    if (input.relatedGloss && t.length >= 5) {
      const stem = t.slice(0, 5);
      const stemOwners = new Set<number>();
      for (const [gt, ws] of glossTokenWords) {
        if (gt.length >= 5 && gt.slice(0, 5) === stem) ws.forEach((w) => stemOwners.add(w));
      }
      if (stemOwners.size === 1) {
        addAnchor([...stemOwners][0], ti);
        return;
      }
    }
    // Proper name via transliteration (Ibrahim, Musa, Maryam …):
    // strip the Arabic article and compare stems.
    if (t.length >= 4 && input.transliterations) {
      const owners: number[] = [];
      input.transliterations.forEach((tr, wi) => {
        const name = normalizeToken(tr).replace(/^(al|l)/, "");
        if (
          name.length >= 4 &&
          (name === t || name.startsWith(t) || t.startsWith(name))
        ) {
          owners.push(wi);
        }
      });
      if (owners.length === 1) addAnchor(owners[0], ti, true);
    }
  });

  anchors.sort((a, b) => a.frac - b.frac);
  const sov = SOV_LANGUAGES.has(input.language);
  const usable: Anchor[] = [];
  for (const a of anchors) {
    const last = usable[usable.length - 1];
    if (!last || a.frac > last.frac) {
      // Drop anchors that would drag the highlight backwards (usually
      // a false match), except strong Allah/name anchors in verb-final
      // languages, where the syntax genuinely jumps back.
      if (!last || a.tokenPos >= last.tokenPos || (sov && a.strong)) {
        usable.push(a);
      }
    }
  }

  const fracToPos = (frac: number): number => {
    for (let i = 1; i < usable.length; i++) {
      if (frac <= usable[i].frac) {
        const a = usable[i - 1];
        const b = usable[i];
        const span = b.frac - a.frac;
        return span > 0
          ? a.tokenPos + ((frac - a.frac) / span) * (b.tokenPos - a.tokenPos)
          : b.tokenPos;
      }
    }
    return totalWidth;
  };
  // Weighted position -> fractional token index, so boundaries round
  // to the nearest token edge and phrases partition without gaps.
  const posToToken = (p: number): number => {
    let lo = 0;
    let hi = tokenCount;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pos[mid + 1] <= p) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, tokenCount - 1);
    const width = pos[i + 1] - pos[i] || 1;
    return Math.round(i + Math.min(Math.max((p - pos[i]) / width, 0), 1));
  };

  const ranges: { start: number; end: number }[] = [];
  for (let wi = 0; wi < n; wi++) {
    let start = posToToken(fracToPos(cum[wi]));
    let end = posToToken(fracToPos(cum[wi + 1]));
    if (end < start) [start, end] = [end, start];
    end = Math.max(end, start + 1);
    start = Math.min(Math.max(start, 0), tokenCount - 1);
    end = Math.min(Math.max(end, start + 1), tokenCount);
    // A verb-final anchor can stretch a phrase across a whole clause;
    // cap it around its anchor token (or its centre) instead.
    const expected = Math.max(1, Math.round((weights[wi] / totalWeight) * tokenCount));
    if (end - start > Math.max(3, expected * 2)) {
      const centre = anchorToken.get(wi) ?? Math.floor((start + end - 1) / 2);
      start = Math.min(Math.max(centre - Math.floor(expected / 2), 0), tokenCount - 1);
      end = Math.min(start + expected, tokenCount);
    }
    ranges.push({ start, end });
  }
  // Snap: a phrase should not end with the next phrase's article
  // ("de Erbarmer de" -> "de Erbarmer" + "de Meest …").
  const ARTICLES = new Set([
    "de", "het", "een", "le", "la", "les", "il", "lo", "gli", "el",
    "los", "las", "un", "una", "uno", "o", "a", "os", "as", "um",
    "uma", "der", "die", "das", "den", "det", "en", "et", "the",
    "al", "ul", "cel", "cea", "yang", "ang", "sa", "ni", "ku", "lya",
  ]);
  if (!sov) {
    for (let wi = 0; wi < ranges.length - 1; wi++) {
      const r = ranges[wi];
      const next = ranges[wi + 1];
      if (
        r.end - r.start > 1 &&
        next.start === r.end &&
        ARTICLES.has(normTokens[r.end - 1])
      ) {
        r.end -= 1;
        next.start -= 1;
      }
    }
  }
  return { parts, ranges };
}
