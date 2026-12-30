import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useTranslation } from '@/contexts/TranslationContext';
import {
  chapterFor, classifyGrade, hadithBook,
  loadHadithFavourites, loadHadithPosition, saveHadithFavourites,
  saveHadithPosition, type GradeKind, type HadithBookId,
} from '@/lib/hadithBooks';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Loader2, Search, Share2, Star, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BookNightModeToggle, BookUiSizeControl, BookWindow, defaultBookFontScale, loadBookFontScale } from './BookWindow';
import { LanguageSelector } from './LanguageSelector';
import { getLanguage, isRtlLanguage } from '@/lib/languages';
import { makeSnippet, matchesGroups, normalizeForSearch, queryGroups, SEARCH_RESULT_LIMIT } from '@/lib/bookSearch';

interface HadithReaderProps {
  isVisible: boolean;
  onClose: () => void;
  collection: HadithBookId;
}

interface Hadith {
  num: number;
  arabic: string;
  translation: string;
  narrator: string;
  grades: { name: string; grade: string }[];
  /** 'variant' = alternate-chain entry whose text sunnah.com merges
   *  into the previous hadith; same text shown with a note. */
  note?: 'variant' | 'englishMissing' | 'translationMissing';
}

const cache = new Map<string, Hadith | null>();
const chapterCache = new Map<string, Hadith[]>();

async function fetchJson(url: string) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json().catch(() => null);
  } catch { return null; }
}


const ahmedChapterCache = new Map<string, any[]>();
/** sunnah.com-derived AhmedBaset rows for one chapter (renumbered
 *  1..n inside the chapter file). Muslim's Introduction (chapter 0)
 *  is merged into its chapter-1 file. */
async function ahmedChapterRows(bookId: HadithBookId, chapterN: number): Promise<any[]> {
  const book = hadithBook(bookId);
  if (!book.ahmedPath) return [];
  const fileN = chapterN === 0 ? 1 : chapterN;
  const ck = `${bookId}_ahmed_${fileN}`;
  if (!ahmedChapterCache.has(ck)) {
    const data = await fetchJson(`https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@v1.2.0/db/by_chapter/${book.ahmedPath}/${fileN}.json`);
    ahmedChapterCache.set(ck, data?.hadiths ?? []);
  }
  return ahmedChapterCache.get(ck)!;
}
const ahmedText = (row: any) => ({
  arabic: row?.arabic || '',
  translation: [row?.english?.narrator, row?.english?.text].filter(Boolean).join(' '),
});

/** One hadith by number. Official translations only: if the site language
 *  has no official edition for this book, the official English edition is
 *  shown (caller displays the note). Arabic always included. */
