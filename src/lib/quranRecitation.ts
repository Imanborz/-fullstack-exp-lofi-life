// src/lib/quranRecitation.ts
// Data layer for word-by-word synced Qur'an recitation (Quran.com API v4).
//
// Two reciters are supported, both with full-surah audio and word-level
// timing segments:
//   7 = Mishary Rashid Alafasy (default)
//   2 = Abdul Basit Abdul Samad (Murattal)

import { RELATED_GLOSS_LANGUAGES } from "./quranAlignment";

export interface Reciter {
  id: number;
  name: string;
  shortName: string;
}

export const RECITERS: Reciter[] = [
  { id: 7, name: "Mishary Rashid Alafasy", shortName: "Alafasy" },
  { id: 2, name: "Abdul Basit Abdul Samad", shortName: "Abdul Basit" },
];

export const DEFAULT_RECITER_ID = 7;
const RECITER_STORAGE_KEY = "quran-reciter";

export function loadSavedReciterId(): number {
  try {
    const saved = Number(localStorage.getItem(RECITER_STORAGE_KEY));
    return RECITERS.some((r) => r.id === saved) ? saved : DEFAULT_RECITER_ID;
  } catch {
    return DEFAULT_RECITER_ID;
  }
}

export function saveReciterId(id: number): void {
  try {
    localStorage.setItem(RECITER_STORAGE_KEY, String(id));
  } catch {
    // storage unavailable — choice just won't persist
  }
}

