// src/components/QuranReader.tsx
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useQuranAudio } from "@/contexts/QuranAudioContext";
import { useTranslation } from "@/contexts/TranslationContext";
import { fetchSurahVerses, loadCachedSurah, loadQuranSearchIndex, VerseDTO } from "@/lib/quranApi";
import { makeSnippet, matchesGroups, normalizeForSearch, queryGroups, SEARCH_RESULT_LIMIT } from "@/lib/bookSearch";
import { fetchVerseWords, RECITERS, VerseWords, WORD_GLOSS_LANGUAGES } from "@/lib/quranRecitation";
import { LanguageSelector } from "./LanguageSelector";
import { BookWindow } from "./BookWindow";
import { getLanguage } from "@/lib/languages";
import { ArrowLeft, Loader2, Pause, Play, Search, SkipBack, SkipForward, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";


interface QuranReaderProps {
  onClose: () => void;
  isVisible: boolean;
}

interface Surah {
  number: number;
  name: string;
  englishName: string;
  verses: number;
}

// Полный список всех 114 сур Корана
const surahs: Surah[] = [
  { number: 1, name: "الفاتحة", englishName: "Al-Fatihah", verses: 7 },
  { number: 2, name: "البقرة", englishName: "Al-Baqarah", verses: 286 },
  { number: 3, name: "آل عمران", englishName: "Ali 'Imran", verses: 200 },
  { number: 4, name: "النساء", englishName: "An-Nisa", verses: 176 },
  { number: 5, name: "المائدة", englishName: "Al-Ma'idah", verses: 120 },
  { number: 6, name: "الأنعام", englishName: "Al-An'am", verses: 165 },
  { number: 7, name: "الأعراف", englishName: "Al-A'raf", verses: 206 },
  { number: 8, name: "الأنفال", englishName: "Al-Anfal", verses: 75 },
  { number: 9, name: "التوبة", englishName: "At-Tawbah", verses: 129 },
  { number: 10, name: "يونس", englishName: "Yunus", verses: 109 },
  { number: 11, name: "هود", englishName: "Hud", verses: 123 },
  { number: 12, name: "يوسف", englishName: "Yusuf", verses: 111 },
  { number: 13, name: "الرعد", englishName: "Ar-Ra'd", verses: 43 },
  { number: 14, name: "إبراهيم", englishName: "Ibrahim", verses: 52 },
  { number: 15, name: "الحجر", englishName: "Al-Hijr", verses: 99 },
  { number: 16, name: "النحل", englishName: "An-Nahl", verses: 128 },
  { number: 17, name: "الإسراء", englishName: "Al-Isra", verses: 111 },
  { number: 18, name: "الكهف", englishName: "Al-Kahf", verses: 110 },
  { number: 19, name: "مريم", englishName: "Maryam", verses: 98 },
  { number: 20, name: "طه", englishName: "Taha", verses: 135 },
  { number: 21, name: "الأنبياء", englishName: "Al-Anbiya", verses: 112 },
  { number: 22, name: "الحج", englishName: "Al-Hajj", verses: 78 },
  { number: 23, name: "المؤمنون", englishName: "Al-Mu'minun", verses: 118 },
  { number: 24, name: "النور", englishName: "An-Nur", verses: 64 },
  { number: 25, name: "الفرقان", englishName: "Al-Furqan", verses: 77 },
  { number: 26, name: "الشعراء", englishName: "Ash-Shu'ara", verses: 227 },
  { number: 27, name: "النمل", englishName: "An-Naml", verses: 93 },
  { number: 28, name: "القصص", englishName: "Al-Qasas", verses: 88 },
  { number: 29, name: "العنكبوت", englishName: "Al-Ankabut", verses: 69 },
  { number: 30, name: "الروم", englishName: "Ar-Rum", verses: 60 },
  { number: 31, name: "لقمان", englishName: "Luqman", verses: 34 },
  { number: 32, name: "السجدة", englishName: "As-Sajdah", verses: 30 },
  { number: 33, name: "الأحزاب", englishName: "Al-Ahzab", verses: 73 },
  { number: 34, name: "سبأ", englishName: "Saba", verses: 54 },
  { number: 35, name: "فاطر", englishName: "Fatir", verses: 45 },
  { number: 36, name: "يس", englishName: "Ya-Sin", verses: 83 },
  { number: 37, name: "الصافات", englishName: "As-Saffat", verses: 182 },
  { number: 38, name: "ص", englishName: "Sad", verses: 88 },
  { number: 39, name: "الزمر", englishName: "Az-Zumar", verses: 75 },
  { number: 40, name: "غافر", englishName: "Ghafir", verses: 85 },
  { number: 41, name: "فصلت", englishName: "Fussilat", verses: 54 },
  { number: 42, name: "الشورى", englishName: "Ash-Shura", verses: 53 },
  { number: 43, name: "الزخرف", englishName: "Az-Zukhruf", verses: 89 },
  { number: 44, name: "الدخان", englishName: "Ad-Dukhan", verses: 59 },
  { number: 45, name: "الجاثية", englishName: "Al-Jathiyah", verses: 37 },
  { number: 46, name: "الأحقاف", englishName: "Al-Ahqaf", verses: 35 },
  { number: 47, name: "محمد", englishName: "Muhammad", verses: 38 },
  { number: 48, name: "الفتح", englishName: "Al-Fath", verses: 29 },
  { number: 49, name: "الحجرات", englishName: "Al-Hujurat", verses: 18 },
  { number: 50, name: "ق", englishName: "Qaf", verses: 45 },
  { number: 51, name: "الذاريات", englishName: "Adh-Dhariyat", verses: 60 },
  { number: 52, name: "الطور", englishName: "At-Tur", verses: 49 },
  { number: 53, name: "النجم", englishName: "An-Najm", verses: 62 },
  { number: 54, name: "القمر", englishName: "Al-Qamar", verses: 55 },
  { number: 55, name: "الرحمن", englishName: "Ar-Rahman", verses: 78 },
  { number: 56, name: "الواقعة", englishName: "Al-Waqi'ah", verses: 96 },
  { number: 57, name: "الحديد", englishName: "Al-Hadid", verses: 29 },
  { number: 58, name: "المجادلة", englishName: "Al-Mujadila", verses: 22 },
  { number: 59, name: "الحشر", englishName: "Al-Hashr", verses: 24 },
  { number: 60, name: "الممتحنة", englishName: "Al-Mumtahanah", verses: 13 },
  { number: 61, name: "الصف", englishName: "As-Saff", verses: 14 },
  { number: 62, name: "الجمعة", englishName: "Al-Jumu'ah", verses: 11 },
  { number: 63, name: "المنافقون", englishName: "Al-Munafiqun", verses: 11 },
  { number: 64, name: "التغابن", englishName: "At-Taghabun", verses: 18 },
  { number: 65, name: "الطلاق", englishName: "At-Talaq", verses: 12 },
  { number: 66, name: "التحريم", englishName: "At-Tahrim", verses: 12 },
  { number: 67, name: "الملك", englishName: "Al-Mulk", verses: 30 },
  { number: 68, name: "القلم", englishName: "Al-Qalam", verses: 52 },
  { number: 69, name: "الحاقة", englishName: "Al-Haqqah", verses: 52 },
  { number: 70, name: "المعارج", englishName: "Al-Ma'arij", verses: 44 },
  { number: 71, name: "نوح", englishName: "Nuh", verses: 28 },
  { number: 72, name: "الجن", englishName: "Al-Jinn", verses: 28 },
  { number: 73, name: "المزمل", englishName: "Al-Muzzammil", verses: 20 },
  { number: 74, name: "المدثر", englishName: "Al-Muddaththir", verses: 56 },
  { number: 75, name: "القيامة", englishName: "Al-Qiyamah", verses: 40 },
  { number: 76, name: "الإنسان", englishName: "Al-Insan", verses: 31 },
  { number: 77, name: "المرسلات", englishName: "Al-Mursalat", verses: 50 },
  { number: 78, name: "النبأ", englishName: "An-Naba", verses: 40 },
  { number: 79, name: "النازعات", englishName: "An-Nazi'at", verses: 46 },
  { number: 80, name: "عبس", englishName: "Abasa", verses: 42 },
  { number: 81, name: "التكوير", englishName: "At-Takwir", verses: 29 },
  { number: 82, name: "الانفطار", englishName: "Al-Infitar", verses: 19 },
  { number: 83, name: "المطففين", englishName: "Al-Mutaffifin", verses: 36 },
  { number: 84, name: "الانشقاق", englishName: "Al-Inshiqaq", verses: 25 },
  { number: 85, name: "البروج", englishName: "Al-Buruj", verses: 22 },
  { number: 86, name: "الطارق", englishName: "At-Tariq", verses: 17 },
  { number: 87, name: "الأعلى", englishName: "Al-A'la", verses: 19 },
  { number: 88, name: "الغاشية", englishName: "Al-Ghashiyah", verses: 26 },
  { number: 89, name: "الفجر", englishName: "Al-Fajr", verses: 30 },
  { number: 90, name: "البلد", englishName: "Al-Balad", verses: 20 },
  { number: 91, name: "الشمس", englishName: "Ash-Shams", verses: 15 },
  { number: 92, name: "الليل", englishName: "Al-Layl", verses: 21 },
  { number: 93, name: "الضحى", englishName: "Ad-Duha", verses: 11 },
  { number: 94, name: "الشرح", englishName: "Ash-Sharh", verses: 8 },
  { number: 95, name: "التين", englishName: "At-Tin", verses: 8 },
  { number: 96, name: "العلق", englishName: "Al-Alaq", verses: 19 },
  { number: 97, name: "القدر", englishName: "Al-Qadr", verses: 5 },
  { number: 98, name: "البينة", englishName: "Al-Bayyinah", verses: 8 },
  { number: 99, name: "الزلزلة", englishName: "Az-Zalzalah", verses: 8 },
  { number: 100, name: "العاديات", englishName: "Al-Adiyat", verses: 11 },
  { number: 101, name: "القارعة", englishName: "Al-Qari'ah", verses: 11 },
  { number: 102, name: "التكاثر", englishName: "At-Takathur", verses: 8 },
  { number: 103, name: "العصر", englishName: "Al-Asr", verses: 3 },
  { number: 104, name: "الهمزة", englishName: "Al-Humazah", verses: 9 },
  { number: 105, name: "الفيل", englishName: "Al-Fil", verses: 5 },
  { number: 106, name: "قريش", englishName: "Quraysh", verses: 4 },
  { number: 107, name: "الماعون", englishName: "Al-Ma'un", verses: 7 },
  { number: 108, name: "الكوثر", englishName: "Al-Kawthar", verses: 3 },
  { number: 109, name: "الكافرون", englishName: "Al-Kafirun", verses: 6 },
  { number: 110, name: "النصر", englishName: "An-Nasr", verses: 3 },
  { number: 111, name: "المسد", englishName: "Al-Masad", verses: 5 },
  { number: 112, name: "الإخلاص", englishName: "Al-Ikhlas", verses: 4 },
  { number: 113, name: "الفلق", englishName: "Al-Falaq", verses: 5 },
  { number: 114, name: "الناس", englishName: "An-Nas", verses: 6 },
];

/**
 * Renders an official verse translation with a moving highlight that
 * follows the recitation, for languages Quran.com has no word-by-word
 * gloss for (Dutch, French, German, Russian, … — those get an exact
 * gloss line instead and this highlight is disabled).
 *
 * There is no official word-alignment data for these translations, so
 * the translation tokens are partitioned into one contiguous phrase per
 * Arabic word and exactly that one phrase highlights at a time (a word
 * like Bismillah is legitimately several words in translation — but
 * never several scattered selections). Phrase sizes are weighted by
 * the English gloss length of each Arabic word ("In (the) name" weighs
 * more than "Believe"), and distinctive shared tokens (Allah, names,
 * numbers) anchor the mapping where they appear in both. Still
 * approximate — word order differs between languages — but it tracks
 * the recitation far closer than a plain k/N token. The translation
 * text itself is the untouched official translation.
 */
function normToken(tok: string): string {
  return tok
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function HighlightedTranslation({
  text,
  arabicWordCount,
  glossTexts,
  currentWord,
  active,
}: {
  text: string;
  arabicWordCount: number;
  /** English gloss per Arabic word, when word data is loaded */
  glossTexts?: string[];
  currentWord: number | null;
  active: boolean;
}) {
  // Split keeping whitespace so punctuation/spacing render unchanged.
  const parts = text.split(/(\s+)/);
  const tokens = parts.filter((p) => p.trim().length > 0);
  const tokenCount = tokens.length;
  const n = Math.max(arabicWordCount, glossTexts?.length ?? 0);

  // One contiguous [start, end) token range per Arabic word.
  let highlightStart = -1;
  let highlightEnd = -1;
  if (active && currentWord !== null && n > 0 && tokenCount > 0) {
    // Weight per Arabic word from its English gloss token count
    // (parenthesised helper words count half).
    const weights: number[] = [];
    for (let i = 0; i < n; i++) {
      const gloss = glossTexts?.[i] ?? "";
      const gt = gloss.split(/\s+/).filter(Boolean);
      weights.push(
        gt.length
          ? gt.reduce((sum, t) => sum + (/^\(.*\)$/.test(t) ? 0.5 : 1), 0)
          : 1
      );
    }
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    // Cumulative weight fraction at each Arabic-word boundary.
    const cum: number[] = [0];
    for (const w of weights) cum.push(cum[cum.length - 1] + w / totalWeight);

    // Anchors: distinctive token appearing once in the translation and
    // in exactly one word's gloss (Allah, proper names, numbers).
    // Maps a gloss-weight fraction to a translation token position.
    const normTokens = tokens.map(normToken);
    const tokenCounts = new Map<string, number>();
    for (const t of normTokens) if (t) tokenCounts.set(t, (tokenCounts.get(t) ?? 0) + 1);
    const glossTokenWords = new Map<string, number>();
    (glossTexts ?? []).forEach((g, wi) => {
      for (const t of new Set(g.split(/\s+/).map(normToken).filter(Boolean))) {
        glossTokenWords.set(t, (glossTokenWords.get(t) ?? 0) + 1);
      }
    });
    const anchors: { frac: number; token: number }[] = [
      { frac: 0, token: 0 },
      { frac: 1, token: tokenCount },
    ];
    (glossTexts ?? []).forEach((g, wi) => {
      for (const raw of g.split(/\s+/)) {
        const t = normToken(raw);
        const distinctive =
          t.length >= 4 || t === "allah" || /^\d+$/.test(t);
        if (
          distinctive &&
          tokenCounts.get(t) === 1 &&
          glossTokenWords.get(t) === 1
        ) {
          anchors.push({
            frac: (cum[wi] + cum[wi + 1]) / 2,
            token: normTokens.indexOf(t) + 0.5,
          });
        }
      }
    });
    anchors.sort((a, b) => a.frac - b.frac);
    // Keep anchors monotonic in token position.
    const mono: typeof anchors = [];
    for (const a of anchors) {
      if (!mono.length || a.token > mono[mono.length - 1].token) mono.push(a);
    }
    const fracToToken = (frac: number): number => {
      for (let i = 1; i < mono.length; i++) {
        if (frac <= mono[i].frac) {
          const a = mono[i - 1];
          const b = mono[i];
          const span = b.frac - a.frac;
          return span > 0
            ? a.token + ((frac - a.frac) / span) * (b.token - a.token)
            : b.token;
        }
      }
      return tokenCount;
    };

    const wordPos = Math.min(Math.max(currentWord, 1), n);
    // Rounded shared boundaries: phrases partition the translation
    // without overlapping the neighbouring word's phrase.
    highlightStart = Math.round(fracToToken(cum[wordPos - 1]));
    highlightEnd = Math.round(fracToToken(cum[wordPos]));
    highlightStart = Math.min(Math.max(highlightStart, 0), tokenCount - 1);
    highlightEnd = Math.min(Math.max(highlightEnd, highlightStart + 1), tokenCount);
  }

  let tokenIndex = -1;
  return (
    <>
      {parts.map((part, i) => {
        if (!part.trim()) return <span key={i}>{part}</span>;
        tokenIndex += 1;
        const highlighted =
          tokenIndex >= highlightStart && tokenIndex < highlightEnd;
        return (
          <span
            key={i}
            className={
              highlighted
                ? "bg-accent text-accent-foreground rounded px-0.5 transition-colors"
                : "rounded px-0.5 transition-colors"
            }
          >
            {part}
          </span>
        );
      })}
    </>
  );
}

interface QuranFavourite { surah: number; verse: number }

function loadQuranPosition(): { surah: number; verse: number; started?: boolean } | null {
  try {
    const v = JSON.parse(localStorage.getItem('quran-position-v1') || 'null');
    return v && Number.isFinite(v.surah) ? v : null;
  } catch { return null; }
}

function loadQuranFavourites(): QuranFavourite[] {
  try {
    const v = JSON.parse(localStorage.getItem('quran-favourites-v1') || '[]');
    return Array.isArray(v)
      ? v.filter((f) => f && Number.isFinite(f.surah) && Number.isFinite(f.verse))
      : [];
  } catch { return []; }
}

interface QuranWordResult { surah: number; verse: number; snippet: string; rtl: boolean }
const rowNormCache = new WeakMap<object, string[]>();

export default function QuranReader({ onClose, isVisible }: QuranReaderProps) {
  const { t, language } = useTranslation();
  const quranAudio = useQuranAudio();

  // Local UI state for surah selection and display
  // Resume where the reader left off (surah + verse), across refresh/rooms
  const [selectedSurah, setSelectedSurah] = useState<string>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('quran-position-v1') || 'null');
      return v && Number.isFinite(v.surah) && v.surah >= 1 && v.surah <= 114 ? String(v.surah) : "1";
    } catch { return "1"; }
  });
  const [verses, setVerses] = useState<VerseDTO[]>([]);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [showTransliteration, setShowTransliteration] = useState<boolean>(true);
  // Word-by-word data (Arabic / transliteration / English translation)
  // for the selected surah; null while loading or if the fetch failed,
  // in which case the plain verse text below is rendered instead.
  const [verseWords, setVerseWords] = useState<VerseWords[] | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  // Like the hadith books: chapters/topics list first; if a reading
  // position was saved, reopen straight where the reader left off
  // (Go back reaches the topics list).
  const [view, setView] = useState<'topics' | 'reader'>(() => {
    const v = loadQuranPosition();
    return v && (v.started || v.surah > 1 || (v.verse ?? 0) > 0) ? 'reader' : 'topics';
  });
  const [search, setSearch] = useState('');
  const [showFavourites, setShowFavourites] = useState(false);
  const [favourites, setFavourites] = useState<QuranFavourite[]>(loadQuranFavourites);
  const [wordResults, setWordResults] = useState<{ query: string; total: number; rows: QuranWordResult[] } | null>(null);
  const [wordSearching, setWordSearching] = useState(false);
  const [readingVerse, setReadingVerse] = useState<number>(() => loadQuranPosition()?.verse ?? 0);
  const pendingScrollRef = useRef<{ surah: number; verse: number } | null>(
    (() => { const v = loadQuranPosition(); return v && (v.verse ?? 0) > 0 ? { surah: v.surah, verse: v.verse } : null; })()
  );

  const activeRef = useRef<HTMLDivElement | null>(null);

  // Sync selectedSurah with global audio context when widget opens
  useEffect(() => {
    if (isVisible && quranAudio.currentSurah) {
      setSelectedSurah(String(quranAudio.currentSurah));
    }
  }, [isVisible, quranAudio.currentSurah]);

  // Persist reading position: surah whenever it changes, verse on click/play
  useEffect(() => {
    try {
      const prev = JSON.parse(localStorage.getItem('quran-position-v1') || 'null') || {};
      localStorage.setItem('quran-position-v1', JSON.stringify({
        surah: Number(selectedSurah),
        verse: prev.surah === Number(selectedSurah) ? (prev.verse ?? 0) : 0,
        started: prev.started ?? false,
      }));
    } catch { /* ignore */ }
  }, [selectedSurah]);

  // Scroll to the verse left off at / jumped to, once its surah loads
  useEffect(() => {
    const pending = pendingScrollRef.current;
    if (!isVisible || view !== 'reader' || !pending || !verses.length) return;
    if (pending.surah !== Number(selectedSurah) || pending.verse >= verses.length) return;
    pendingScrollRef.current = null;
    document.getElementById(`quran-verse-${pending.verse}`)?.scrollIntoView({ block: 'center' });
  }, [isVisible, view, verses, selectedSurah]);

  // Follow the recitation verse for the header/star/resume position
  useEffect(() => {
    if (quranAudio.isLoaded && quranAudio.currentSurah === Number(selectedSurah)) {
      setReadingVerse(quranAudio.currentVerse);
      try {
        localStorage.setItem('quran-position-v1', JSON.stringify({
          surah: Number(selectedSurah), verse: quranAudio.currentVerse, started: true,
        }));
      } catch { /* ignore */ }
    }
  }, [quranAudio.isLoaded, quranAudio.currentSurah, quranAudio.currentVerse, selectedSurah]);

  // Load verses when surah changes
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);

    // Check cache first
    const cached = loadCachedSurah(selectedSurah, language);
    if (cached && mounted) {
      setVerses(cached);
      setLoading(false);
    }

    // Always fetch fresh data from API
    fetchSurahVerses(selectedSurah, language)
      .then((v) => {
        if (mounted) {
          setVerses(v);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (mounted) {
          setError(e instanceof Error ? e.message : "Failed to load surah");
          setVerses([]);
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [selectedSurah, language]);

  // Load word-by-word data for highlighting (non-fatal if it fails)
  useEffect(() => {
    let mounted = true;
    setVerseWords(null);
    fetchVerseWords(Number(selectedSurah), language)
      .then((w) => {
        if (mounted) setVerseWords(w);
      })
      .catch(() => {
        if (mounted) setVerseWords(null);
      });
    return () => {
      mounted = false;
    };
  }, [selectedSurah, language]);

  // Sync verses with global context
  useEffect(() => {
    if (verses.length > 0 && quranAudio.currentSurah === Number(selectedSurah)) {
      // Context already has these verses
    } else if (verses.length > 0 && quranAudio.currentSurah !== Number(selectedSurah) && quranAudio.isPlaying) {
      // User changed surah while audio playing - do nothing
    }
  }, [verses, selectedSurah, quranAudio]);

  // Auto-scroll to current playing verse
  useEffect(() => {
    if (isVisible && quranAudio.currentSurah === Number(selectedSurah)) {
      activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [quranAudio.currentVerse, quranAudio.currentSurah, selectedSurah, isVisible]);

  // Control functions
  const togglePlay = () => {
    if (!verses.length) return;

    if (quranAudio.isPlaying && quranAudio.currentSurah === Number(selectedSurah)) {
      // Pause current playback
      quranAudio.pause();
    } else if (!quranAudio.isPlaying && quranAudio.currentSurah === Number(selectedSurah)) {
      // Resume current surah
      quranAudio.resume();
    } else {
      // Start new surah playback
      quranAudio.playSurah(Number(selectedSurah), verses, 0);
    }
  };

  const nextVerse = () => {
    quranAudio.nextVerse();
  };

  const prevVerse = () => {
    quranAudio.previousVerse();
  };

  const handleVerseClick = (index: number) => {
    setReadingVerse(index);
    try { localStorage.setItem('quran-position-v1', JSON.stringify({ surah: Number(selectedSurah), verse: index, started: true })); } catch { /* ignore */ }
    if (quranAudio.currentSurah === Number(selectedSurah) && quranAudio.isLoaded) {
      // Seek within the loaded surah and play from that verse
      quranAudio.seekToVerse(index, true);
    } else {
      quranAudio.playSurah(Number(selectedSurah), verses, index);
    }
  };

  // Determine current state for UI
  const isCurrentSurahLoaded = quranAudio.currentSurah === Number(selectedSurah) && quranAudio.isLoaded;
  const isCurrentSurahPlaying = isCurrentSurahLoaded && quranAudio.isPlaying;
  const currentDisplayVerse = isCurrentSurahLoaded ? quranAudio.currentVerse : readingVerse;
  const currentSurahInfo = surahs[Number(selectedSurah) - 1];
  const isFavourite = favourites.some(
    (f) => f.surah === Number(selectedSurah) && f.verse === currentDisplayVerse
  );

  const openAt = (surah: number, verse = 0) => {
    const info = surahs[Math.min(114, Math.max(1, surah)) - 1];
    const v = Math.min(Math.max(0, verse), info.verses - 1);
    try {
      localStorage.setItem('quran-position-v1', JSON.stringify({ surah: info.number, verse: v, started: true }));
    } catch { /* ignore */ }
    pendingScrollRef.current = v > 0 ? { surah: info.number, verse: v } : null;
    setSelectedSurah(String(info.number));
    setReadingVerse(v);
    setShowFavourites(false);
    setView('reader');
  };

  const toggleFavourite = () => {
    const entry = { surah: Number(selectedSurah), verse: currentDisplayVerse };
    const next = isFavourite
      ? favourites.filter((f) => !(f.surah === entry.surah && f.verse === entry.verse))
      : [...favourites, entry];
    setFavourites(next);
    try { localStorage.setItem('quran-favourites-v1', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const query = search.trim().toLowerCase();
  const filteredSurahs = query
    ? surahs.filter((surah) =>
        String(surah.number).startsWith(query) ||
        surah.englishName.toLowerCase().includes(query) ||
        surah.name.includes(search.trim()))
    : surahs;

  const jumpToSearch = () => {
    if (wordResults?.rows.length) { openAt(wordResults.rows[0].surah, wordResults.rows[0].verse - 1); return; }
    const q = search.trim();
    const verseMatch = q.match(/^(\d+)\s*[:.]\s*(\d+)$/);
    if (verseMatch) { openAt(Number(verseMatch[1]), Number(verseMatch[2]) - 1); return; }
    if (/^\d+$/.test(q)) { openAt(Number(q)); return; }
    if (filteredSurahs.length) openAt(filteredSurahs[0].number);
  };

  // Word search: typing a word (not a number / verse ref) finds every
  // verse containing it in Arabic, transliteration or the chosen
  // translation. Debounced; index loads once and is cached.
  useEffect(() => {
    const q = search.trim();
    if (view !== 'topics' || q.length < 3 || /^\d+$/.test(q) || /^\d+\s*[:.]\s*\d+$/.test(q)) {
      setWordResults(null); setWordSearching(false); return;
    }
    let alive = true;
    setWordSearching(true);
    const timer = setTimeout(async () => {
      try {
        const index = await loadQuranSearchIndex(language);
        if (!alive) return;
        const groups = queryGroups(q);
        const rows: QuranWordResult[] = [];
        let total = 0;
        for (const row of index) {
          let norms = rowNormCache.get(row);
          if (!norms) {
            norms = [row.translation, row.transliteration, row.arabic, row.english].map(normalizeForSearch);
            rowNormCache.set(row, norms);
          }
          if (!matchesGroups(norms, groups)) continue;
          total++;
          if (rows.length < SEARCH_RESULT_LIMIT) {
            const fields = [row.translation, row.transliteration, row.arabic, row.english];
            const hit = fields.findIndex((_, i) => matchesGroups([norms[i]], groups));
            const field = fields[hit >= 0 ? hit : 0];
            rows.push({ surah: row.surah, verse: row.verse, snippet: makeSnippet(field, groups), rtl: hit === 2 });
          }
        }
        if (alive) { setWordResults({ query: q, total, rows }); setWordSearching(false); }
      } catch { if (alive) { setWordResults({ query: q, total: 0, rows: [] }); setWordSearching(false); } }
    }, 450);
    return () => { alive = false; clearTimeout(timer); };
  }, [search, language, view]);

  const starButton = (active: boolean, onClick: () => void, label: string) => (
    <Button variant="ghost" size="sm" onClick={onClick} aria-label={label}
      className={active ? 'text-amber-400 hover:text-amber-300' : 'text-muted-foreground hover:text-foreground'}>
      <Star className="w-5 h-5" fill={active ? 'currentColor' : 'none'} />
    </Button>
  );



  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  return (
    <BookWindow storageKey="book-window-quran-v1">
    <Card className="h-full w-full p-3 sm:p-4 space-y-3 sm:space-y-4 bg-card/95 backdrop-blur border border-border overflow-hidden flex flex-col shadow-2xl">
      {view === 'topics' ? (
        <>
          {/* Chapters/topics first, like the hadith books: star
              (favourites) left of search by number/name/verse */}
          <div data-window-drag data-book-chrome="top" className="shrink-0 space-y-3 cursor-grab active:cursor-grabbing select-none">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  {t('quran.title')} <span className="font-arabic font-normal" dir="rtl">القرآن</span>
                </h2>
                <p className="text-sm text-muted-foreground">114 {t('quran.topics.count')}</p>
              </div>
              <Button onClick={onClose} variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              {starButton(showFavourites, () => setShowFavourites((v) => !v), t('quran.favourites'))}
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text" value={search}
                  onChange={(e) => { setSearch(e.target.value); setShowFavourites(false); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') jumpToSearch(); }}
                  placeholder={t('quran.search.word.placeholder')}
                  className="w-full h-10 text-sm border border-border rounded-md bg-background pl-9 pr-3"
                />
              </div>
              <Button variant="outline" size="sm" className="h-10" onClick={jumpToSearch}>{t('hadith.go')}</Button>
            </div>
          </div>

          <div data-book-scroll className="overflow-y-auto flex-1 min-h-0">
            {wordSearching ? (
              <p className="p-4 text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />{t('book.search.searching')}
              </p>
            ) : wordResults ? (
              wordResults.rows.length ? (
                <>
                  {filteredSurahs.filter((surah) => surah.englishName.toLowerCase().includes(query) || surah.name.includes(search.trim())).map((surah) => (
                    <button key={`name-${surah.number}`} onClick={() => openAt(surah.number)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 bg-muted/30">
                      <span className="w-8 text-sm text-muted-foreground shrink-0">{surah.number}</span>
                      <span className="flex-1 text-sm font-medium">{surah.englishName}</span>
                      <span className="text-sm text-muted-foreground font-arabic" dir="rtl">{surah.name}</span>
                    </button>
                  ))}
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    {wordResults.total} {t('book.search.results')}
                    {wordResults.total > wordResults.rows.length && <> · {t('book.search.showing.first')} {wordResults.rows.length}</>}
                  </p>
                  {wordResults.rows.map((r) => (
                    <button key={`${r.surah}-${r.verse}`} onClick={() => openAt(r.surah, r.verse - 1)}
                      className="w-full px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                      <span className="flex items-baseline gap-2">
                        <span className="text-sm font-medium">{surahs[r.surah - 1]?.englishName} {r.surah}:{r.verse}</span>
                        <span className="text-sm text-muted-foreground font-arabic" dir="rtl">{surahs[r.surah - 1]?.name}</span>
                      </span>
                      <span className={`block text-sm text-muted-foreground mt-0.5 ${r.rtl ? 'font-arabic text-right' : ''}`} dir={r.rtl ? 'rtl' : 'auto'}>{r.snippet}</span>
                    </button>
                  ))}
                </>
              ) : filteredSurahs.some((surah) => surah.englishName.toLowerCase().includes(query) || surah.name.includes(search.trim())) ? (
                filteredSurahs.filter((surah) => surah.englishName.toLowerCase().includes(query) || surah.name.includes(search.trim())).map((surah, i) => (
                  <button key={surah.number} onClick={() => openAt(surah.number)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 ${i % 2 ? 'bg-muted/30' : ''}`}>
                    <span className="w-8 text-sm text-muted-foreground shrink-0">{surah.number}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{surah.englishName}</span>
                      <span className="block text-sm text-muted-foreground font-arabic truncate" dir="rtl">{surah.name}</span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{surah.verses} {t('quran.verses.count')}</span>
                  </button>
                ))
              ) : (
                <p className="p-4 text-sm text-muted-foreground">{t('book.search.none')} “{wordResults.query}”</p>
              )
            ) : showFavourites ? (
              favourites.length ? favourites.map((f) => (
                <button key={`${f.surah}-${f.verse}`} onClick={() => openAt(f.surah, f.verse)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                  <Star className="w-4 h-4 text-amber-400 shrink-0" fill="currentColor" />
                  <span className="flex-1 text-sm">
                    {surahs[f.surah - 1]?.englishName} {f.surah}:{f.verse + 1}
                  </span>
                  <span className="text-sm text-muted-foreground font-arabic" dir="rtl">{surahs[f.surah - 1]?.name}</span>
                </button>
              )) : (
                <p className="p-4 text-sm text-muted-foreground">{t('quran.favourites.empty')}</p>
              )
            ) : filteredSurahs.map((surah, i) => (
              <button key={surah.number} onClick={() => openAt(surah.number)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 ${i % 2 ? 'bg-muted/30' : ''}`}>
                <span className="w-8 text-sm text-muted-foreground shrink-0">{surah.number}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{surah.englishName}</span>
                  <span className="block text-sm text-muted-foreground font-arabic truncate" dir="rtl">{surah.name}</span>
                </span>
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                  {surah.verses} {t('quran.verses.count')}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
      <div data-window-drag data-book-chrome="top" className="flex flex-col gap-2 cursor-grab active:cursor-grabbing select-none shrink-0">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setView('topics')}
            className="text-muted-foreground hover:text-foreground shrink-0">
            <ArrowLeft className="w-4 h-4 mr-1" />
            <span className="hidden sm:inline">{t('hadith.go.back')}</span>
          </Button>
          <div className="flex-1 text-center min-w-0">
            <h2 className="text-lg font-bold text-foreground truncate">{t('quran.title')}</h2>
            <p className="text-sm text-muted-foreground truncate">
              {currentSurahInfo?.number}. {currentSurahInfo?.englishName}
              {currentSurahInfo && <> · <span className="font-arabic" dir="rtl">{currentSurahInfo.name}</span></>}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('player.verse')} {currentDisplayVerse + 1} / {verses.length || currentSurahInfo?.verses}
            </p>
          </div>
          {starButton(isFavourite, toggleFavourite, t('quran.favourite.toggle'))}
          <Button onClick={onClose} variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground shrink-0">
            <X className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
        <Select value={selectedSurah} onValueChange={(v) => { setSelectedSurah(v); setReadingVerse(0); pendingScrollRef.current = null; }}>
          <SelectTrigger className="w-[240px] max-w-full min-w-[140px] flex-1">
            <SelectValue placeholder={t('quran.select.surah.placeholder')} />
          </SelectTrigger>
          <SelectContent className="max-h-60">
            {surahs.map((s) => (
              <SelectItem key={s.number} value={String(s.number)}>
                {s.number}. {s.englishName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <LanguageSelector compact />

        <Select
          value={String(quranAudio.reciterId)}
          onValueChange={(v) => quranAudio.setReciter(Number(v))}
        >
          <SelectTrigger className="w-[200px] max-w-full min-w-[140px] flex-1" title={t('quran.reciter')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECITERS.map((r) => (
              <SelectItem key={r.id} value={String(r.id)}>
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2 sm:gap-2 gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={prevVerse}
            disabled={currentDisplayVerse === 0 || !verses.length || !isCurrentSurahLoaded}
            className="h-10 w-10 sm:h-9 sm:w-9"
          >
            <SkipBack className="h-5 w-5 sm:h-4 sm:w-4" />
          </Button>
          <Button
            variant="default"
            size="icon"
            onClick={togglePlay}
            disabled={!verses.length || loading || quranAudio.isLoading}
            className="h-12 w-12 sm:h-9 sm:w-9"
          >
            {quranAudio.isLoading && isCurrentSurahLoaded ? (
              <Loader2 className="h-6 w-6 animate-spin sm:h-4 sm:w-4" />
            ) : isCurrentSurahPlaying ? (
              <Pause className="h-6 w-6 sm:h-4 sm:w-4" />
            ) : (
              <Play className="h-6 w-6 sm:h-4 sm:w-4" />
            )}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={nextVerse}
            disabled={!verses.length || currentDisplayVerse === verses.length - 1 || !isCurrentSurahLoaded}
            className="h-10 w-10 sm:h-9 sm:w-9"
          >
            <SkipForward className="h-5 w-5 sm:h-4 sm:w-4" />
          </Button>

        </div>
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground">{t('quran.loading')}</div>}
      {error && <div className="text-sm text-red-500">{t('quran.error')}: {error}</div>}
      {quranAudio.error && isCurrentSurahLoaded && (
        <div className="text-sm text-red-500">{t('quran.error')}: {quranAudio.error}</div>
      )}

      <div data-book-scroll className="flex-1 min-h-0 overflow-y-auto space-y-3">
        {verses.map((v, idx) => {
          const active = idx === currentDisplayVerse && isCurrentSurahLoaded;
          const words = verseWords?.[idx]?.words;
          const wordClass = (position: number) =>
            active && quranAudio.currentWord === position
              ? "bg-accent text-accent-foreground rounded px-0.5 transition-colors"
              : "rounded px-0.5 transition-colors";
          return (
            <div
              key={idx}
              id={`quran-verse-${idx}`}
              ref={idx === currentDisplayVerse ? activeRef : null}
              onClick={() => handleVerseClick(idx)}
              className={`p-3 rounded transition cursor-pointer ${active ? "bg-accent/20 ring-1 ring-accent" : "hover:bg-muted/40"
                }`}
            >
              <p dir="rtl" className="text-right text-xl leading-relaxed">
                {words
                  ? words.map((w) => (
                      <span key={w.position} className={wordClass(w.position)}>
                        {w.arabic}{" "}
                      </span>
                    ))
                  : v.arabic}
              </p>
              {showTransliteration && (words || v.transliteration) && (
                <div className="mt-3 pt-2 border-t border-border/30">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground/60 mb-1">
                    {t('quran.transliteration.section')}
                  </p>
                  <p className="text-sm text-blue-600 dark:text-blue-400 italic font-medium">
                    {words
                      ? words.map((w) => (
                          <span key={w.position} className={wordClass(w.position)}>
                            {w.transliteration}{" "}
                          </span>
                        ))
                      : v.transliteration}
                  </p>
                </div>
              )}
              {showTranslation && (
                <div className="mt-3 pt-2 border-t border-border/30">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground/60 mb-1">
                    {t('quran.translation.section')}
                  </p>
                  {words && WORD_GLOSS_LANGUAGES[language] && (
                    <p dir="auto" className="text-sm font-medium">
                      {words.map((w) => (
                        <span key={w.position} className={wordClass(w.position)}>
                          {w.translation}{" "}
                        </span>
                      ))}
                    </p>
                  )}
                  <p
                    dir="auto"
                    className="text-base leading-relaxed text-foreground"
                  >
                    <HighlightedTranslation
                      text={v.translation}
                      arabicWordCount={
                        words?.length ??
                        v.arabic.split(/\s+/).filter(Boolean).length
                      }
                      glossTexts={words?.map((w) => w.translation)}
                      currentWord={quranAudio.currentWord}
                      // Languages with a word-by-word gloss already
                      // highlight the exact word in the gloss above —
                      // highlighting the official translation too
                      // showed two selections at once. Other languages
                      // have no gloss, so their single weighted-phrase
                      // highlight stays.
                      active={active && !(words && WORD_GLOSS_LANGUAGES[language])}
                    />
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    {getLanguage(language).name} · {getLanguage(language).translator}
                  </p>
                </div>
              )}
            </div>
          );
        })}
        {!loading && !verses.length && !error && (
          <div className="text-sm text-muted-foreground">{t('quran.no.verses')}</div>
        )}
      </div>

      <div data-window-drag data-book-chrome="bottom" className="flex flex-col gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Switch checked={showTransliteration} onCheckedChange={setShowTransliteration} />
            <span className="text-sm">{t('quran.show.transliteration.label')}</span>
          </div>
          {showTransliteration && (
            <p className="text-xs text-muted-foreground/70 ml-9">
              {t('quran.transliteration.info')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={showTranslation} onCheckedChange={setShowTranslation} />
          <span className="text-sm">{t('quran.show.translation.label')}</span>
        </div>
      </div>
        </>
      )}
    </Card>
    </BookWindow>
  );
}