async function fetchHadith(bookId: HadithBookId, num: number, language: string): Promise<{ hadith: Hadith | null; englishFallback: boolean }> {
  const book = hadithBook(bookId);
  const edition = book.editions[language];
  // Sahih al-Bukhari / Sahih Muslim: full official translations only
  // (bn/en/fr/id/ru/ta/tr/ur). No English fallback is ever displayed
  // for these two books: a language without an official edition
  // shows the Arabic only, and the reader offers the language
  // picker (same place as in the Qur'an) to choose an official one.
  const sahihPair = book.authenticity === 'sahihOnly';
  const englishFallback = !sahihPair && !edition && language !== 'en' && book.note !== 'arabicOnly';
  const key = `${bookId}_${num}_${edition ?? (sahihPair ? 'none' : 'eng')}`;
  if (cache.has(key)) return { hadith: cache.get(key)!, englishFallback };

  let hadith: Hadith | null = null;
  if (book.slug === 'forties') {
    // Collections of Forty = Nawawi 1-42, Qudsi 43-82, Dehlawi 83-122
    const part = num <= 42 ? ['nawawi', num] : num <= 82 ? ['qudsi', num - 42] : ['dehlawi', num - 82];
    const ed = language === 'fr' ? 'fra' : 'eng';
    const [tr, ar] = await Promise.all([
      fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${ed}-${part[0]}/${part[1]}.json`),
      fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-${part[0]}/${part[1]}.json`),
    ]);
    const h = tr?.hadiths?.[0]; const a = ar?.hadiths?.[0];
    if (h || a) hadith = { num, arabic: a?.text || '', translation: h?.text || '', narrator: '', grades: Array.isArray(h?.grades) ? h.grades : [] };
  } else if (book.slug) {
    const [tr, ar] = await Promise.all([
      edition || !sahihPair
        ? fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition ?? 'eng'}-${book.slug}/${num}.json`)
        : Promise.resolve(null),
      fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-${book.slug}/${num}.json`),
    ]);
    const h = tr?.hadiths?.[0];
    const a = ar?.hadiths?.[0];
    if (h || a) {
      hadith = {
        num,
        arabic: a?.text || '',
        translation: h?.text || '',
        narrator: '',
        grades: Array.isArray(h?.grades) ? h.grades : [],
      };
      // Gap fill: fawazahmed0 has empty text for some numbers (e.g.
      // Sahih Muslim 388, arabicnumber 154.02). Fill from the
      // sunnah.com-derived AhmedBaset chapter file, located via the
      // fawaz reference {book, hadith-in-book}; alternate-chain
      // variants (reference points elsewhere / fractional
      // arabicnumber) show the previous hadith's text with a note,
      // exactly how sunnah.com merges both chains under one number.
      const wantEnglish = language === 'en' || (!edition && !sahihPair);
      if ((!hadith.arabic || (wantEnglish && !hadith.translation)) && book.ahmedPath) {
        const chapter = chapterFor(book, num);
        const ref = h?.reference ?? a?.reference;
        const rows = await ahmedChapterRows(bookId, chapter.n);
        let row: any = null;
        if (ref && (ref.book === chapter.n || (chapter.n === 0 && ref.book === 0)) && ref.hadith >= 1) {
          row = rows[ref.hadith - 1] ?? null;
        }
        if (!row && rows.length && num >= chapter.first && num <= chapter.last
            && String(h?.arabicnumber ?? a?.arabicnumber ?? num) === String(num)) {
          row = rows[num - chapter.first] ?? null;
        }
        if (row) {
          const filled = ahmedText(row);
          if (!hadith.arabic) hadith.arabic = filled.arabic;
          if (wantEnglish && !hadith.translation) hadith.translation = filled.translation;
        }
        if (!hadith.arabic && !hadith.translation && num > 1) {
          const prev = await fetchHadith(bookId, num - 1, language);
          if (prev.hadith && (prev.hadith.arabic || prev.hadith.translation)) {
            hadith = { ...prev.hadith, num, grades: hadith.grades, note: 'variant' };
          }
        }
      }
      if (hadith.arabic && !hadith.translation && edition && book.note !== 'arabicOnly') {
        hadith.note = hadith.note ?? (language === 'en' ? 'englishMissing' : 'translationMissing');
      }
    }
  } else {
    // AhmedBaset/hadith-json by chapter (no grading data in this source).
    const chapter = chapterFor(book, num);
    const ck = `${bookId}_${chapter.n}`;
    if (!chapterCache.has(ck)) {
      // Darimi's last chapter (id 0) has no by_chapter file: use by_book.
      const data = !book.ahmedPath ? null : chapter.n === 0
        ? await fetchJson(`https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@v1.2.0/db/by_book/${book.ahmedPath}.json`)
        : await fetchJson(`https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@v1.2.0/db/by_chapter/${book.ahmedPath}/${chapter.n}.json`);
      const rows = (data?.hadiths ?? []).filter((h: any) => chapter.n !== 0 || h.chapterId === 0);
      // by_chapter files renumber idInBook from 1 within the chapter
      chapterCache.set(ck, rows.map((h: any, i: number) => ({
        num: chapter.first + i,
        arabic: h.arabic || '',
        translation: [h.english?.narrator, h.english?.text].filter(Boolean).join(' '),
        narrator: '',
        grades: [],
        note: (h.arabic && !(h.english?.text || '').trim()) ? 'englishMissing' as const : undefined,
      })));
    }
    hadith = chapterCache.get(ck)!.find(h => h.num === num) ?? null;
  }
  cache.set(key, hadith);
  return { hadith, englishFallback };
}



// ---- Whole-book word search corpus ----
// Loaded lazily on first word search, cached per book+edition for the
// session. fawazahmed0 books: ONE whole-edition .min.json per side
// (chosen official translation, or English fallback, + Arabic) instead
// of ~40-97 per-section requests. AhmedBaset-only books: their
// by_chapter files in parallel batches (cached in ahmedChapterCache).
interface SearchRow { num: number; arabic: string; translation: string; grades: { name: string; grade: string }[] }
const sideCache = new Map<string, Promise<Map<number, { text: string; grades: { name: string; grade: string }[]; norm?: string }>>>();
const ahmedCorpusCache = new Map<string, Promise<SearchRow[]>>();

function loadAhmedCorpus(bookId: HadithBookId, onProgress?: (done: number, total: number) => void): Promise<SearchRow[]> {
  let cached = ahmedCorpusCache.get(bookId);
  if (!cached) {
    cached = (async () => {
      const book = hadithBook(bookId);
      const rows: SearchRow[] = [];
      const chapters = book.chapters;
      let done = 0;
      for (let i = 0; i < chapters.length; i += 8) {
        const batch = chapters.slice(i, i + 8);
        const batchRows = await Promise.all(batch.map(async (c) => {
          if (c.n === 0 && book.ahmedPath) {
            // Darimi's last chapter has no by_chapter file: by_book.
            const data = await fetchJson(`https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@v1.2.0/db/by_book/${book.ahmedPath}.json`);
            return (data?.hadiths ?? []).filter((h: any) => h.chapterId === 0);
          }
          return ahmedChapterRows(bookId, c.n);
        }));
        batch.forEach((c, j) => {
          batchRows[j].forEach((h: any, k: number) => rows.push({
            num: c.first + k,
            arabic: h.arabic || '',
            translation: [h.english?.narrator, h.english?.text].filter(Boolean).join(' '),
            grades: [],
          }));
        });
        done += batch.length;
        onProgress?.(done, chapters.length);
      }
      return rows.sort((a, b) => a.num - b.num);
    })();
    ahmedCorpusCache.set(bookId, cached);
  }
  return cached;
}