export const SURAH_ENGLISH_NAMES: string[] = [
  "Al-Fatihah", "Al-Baqarah", "Ali 'Imran", "An-Nisa", "Al-Ma'idah",
  "Al-An'am", "Al-A'raf", "Al-Anfal", "At-Tawbah", "Yunus", "Hud",
  "Yusuf", "Ar-Ra'd", "Ibrahim", "Al-Hijr", "An-Nahl", "Al-Isra",
  "Al-Kahf", "Maryam", "Taha", "Al-Anbiya", "Al-Hajj", "Al-Mu'minun",
  "An-Nur", "Al-Furqan", "Ash-Shu'ara", "An-Naml", "Al-Qasas",
  "Al-Ankabut", "Ar-Rum", "Luqman", "As-Sajdah", "Al-Ahzab", "Saba",
  "Fatir", "Ya-Sin", "As-Saffat", "Sad", "Az-Zumar", "Ghafir",
  "Fussilat", "Ash-Shura", "Az-Zukhruf", "Ad-Dukhan", "Al-Jathiyah",
  "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf",
  "Adh-Dhariyat", "At-Tur", "An-Najm", "Al-Qamar", "Ar-Rahman",
  "Al-Waqi'ah", "Al-Hadid", "Al-Mujadila", "Al-Hashr", "Al-Mumtahanah",
  "As-Saff", "Al-Jumu'ah", "Al-Munafiqun", "At-Taghabun", "At-Talaq",
  "At-Tahrim", "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij",
  "Nuh", "Al-Jinn", "Al-Muzzammil", "Al-Muddaththir", "Al-Qiyamah",
  "Al-Insan", "Al-Mursalat", "An-Naba", "An-Nazi'at", "Abasa",
  "At-Takwir", "Al-Infitar", "Al-Mutaffifin", "Al-Inshiqaq",
  "Al-Buruj", "At-Tariq", "Al-A'la", "Al-Ghashiyah", "Al-Fajr",
  "Al-Balad", "Ash-Shams", "Al-Layl", "Ad-Duha", "Ash-Sharh",
  "At-Tin", "Al-Alaq", "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah",
  "Al-Adiyat", "Al-Qari'ah", "At-Takathur", "Al-Asr", "Al-Humazah",
  "Al-Fil", "Quraysh", "Al-Ma'un", "Al-Kawthar", "Al-Kafirun",
  "An-Nasr", "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

export interface WordSegment {
  /** 1-based word position within the verse */
  position: number;
  startMs: number;
  endMs: number;
}

export interface VerseTiming {
  verseKey: string;
  /** 1-based verse number */
  verseNumber: number;
  fromMs: number;
  toMs: number;
  segments: WordSegment[];
}

export interface ChapterRecitation {
  audioUrl: string;
  timings: VerseTiming[];
}

export interface QuranWord {
  position: number;
  arabic: string;
  transliteration: string;
  /** Word-by-word gloss (chosen language where Quran.com has one,
   *  otherwise English — see WORD_GLOSS_LANGUAGES) */
  translation: string;
  /** language_name Quran.com returned for the gloss, e.g. "turkish" */
  glossLanguage: string;
}

/**
 * Languages Quran.com actually has word-by-word glosses for, verified
 * against the API (2026-12-29, verse 2:2 + spot checks): every other
 * language code silently falls back to the English gloss. Tamil is
 * partial (~75–90% of words; the rest fall back to English per word).
 * Maps site language code -> gloss language_name.
 */
export const WORD_GLOSS_LANGUAGES: Record<string, string> = {
  en: "english",
  tr: "turkish",
  bn: "bengali",
  hi: "hindi",
  id: "indonesian",
  fa: "persian",
  ur: "urdu",
  ta: "tamil",
  // Thai: bundled exact gloss (thai-quran master data, CC BY-SA 4.0),
  // overlaid in fetchVerseWords — Quran.com has no Thai gloss.
  th: "thai",
  // Ingush (Quran Academy) is partial like Tamil: ~85% of words have an
  // Ingush gloss, the rest silently fall back to English per word
  // (language_name "english", e.g. 1:1 "(of) Allah"). Those English
  // fallbacks are blanked in fetchVerseWords — Ingush shows only
  // Ingush gloss + Arabic + transliteration, never English fragments.
  inh: "ingush",
};

export interface VerseWords {
  verseNumber: number;
  words: QuranWord[];
}

const API_BASE = "https://api.quran.com/api/v4";

const recitationCache = new Map<string, Promise<ChapterRecitation>>();
const wordsCache = new Map<string, Promise<VerseWords[]>>();

/**
 * Full-surah audio URL + verse/word timestamps for a reciter.
 * GET /chapter_recitations/{reciterId}/{chapter}?segments=true
 */
export function fetchChapterRecitation(
  reciterId: number,
  chapter: number
): Promise<ChapterRecitation> {
  const key = `${reciterId}:${chapter}`;
  const cached = recitationCache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<ChapterRecitation> => {
    const res = await fetch(
      `${API_BASE}/chapter_recitations/${reciterId}/${chapter}?segments=true`
    );
    if (!res.ok) throw new Error(`Recitation request failed (${res.status})`);
    const data = await res.json();
    const file = data?.audio_file;
    if (!file?.audio_url || !Array.isArray(file.timestamps)) {
      throw new Error("Recitation data unavailable for this surah");
    }
    const timings: VerseTiming[] = file.timestamps.map((t: any) => {
      const fromMs = Number(t.timestamp_from) || 0;
      const toMs = Number(t.timestamp_to) || 0;
      // Segment shapes vary by reciter: Mishary uses ints, Abdul Basit
      // floats; both have a few [position, start] pairs with no end and
      // stray [position] repeats, and repeated words can arrive out of
      // start order. Normalise all of it so word highlighting works the
      // same for every reciter (verified 2026-12-30: both reciters have
      // segments for all 6,236 verses / 114 surahs).
      const segments: WordSegment[] = (Array.isArray(t.segments)
        ? t.segments
        : []
      )
        .filter(
          (s: any) =>
            Array.isArray(s) &&
            s.length >= 2 &&
            Number.isFinite(Number(s[0])) &&
            Number.isFinite(Number(s[1]))
        )
        .map((s: any[]) => ({
          position: Number(s[0]),
          startMs: Number(s[1]),
          endMs:
            s.length >= 3 && Number.isFinite(Number(s[2]))
              ? Number(s[2])
              : toMs,
        }))
        .filter((s: WordSegment) => s.position >= 1 && s.endMs > s.startMs)
        .sort((a: WordSegment, b: WordSegment) => a.startMs - b.startMs);
      return {
        verseKey: String(t.verse_key),
        verseNumber: Number(String(t.verse_key).split(":")[1]) || 0,
        fromMs,
        toMs,
        segments,
      };
    });
    timings.sort((a, b) => a.verseNumber - b.verseNumber);
    return { audioUrl: String(file.audio_url), timings };
  })();

  recitationCache.set(key, promise);
  // Don't cache failures forever — allow a retry on next attempt.
  promise.catch(() => recitationCache.delete(key));
  return promise;
}

/**
 * Word-by-word Arabic / transliteration / gloss for a surah.
 * GET /verses/by_chapter/{chapter}?words=true (paginated, max 50/page)
 * The gloss is in `language` where Quran.com has one
 * (WORD_GLOSS_LANGUAGES); other languages get the English gloss, which
 * the reader uses to weight its approximate highlight mapping.
 */
export function fetchVerseWords(
  chapter: number,
  language: string = "en"
): Promise<VerseWords[]> {
  // Exact gloss where Quran.com has one; otherwise a closely related
  // language's gloss (Malay~Indonesian, Turkic~Turkish, Iranic~Persian,
  // Nepali~Hindi) for highlight weighting/anchors only — never shown
  // as the chosen language; otherwise English.
  const glossLang =
    language === "th"
      ? "en" // Arabic/transliteration from Quran.com, Thai gloss overlaid below
      : WORD_GLOSS_LANGUAGES[language]
        ? language
        : RELATED_GLOSS_LANGUAGES[language] ?? "en";
  const key = `${chapter}:${language === "th" ? "th" : glossLang}`;
  const cached = wordsCache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<VerseWords[]> => {
    const verses: VerseWords[] = [];
    let page: number | null = 1;
    while (page !== null) {
      const res: Response = await fetch(
        `${API_BASE}/verses/by_chapter/${chapter}?language=${glossLang}&words=true` +
          `&word_fields=text_uthmani&per_page=50&page=${page}`
      );
      if (!res.ok) throw new Error(`Words request failed (${res.status})`);
      const data: any = await res.json();
      for (const verse of data?.verses ?? []) {
        const seenPositions = new Set<number>();
        const words: QuranWord[] = (verse.words ?? [])
          .filter((w: any) => w.char_type_name === "word")
          // One entry per position, so the recitation highlight can
          // never light up the same word twice in a line.
          .filter((w: any) => {
            const pos = Number(w.position);
            if (seenPositions.has(pos)) return false;
            seenPositions.add(pos);
            return true;
          })
          .map((w: any) => ({
            position: Number(w.position),
            arabic: String(w.text_uthmani ?? w.text ?? ""),
            transliteration: String(w.transliteration?.text ?? ""),
            translation: String(w.translation?.text ?? "")
              .replace(/\s+/g, " ")
              .trim(),
            glossLanguage: String(w.translation?.language_name ?? ""),
          }));
        verses.push({ verseNumber: Number(verse.verse_number), words });
      }
      page = data?.pagination?.next_page ?? null;
    }
    if (language === "inh") {
      // Blank the per-word English fallbacks (see WORD_GLOSS_LANGUAGES):
      // only genuine Ingush gloss text may be shown for Ingush.
      for (const verse of verses) {
        for (const word of verse.words) {
          if (word.glossLanguage !== "ingush") word.translation = "";
        }
      }
    }
    if (language === "th") {
      try {
        const res = await fetch(`/data/wbw/th/${chapter}.json`);
        if (res.ok) {
          const th: Record<string, string[]> = await res.json();
          for (const verse of verses) {
            const gloss = th[String(verse.verseNumber)] ?? [];
            for (const word of verse.words) {
              const text = gloss[word.position - 1];
              if (text) {
                word.translation = text;
                word.glossLanguage = "thai";
              }
            }
          }
        }
      } catch {
        /* keep English gloss fallback */
      }
    }
    verses.sort((a, b) => a.verseNumber - b.verseNumber);
    if (!verses.length) throw new Error("No word data for this surah");
    return verses;
  })();

  wordsCache.set(key, promise);
  promise.catch(() => wordsCache.delete(key));
  return promise;
}

/**
 * Given playback position, find the current verse index (0-based into
 * timings) and current word position (1-based, or null between words).
 */
export function locateInTimings(
  timings: VerseTiming[],
  timeMs: number
): { verseIndex: number; wordPosition: number | null } {
  if (!timings.length) return { verseIndex: 0, wordPosition: null };

  // Binary search for the last verse whose start is <= timeMs.
  let lo = 0;
  let hi = timings.length - 1;
  let verseIndex = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timings[mid].fromMs <= timeMs) {
      verseIndex = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  const segments = timings[verseIndex].segments;
  // Latest-starting segment containing the time wins (repeated words
  // overlap the original segment; never break early on order).
  let wordPosition: number | null = null;
  let bestStart = -Infinity;
  for (const seg of segments) {
    if (
      timeMs >= seg.startMs &&
      timeMs < seg.endMs &&
      seg.startMs >= bestStart
    ) {
      bestStart = seg.startMs;
      wordPosition = seg.position;
    }
  }
  // In a short gap between words, keep the previous word highlighted.
  if (wordPosition === null && segments.length) {
    let prevStart = -Infinity;
    for (const seg of segments) {
      if (seg.startMs <= timeMs && seg.startMs >= prevStart) {
        prevStart = seg.startMs;
        wordPosition = seg.position;
      }
    }
  }
  return { verseIndex, wordPosition };
}