function loadSearchSide(bookId: HadithBookId, side: 'ar' | 'tr', language: string) {
  const book = hadithBook(bookId);
  const sahihPair = book.authenticity === 'sahihOnly';
  const edition = side === 'ar' ? 'ara' : (book.editions[language] ?? (sahihPair ? 'none' : 'eng'));
  const key = `${bookId}_${side}_${edition}`;
  let cached = sideCache.get(key);
  if (!cached) {
    cached = (async () => {
      const map = new Map<number, { text: string; grades: { name: string; grade: string }[]; norm?: string }>();
      const add = (num: number, text: string, grades: any) => {
        const n = Math.floor(num);
        if (!n || n > book.total) return;
        const prev = map.get(n);
        // Fractional variant numbers (e.g. 402.2) fold into their base
        // hadith; keep the first text, fill only if it was empty.
        if (!prev || (!prev.text && text)) {
          map.set(n, { text: text || '', grades: Array.isArray(grades) ? grades : prev?.grades ?? [] });
        }
      };
      if (book.note === 'unavailable' || edition === 'none') return map;
      if (!book.slug) {
        const rows = await loadAhmedCorpus(bookId);
        rows.forEach(r => add(r.num, side === 'ar' ? r.arabic : r.translation, r.grades));
        return map;
      }
      if (book.slug === 'forties') {
        const parts: [string, number][] = [['nawawi', 0], ['qudsi', 42], ['dehlawi', 82]];
        const ed = side === 'ar' ? 'ara' : (language === 'fr' ? 'fra' : 'eng');
        await Promise.all(parts.map(async ([part, offset]) => {
          const data = await fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${ed}-${part}.min.json`);
          (data?.hadiths ?? []).forEach((h: any) => add(offset + h.hadithnumber, h.text || '', h.grades));
        }));
        return map;
      }
      const data = await fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}-${book.slug}.min.json`);
      (data?.hadiths ?? []).forEach((h: any) => add(h.hadithnumber, h.text || '', h.grades));
      return map;
    })();
    sideCache.set(key, cached);
  }
  return cached;
}

const GRADE_STYLE: Record<GradeKind, string> = {
  sahih: 'bg-green-600 text-white', hasan: 'bg-teal-500 text-white',
  daif: 'bg-amber-500 text-black', mawdu: 'bg-red-600 text-white',
  unknown: 'bg-gray-500 text-white',
};
const GRADE_LABEL: Record<GradeKind, string> = {
  sahih: 'Sahih', hasan: 'Hasan', daif: "Da'if", mawdu: "Mawdu'", unknown: 'Grading',
};
/** Prominent grading badges. Bukhari/Muslim are sahih-only collections;
 *  every other book shows its data grades, or an honest grey notice —
 *  an ungraded hadith is never presented as sahih. */
export const GradeBadges = ({ bookId, grades }: { bookId: HadithBookId; grades: { name: string; grade: string }[] }) => {
  const { t } = useTranslation();
  const book = hadithBook(bookId);
  if (book.authenticity === 'sahihOnly') {
    return <div className="flex flex-wrap gap-1.5"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${GRADE_STYLE.sahih}`}>{t('hadith.grade.sahih')}</span></div>;
  }
  if (!grades.length) {
    return <div className="flex flex-wrap gap-1.5"><span className="px-2 py-0.5 rounded-full text-xs font-medium book-grade-unavailable">{t('hadith.grade.unavailable')}</span></div>;
  }
  const mawdu = grades.some(g => classifyGrade(g.grade) === 'mawdu');
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {grades.map((g, i) => {
          const kind = classifyGrade(g.grade);
          return <span key={i} className={`px-2 py-0.5 rounded-full text-xs font-semibold ${GRADE_STYLE[kind]}`}>{t('hadith.grade.graded')} {kind === 'unknown' ? g.grade : t(`hadith.grade.${kind}`)} {t('hadith.grade.by')} {g.name}</span>;
        })}
      </div>
      {mawdu && <p className="text-sm font-semibold text-white bg-red-600 rounded-md p-2.5">{t('hadith.grade.mawdu.warning')}</p>}
    </div>
  );
};

interface FavouriteChapter { book: HadithBookId; chapter: number }
function loadFavouriteChapters(): FavouriteChapter[] {
  try {
    const v = JSON.parse(localStorage.getItem('hadith-favourite-chapters-v1') || '[]');
    return Array.isArray(v) ? v.filter((f) => f && f.book && Number.isFinite(f.chapter)) : [];
  } catch { return []; }
}

export const HadithReader: React.FC<HadithReaderProps> = ({ isVisible, onClose, collection }) => {
  const { t, language } = useTranslation();
  const book = hadithBook(collection);
  const [view, setView] = useState<'topics' | 'reader'>('topics');
  const [num, setNum] = useState(1);
  const [hadith, setHadith] = useState<Hadith | null>(null);
  const [loading, setLoading] = useState(false);
  const [englishFallback, setEnglishFallback] = useState(false);
  // Same text-size setting as every book: 80%-300%, default 100%
  // on every device, phones included, shared and remembered.
  const [fontScale, setFontScale] = useState<number>(loadBookFontScale);
  const changeFontScale = (next: number) => {
    const v = Math.min(3, Math.max(0.8, Math.round(next * 10) / 10));
    setFontScale(v);
    try { localStorage.setItem('book-font-scale-v1', String(v)); } catch { /* ignore */ }
  };
  const [search, setSearch] = useState('');
  const [showFavourites, setShowFavourites] = useState(false);
  const [sahihOnly, setSahihOnly] = useState(false);
  const [includeHasan, setIncludeHasan] = useState(false);
  const [filteredChapter, setFilteredChapter] = useState<{ chapter: number; rows: { num: number; grades: { name: string; grade: string }[] }[] } | null>(null);
  const [favourites, setFavourites] = useState(loadHadithFavourites);
  const [favouriteChapters, setFavouriteChapters] = useState<FavouriteChapter[]>(loadFavouriteChapters);
  const [wordResults, setWordResults] = useState<{ query: string; total: number; rows: { num: number; snippet: string; rtl: boolean; grades: { name: string; grade: string }[] }[] } | null>(null);
  const [wordSearching, setWordSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState('');
  const openedForRef = useRef<string | null>(null);

  const chapter = chapterFor(book, num);
  const isFavourite = favourites.some(f => f.book === collection && f.num === num);
  const bookFavourites = favourites.filter(f => f.book === collection);
  const bookFavouriteChapters = favouriteChapters.filter(f => f.book === collection);
  const isFavouriteChapter = bookFavouriteChapters.some(f => f.chapter === chapter.n);

  const openAt = useCallback((n: number) => {
    const clamped = Math.max(1, Math.min(book.total, Math.round(n)));
    setNum(clamped);
    setView('reader');
    saveHadithPosition(collection, clamped);
  }, [book.total, collection]);

  // On open: resume where the reader left off in this book (per book,
  // survives closing the tab / refresh / other rooms). First ever open
  // shows the topics list starting at the first chapter.
  useEffect(() => {
    if (!isVisible) { openedForRef.current = null; return; }
    if (openedForRef.current === collection) return;
    openedForRef.current = collection;
    setShowFavourites(false);
    setSearch('');
    setWordResults(null);
    setFavourites(loadHadithFavourites());
    setFavouriteChapters(loadFavouriteChapters());
    const saved = loadHadithPosition(collection);
    if (saved) { setNum(Math.min(saved, book.total)); setView('reader'); }
    else { setNum(1); setView('topics'); }
  }, [isVisible, collection, book.total]);

  useEffect(() => {
    if (!isVisible || view !== 'reader') return;
    let alive = true;
    setLoading(true);
    fetchHadith(collection, num, language).then(({ hadith: h, englishFallback: fb }) => {
      if (!alive) return;
      setHadith(h);
      setEnglishFallback(fb);
      setLoading(false);
      saveHadithPosition(collection, num);
    });
    return () => { alive = false; };
  }, [isVisible, view, collection, num, language]);

  // Escape closes (also the way out when compact height hides the header)
  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, onClose]);

  const toggleFavourite = () => {
    const next = isFavourite
      ? favourites.filter(f => !(f.book === collection && f.num === num))
      : [...favourites, { book: collection, num }];
    setFavourites(next);
    saveHadithFavourites(next);
  };

  const toggleFavouriteChapter = () => {
    const next = isFavouriteChapter
      ? favouriteChapters.filter(f => !(f.book === collection && f.chapter === chapter.n))
      : [...favouriteChapters, { book: collection, chapter: chapter.n }];
    setFavouriteChapters(next);
    try { localStorage.setItem('hadith-favourite-chapters-v1', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const gradeMatches = (grades: { name: string; grade: string }[]) => {
    if (!sahihOnly && !includeHasan) return true;
    if (book.authenticity === 'sahihOnly') return true;
    const kinds = grades.map(g => classifyGrade(g.grade));
    return kinds.includes('sahih') || (includeHasan && kinds.includes('hasan'));
  };
  // Sahih/Hasan filter: scan a chapter's grades (fawazahmed0 section data;
  // AhmedBaset books carry no grades, so nothing can match there).
  const loadFilteredChapter = async (chapterN: number) => {
    if (!book.slug || book.slug === 'forties') { setFilteredChapter({ chapter: chapterN, rows: [] }); return; }
    const data = await fetchJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/eng-${book.slug}/sections/${chapterN}.json`);
    const rows = (data?.hadiths ?? []).map((h: any) => ({ num: h.hadithnumber, grades: Array.isArray(h.grades) ? h.grades : [] }))
      .filter((r: any) => gradeMatches(r.grades));
    setFilteredChapter({ chapter: chapterN, rows });
  };

  // Word search: typing a word (not a number) finds every hadith in
  // this book containing it, in Arabic and/or the chosen official
  // translation (English fallback). Debounced; corpus cached.
  useEffect(() => {
    const q = search.trim();
    if (!isVisible || view !== 'topics' || q.length < 3 || /^\d+$/.test(q) || book.note === 'unavailable') {
      setWordResults(null); setWordSearching(false); return;
    }
    let alive = true;
    setWordSearching(true);
    const timer = setTimeout(async () => {
      try {
        if (!book.slug) {
          await loadAhmedCorpus(collection, (done, total) => {
            if (alive) setSearchProgress(`${done}/${total}`);
          });
        }
        const [tr, ar] = await Promise.all([
          loadSearchSide(collection, 'tr', language),
          loadSearchSide(collection, 'ar', language),
        ]);
        if (!alive) return;
        const groups = queryGroups(q);
        const nums = [...new Set([...tr.keys(), ...ar.keys()])].sort((a, b) => a - b);
        const rows: { num: number; snippet: string; rtl: boolean; grades: { name: string; grade: string }[] }[] = [];
        let total = 0;
        for (const num of nums) {
          const translation = tr.get(num)?.text ?? '';
          const arabic = ar.get(num)?.text ?? '';
          const grades = tr.get(num)?.grades?.length ? tr.get(num)!.grades : ar.get(num)?.grades ?? [];
          if (!gradeMatches(grades)) continue;
          const trEntry = tr.get(num); const arEntry = ar.get(num);
          const normTr = trEntry ? (trEntry.norm ??= normalizeForSearch(translation)) : '';
          const normAr = arEntry ? (arEntry.norm ??= normalizeForSearch(arabic)) : '';
          if (!matchesGroups([normTr, normAr], groups)) continue;
          total++;
          if (rows.length < SEARCH_RESULT_LIMIT) {
            const inTr = matchesGroups([normTr], groups);
            rows.push({
              num,
              snippet: makeSnippet(inTr ? translation : arabic, groups),
              rtl: !inTr,
              grades,
            });
          }
        }
        if (alive) { setWordResults({ query: q, total, rows }); setWordSearching(false); setSearchProgress(''); }
      } catch {
        if (alive) { setWordResults({ query: q, total: 0, rows: [] }); setWordSearching(false); setSearchProgress(''); }
      }
    }, 450);
    return () => { alive = false; clearTimeout(timer); };
    // gradeMatches reads sahihOnly/includeHasan/book from this render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, language, view, isVisible, collection, sahihOnly, includeHasan]);

  if (!isVisible) return null;

  const jumpToSearch = () => {
    if (wordResults?.rows.length) { openAt(wordResults.rows[0].num); return; }
    const n = parseInt(search, 10);
    if (!Number.isNaN(n)) openAt(n);
  };

  const copyText = hadith
    ? `${hadith.arabic}\n\n${hadith.translation}\n\n- ${book.name} ${num}`
    : '';
  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(copyText); toast.success(t('hadith.copied')); }
    catch { toast.error(t('hadith.copy.error')); }
  };
  const handleShare = async () => {
    if (navigator.share) { try { await navigator.share({ text: copyText }); } catch { /* dismissed */ } }
    else handleCopy();
  };

  // Exactly like the verse/hadith stars: plain bordered box button,
  // big visible outline star, filled amber when active. (The old
  // ghost Button rendered a tiny muted star that looked invisible.)
  const starButton = (active: boolean, onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={active} title={label}
      className={`quran-verse-star book-star-btn shrink-0 ${active ? 'text-amber-400' : 'text-foreground'}`}>
      <Star fill={active ? 'currentColor' : 'none'} />
    </button>
  );

  return (
    <BookWindow storageKey={`book-window-${collection}-v1`} className="hadith-book-window"
      style={{ ['--book-font-scale' as string]: fontScale } as React.CSSProperties}>
      <Card className="hadith-inner w-full h-full flex flex-col overflow-hidden shadow-2xl">
        {view === 'topics' ? (
          <>
            {/* Topics header: star (favourites) left of search-by-number */}
            <div data-window-drag data-book-chrome="top" className="p-4 border-b border-border shrink-0 space-y-3 cursor-grab active:cursor-grabbing select-none">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-foreground">
                    {book.name} <span className="font-arabic font-normal" dir="rtl">{book.arabicName}</span>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {book.total} {t('hadith.topics.count')}
                    {book.note === 'partial' && <> · {t('hadith.partial.note')}</>}
                    {book.note === 'arabicOnly' && <> · {t('hadith.arabic.only.note')}</>}
                  </p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-400/20 book-auth-badge">{t(`hadith.auth.${book.authenticity}`)}</span>
                </div>

              </div>
              <p className="text-xs leading-relaxed bg-amber-400/10 border border-amber-300/40 rounded-md p-2.5">{t('hadith.disclaimer')}</p>
              <div className="flex items-center gap-2">
                {starButton(showFavourites, () => setShowFavourites(v => !v), t('hadith.favourites'))}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text" value={search}
                    onChange={e => { setSearch(e.target.value); setShowFavourites(false); setFilteredChapter(null); }}
                    onKeyDown={e => { if (e.key === 'Enter') jumpToSearch(); }}
                    placeholder={t('hadith.search.word.placeholder')}
                    className="w-full h-10 text-sm border border-border rounded-md bg-background pl-9 pr-3"
                  />
                </div>
                <Button variant="outline" size="sm" className="h-10" onClick={jumpToSearch}>{t('hadith.go')}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant={sahihOnly ? 'default' : 'outline'} size="sm" onClick={() => { setSahihOnly(v => !v); setFilteredChapter(null); }}>{t('hadith.filter.sahih.only')}</Button>
                <Button variant={includeHasan ? 'default' : 'outline'} size="sm" onClick={() => { setIncludeHasan(v => !v); setFilteredChapter(null); }}>{t('hadith.filter.include.hasan')}</Button>
                {(sahihOnly || includeHasan) && !book.slug && <span className="text-xs text-muted-foreground">{t('hadith.filter.no.grading.data')}</span>}
              </div>
            </div>

            <div data-book-scroll className="overflow-y-auto flex-1 min-h-0 p-2">
              {book.note === 'unavailable' ? (
                <p className="p-4 text-sm text-muted-foreground">{t('hadith.unavailable.note')}</p>
              ) : wordSearching ? (
                <p className="p-4 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />{t('book.search.searching')}{searchProgress ? ` (${searchProgress})` : ''}
                </p>
              ) : wordResults ? (
                wordResults.rows.length ? (
                  <>
                    {book.chapters.filter(c => (c.en && c.en.toLowerCase().includes(search.trim().toLowerCase())) || (c.ar && c.ar.includes(search.trim()))).map(c => (
                      <button key={`ch-${c.n}`} onClick={() => openAt(c.first)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 bg-muted/30">
                        <span className="w-8 text-sm text-muted-foreground shrink-0">{c.n}</span>
                        <span className="flex-1 min-w-0">
                          <span className="book-list-name block font-medium truncate">{c.en || c.ar}</span>
                          {c.en && c.ar && <span className="book-list-arabic block text-muted-foreground truncate" dir="rtl">{c.ar}</span>}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{c.first} {t('hadith.to')} {c.last}</span>
                      </button>
                    ))}
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      {wordResults.total} {t('book.search.results')}
                      {wordResults.total > wordResults.rows.length && <> · {t('book.search.showing.first')} {wordResults.rows.length}</>}
                    </p>
                    {wordResults.rows.map(r => {
                      const c = chapterFor(book, r.num);
                      return (
                        <button key={r.num} onClick={() => openAt(r.num)}
                          className="w-full px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                          <span className="flex items-baseline gap-2 flex-wrap">
                            <span className="book-list-name font-medium">{book.name} {r.num}</span>
                            <span className="text-xs text-muted-foreground">{c.en || c.ar}</span>
                            {c.en && c.ar && <span className="text-xs text-muted-foreground font-arabic" dir="rtl">{c.ar}</span>}
                          </span>
                          <span className={`block text-sm text-muted-foreground mt-0.5 ${r.rtl ? 'font-arabic text-right' : ''}`} dir={r.rtl ? 'rtl' : 'auto'}>{r.snippet}</span>
                          <span className="block mt-1.5"><GradeBadges bookId={collection} grades={r.grades} /></span>
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <p className="p-4 text-sm text-muted-foreground">{t('book.search.none')} “{wordResults.query}”</p>
                )
              ) : filteredChapter ? (
                <>
                  <button onClick={() => setFilteredChapter(null)} className="book-back-btn book-back-btn-full"><ArrowLeft /> {t('hadith.go.back')}</button>
                  {filteredChapter.rows.length ? filteredChapter.rows.map(r => (
                    <button key={r.num} onClick={() => openAt(r.num)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                      <span className="book-list-name flex-1">{book.name} {r.num}</span>
                      <GradeBadges bookId={collection} grades={r.grades} />
                    </button>
                  )) : <p className="p-4 text-sm text-muted-foreground">{t('hadith.filter.none')}</p>}
                </>
              ) : showFavourites ? (
                (bookFavouriteChapters.length || bookFavourites.length) ? (<>
                {bookFavouriteChapters.map(f => {
                  const c = book.chapters.find(ch => ch.n === f.chapter);
                  return (
                  <button key={`ch-${f.chapter}`} onClick={() => c && openAt(c.first)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 bg-muted/30">
                    <Star className="w-5 h-5 text-amber-400 shrink-0" fill="currentColor" />
                    <span className="book-list-name flex-1 font-medium">{c?.en || c?.ar || f.chapter}</span>
                    {c?.en && c?.ar && <span className="book-list-arabic text-muted-foreground" dir="rtl">{c.ar}</span>}
                  </button>
                  );
                })}
                {bookFavourites.map(f => (
                  <button key={f.num} onClick={() => openAt(f.num)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                    <Star className="w-4 h-4 text-amber-400 shrink-0" fill="currentColor" />
                    <span className="book-list-name flex-1">{book.name} {f.num}</span>
                    <span className="text-xs text-muted-foreground">{chapterFor(book, f.num).en || chapterFor(book, f.num).ar}</span>
                  </button>
                ))}
                </>) : (
                  <p className="p-4 text-sm text-muted-foreground">{t('hadith.favourites.empty')}</p>
                )
              ) : book.chapters.map((c, i) => (
                <button key={`${c.n}-${i}`} onClick={() => (sahihOnly || includeHasan) ? loadFilteredChapter(c.n) : openAt(c.first)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 ${i % 2 ? 'bg-muted/30' : ''}`}>
                  <span className="w-8 text-sm text-muted-foreground shrink-0">{c.n}</span>
                  <span className="flex-1 min-w-0">
                    <span className="book-list-name block font-medium truncate">{c.en || c.ar}</span>
                    {c.en && c.ar && <span className="book-list-arabic block text-muted-foreground truncate" dir="rtl">{c.ar}</span>}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                    {c.first} {t('hadith.to')} {c.last}
                  </span>
                </button>
              ))}
            </div>
            <div data-book-chrome="bottom" className="quran-bottom-bar shrink-0 select-none">
              <div className="quran-options-row flex flex-wrap items-center gap-x-5 gap-y-2">
                <BookNightModeToggle className="quran-round-btn" />
                <div className="quran-font-controls flex items-center" data-no-window-drag>
              <Button variant="outline" onClick={() => changeFontScale(fontScale - 0.1)}
                disabled={fontScale <= 0.8} aria-label={t('quran.text.size.decrease')}
                className="quran-font-btn h-11 min-w-11 px-2 font-semibold text-base">A-</Button>
              <Button variant="ghost" onClick={() => changeFontScale(defaultBookFontScale())}
                aria-label={t('quran.text.size.reset')} title={t('quran.text.size.reset')}
                className="quran-font-btn h-11 min-w-11 px-1 font-semibold tabular-nums text-base">{Math.round(fontScale * 100)}%</Button>
              <Button variant="outline" onClick={() => changeFontScale(fontScale + 0.1)}
                disabled={fontScale >= 3} aria-label={t('quran.text.size.increase')}
                className="quran-font-btn h-11 min-w-11 px-2 font-semibold text-base">A+</Button>
            </div>
                <BookUiSizeControl />
                <Button variant="outline" size="icon" onClick={onClose}
                  aria-label={t('quran.close')} title={t('quran.close')}
                  className="quran-round-btn"><X /></Button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Reader header: go back | title + chapter + Hadith X of Y | star */}
            <div data-window-drag data-book-chrome="top" className="hadith-top flex flex-col gap-2 p-4 border-b border-border shrink-0 cursor-grab active:cursor-grabbing select-none">
             <div className="hadith-header-row flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setView('topics')}
                className="book-back-btn shrink-0">
                <ArrowLeft />
                <span>{t('hadith.go.back')}</span>
              </Button>
              <div className="hadith-header-title flex-1 text-center min-w-0">
                <h2 className="text-lg font-bold text-foreground truncate">{book.name}</h2>
                <p className="text-sm text-muted-foreground truncate">
                  {chapter.en || chapter.ar}
                  {chapter.en && chapter.ar && <> · <span className="font-arabic" dir="rtl">{chapter.ar}</span></>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('hadith.number')} {num} {t('hadith.of')} {book.total}
                </p>
              </div>
              {starButton(isFavouriteChapter, toggleFavouriteChapter, t('hadith.favourite.chapter.toggle'))}
             </div>
             {book.authenticity === 'sahihOnly' && (
               <div className="flex items-center justify-between gap-2 flex-wrap">
                 <LanguageSelector compact />
                 <span className="text-xs text-muted-foreground">
                   {Object.keys(book.editions).map(code => getLanguage(code).nativeName).join(' · ')}
                 </span>
               </div>
             )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center p-12 flex-1">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            ) : hadith && (hadith.arabic || hadith.translation) ? (
              <div data-book-scroll className="p-6 overflow-y-auto flex-1 min-h-0">
                <div className="quran-verse-head">
                  <span className="quran-verse-number">{num}</span>
                  <button type="button" aria-label={t('hadith.favourite.toggle')}
                    aria-pressed={isFavourite} title={t('hadith.favourite.toggle')}
                    onClick={toggleFavourite}
                    className={`quran-verse-star ${isFavourite ? 'text-amber-400' : 'text-muted-foreground'}`}>
                    <Star fill={isFavourite ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="mb-4"><GradeBadges bookId={collection} grades={hadith.grades} /></div>
                {hadith.note && (
                  <p className="mb-4 text-xs text-muted-foreground italic">
                    {t(hadith.note === 'variant' ? 'hadith.variant.note' : hadith.note === 'translationMissing' ? 'hadith.translation.missing.note' : 'hadith.english.missing.note')}
                  </p>
                )}
                {hadith.arabic && (
                  <div className="text-right mb-6 leading-relaxed font-arabic" dir="rtl"
                    style={{ fontSize: `calc(24px * ${fontScale})`, lineHeight: 2.1 }}>
                    {hadith.arabic}
                  </div>
                )}
                {book.authenticity === 'sahihOnly' && !book.editions[language] && (
                  <p className="mb-6 text-xs text-muted-foreground italic">{t('hadith.no.official.translation.arabic.only')}</p>
                )}
                {hadith.translation && (
                  <>
                    <Separator className="my-4" />
                    <div className={`mb-6 leading-relaxed text-foreground ${isRtlLanguage(language) ? 'text-right' : 'text-left'}`} dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} style={{ fontSize: `calc(17px * ${fontScale})`, lineHeight: 1.7 }}>
                      {hadith.translation}
                      {englishFallback && (
                        <p className="mt-2 text-xs text-muted-foreground italic">{t('hadith.no.official.translation')}</p>
                      )}
                    </div>
                  </>
                )}
                {book.note === 'arabicOnly' && (
                  <p className="mb-4 text-xs text-muted-foreground italic">{t('hadith.arabic.only.note')}</p>
                )}
                <div className="text-sm text-white bg-gray-800/80 p-3 rounded-md border border-gray-600">
                  <p><strong className="text-gray-200">{t('hadith.reference')}:</strong> <span className="text-white">{book.name} {num}</span></p>
                  {hadith.grades.map(g => (
                    <p key={g.name}><strong className="text-gray-200">{g.name}:</strong> <span className="text-white">{g.grade}</span></p>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-muted-foreground flex-1">{t('hadith.none')}</div>
            )}

            <div data-book-chrome="bottom" className="quran-bottom-bar shrink-0 select-none">
              <div className="quran-options-row flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="quran-toggle-group flex items-center gap-2">
                  <Button variant="outline" size="sm" className="h-11" onClick={handleCopy}>
                    <Copy className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{t('hadith.copy')}</span>
                  </Button>
                  <Button variant="outline" size="sm" className="h-11" onClick={handleShare}>
                    <Share2 className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{t('hadith.share')}</span>
                  </Button>
                </div>
                <div className="quran-font-controls flex items-center" data-no-window-drag>
              <Button variant="outline" onClick={() => changeFontScale(fontScale - 0.1)}
                disabled={fontScale <= 0.8} aria-label={t('quran.text.size.decrease')}
                className="quran-font-btn h-11 min-w-11 px-2 font-semibold text-base">A-</Button>
              <Button variant="ghost" onClick={() => changeFontScale(defaultBookFontScale())}
                aria-label={t('quran.text.size.reset')} title={t('quran.text.size.reset')}
                className="quran-font-btn h-11 min-w-11 px-1 font-semibold tabular-nums text-base">{Math.round(fontScale * 100)}%</Button>
              <Button variant="outline" onClick={() => changeFontScale(fontScale + 0.1)}
                disabled={fontScale >= 3} aria-label={t('quran.text.size.increase')}
                className="quran-font-btn h-11 min-w-11 px-2 font-semibold text-base">A+</Button>
            </div>
                <BookUiSizeControl />
              </div>
              <div className="quran-playback-bar">
                <BookNightModeToggle className="quran-round-btn" />
                <div className="quran-playback-centre">
                  <Button variant="outline" size="icon" disabled={num <= 1 || loading}
                    onClick={() => openAt(num - 1)}
                    aria-label={t('hadith.previous')} title={t('hadith.previous')}
                    className="quran-round-btn quran-step-btn"><ChevronLeft /></Button>
                  <span className="text-base font-semibold text-muted-foreground tabular-nums px-1">{num} / {book.total}</span>
                  <Button variant="outline" size="icon" disabled={num >= book.total || loading}
                    onClick={() => openAt(num + 1)}
                    aria-label={t('hadith.next')} title={t('hadith.next')}
                    className="quran-round-btn quran-step-btn"><ChevronRight /></Button>
                </div>
                <div className="quran-playback-right">
                  <Button variant="outline" size="icon" onClick={onClose}
                    aria-label={t('quran.close')} title={t('quran.close')}
                    className="quran-round-btn"><X /></Button>
                </div>
              </div>
            </div>
          </>
        )}
      </Card>
    </BookWindow>
  );
};
