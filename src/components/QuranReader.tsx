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
import { BookNightModeToggle, BookOptionsDrawer, BookTextSizeControl, BookUiSizeControl, BookWindow, BookWindowToggleButton, loadBookFontScale } from "./BookWindow";
import { getLanguage, isRtlLanguage } from "@/lib/languages";
import { useDhikrPoints } from "@/lib/dhikrPoints";
import { ArrowLeft, Loader2, Pause, Play, Repeat, Search, SkipBack, SkipForward, Star, X } from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";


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

function loadFavouriteSurahs(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem('quran-favourite-surahs-v1') || '[]');
    return Array.isArray(v) ? v.filter((n) => Number.isFinite(n) && n >= 1 && n <= 114) : [];
  } catch { return []; }
}

interface QuranWordResult { surah: number; verse: number; snippet: string; rtl: boolean }
const rowNormCache = new WeakMap<object, string[]>();

export default function QuranReader({ onClose, isVisible }: QuranReaderProps) {
  const { t, language } = useTranslation();
  const dhikrPoints = useDhikrPoints();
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
  const [favouriteSurahs, setFavouriteSurahs] = useState<number[]>(loadFavouriteSurahs);
  const [wordResults, setWordResults] = useState<{ query: string; total: number; rows: QuranWordResult[] } | null>(null);
  const [wordSearching, setWordSearching] = useState(false);
  const [readingVerse, setReadingVerse] = useState<number>(() => loadQuranPosition()?.verse ?? 0);
  // PC-only verse-number box beside the chapter selector: shows
  // "current/total" (e.g. 1/7); clicking it lets the reader type
  // a verse number and jump straight there. Null = not editing.
  const [verseEditing, setVerseEditing] = useState<string | null>(null);
  const verseCancelRef = useRef(false);
  // Manual text size, shared by every book: 80%-300% in 10% steps,
  // multiplies Arabic, transliteration, translation/gloss and the
  // surah list together (CSS --quran-font-scale), remembered across
  // reopen/refresh. Default 100% on every device, phones included.
  const [fontScale, setFontScale] = useState<number>(loadBookFontScale);
  const changeFontScale = (next: number) => {
    const v = Math.min(3, Math.max(0.8, Math.round(next * 10) / 10));
    setFontScale(v);
    try { localStorage.setItem('book-font-scale-v1', String(v)); } catch { /* ignore */ }
  };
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
  const isFavouriteSurah = favouriteSurahs.includes(Number(selectedSurah));
  const isVerseFavourite = (verse: number) => favourites.some(
    (f) => f.surah === Number(selectedSurah) && f.verse === verse
  );

  const totalVerses = verses.length || currentSurahInfo?.verses || 0;
  const commitVerseJump = () => {
    if (verseCancelRef.current) { verseCancelRef.current = false; setVerseEditing(null); return; }
    if (verseEditing === null) return;
    const typed = Number.parseInt(verseEditing, 10);
    setVerseEditing(null);
    if (!Number.isFinite(typed) || totalVerses < 1) return;
    const index = Math.min(totalVerses, Math.max(1, typed)) - 1;
    setReadingVerse(index);
    try {
      localStorage.setItem('quran-position-v1', JSON.stringify({
        surah: Number(selectedSurah), verse: index, started: true,
      }));
    } catch { /* ignore */ }
    pendingScrollRef.current = { surah: Number(selectedSurah), verse: index };
    // If this surah's recitation is loaded, move it too (keeping
    // play/pause as it was) so the box doesn't snap back; jumping
    // never starts playback by itself.
    if (isCurrentSurahLoaded) quranAudio.seekToVerse(index, quranAudio.isPlaying);
    requestAnimationFrame(() => {
      document.getElementById(`quran-verse-${index}`)?.scrollIntoView({ block: 'center' });
    });
  };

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

  const toggleVerseFavourite = (verse: number) => {
    const entry = { surah: Number(selectedSurah), verse };
    const next = isVerseFavourite(verse)
      ? favourites.filter((f) => !(f.surah === entry.surah && f.verse === entry.verse))
      : [...favourites, entry];
    setFavourites(next);
    try { localStorage.setItem('quran-favourites-v1', JSON.stringify(next)); } catch { /* ignore */ }
  };
  const isVerseLooping = (verse: number) =>
    quranAudio.loopVerse?.surah === Number(selectedSurah) &&
    quranAudio.loopVerse?.verseIndex === verse;
  // Loop button beside each verse star: repeats that verse until
  // pressed again. Pressing it starts that verse playing; pressing
  // again only stops the repeating, playback carries on naturally.
  const toggleVerseLoop = (verse: number) => {
    if (isVerseLooping(verse)) {
      quranAudio.setLoopVerse(null);
      return;
    }
    quranAudio.setLoopVerse({ surah: Number(selectedSurah), verseIndex: verse });
    setReadingVerse(verse);
    if (isCurrentSurahLoaded) {
      quranAudio.seekToVerse(verse, true);
    } else if (verses.length) {
      quranAudio.playSurah(Number(selectedSurah), verses, verse);
    }
  };
  const toggleFavouriteSurah = () => {
    const surah = Number(selectedSurah);
    const next = isFavouriteSurah
      ? favouriteSurahs.filter((n) => n !== surah)
      : [...favouriteSurahs, surah];
    setFavouriteSurahs(next);
    try { localStorage.setItem('quran-favourite-surahs-v1', JSON.stringify(next)); } catch { /* ignore */ }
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
            rows.push({ surah: row.surah, verse: row.verse, snippet: makeSnippet(field, groups), rtl: hit === 2 || (hit === 0 && isRtlLanguage(language)) });
          }
        }
        if (alive) { setWordResults({ query: q, total, rows }); setWordSearching(false); }
      } catch { if (alive) { setWordResults({ query: q, total: 0, rows: [] }); setWordSearching(false); } }
    }, 450);
    return () => { alive = false; clearTimeout(timer); };
  }, [search, language, view]);

  // Exactly like the verse/hadith stars: plain bordered box button,
  // big visible outline star, filled amber when active. (The old
  // ghost Button rendered a tiny muted star that looked invisible.)
  const starButton = (active: boolean, onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={active} title={label}
      className={`quran-verse-star book-star-btn shrink-0 ${active ? 'text-amber-400' : 'text-foreground'}`}>
      <Star fill={active ? 'currentColor' : 'none'} />
    </button>
  );



  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  return (
    <BookWindow
      storageKey="book-window-quran-v1"
      className="quran-book-window"
      responsiveFull
      style={{ ['--quran-font-scale' as string]: fontScale } as CSSProperties}
    >
    <Card className="quran-inner h-full w-full p-3 sm:p-4 space-y-3 sm:space-y-4 bg-card/95 backdrop-blur border border-border overflow-hidden flex flex-col shadow-2xl">
      {view === 'topics' ? (
        <>
          {/* Chapters/topics first, like the hadith books: star
              (favourites) left of search by number/name/verse */}
          <div data-window-drag data-book-chrome="top" className="quran-top shrink-0 space-y-3 cursor-grab active:cursor-grabbing select-none">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  {t('quran.title')} <span className="font-arabic font-normal" dir="rtl">القرآن</span>
                </h2>
                <p className="text-sm text-muted-foreground">114 {t('quran.topics.count')}</p>
              </div>
              <BookWindowToggleButton />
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

          <div data-book-scroll className="quran-list-scroll overflow-y-auto flex-1 min-h-0">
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
                      <span className="book-list-name flex-1 font-medium">{surah.englishName}</span>
                      <span className="book-list-arabic text-muted-foreground" dir="rtl">{surah.name}</span>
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
                        <span className="book-list-name font-medium">{surahs[r.surah - 1]?.englishName} {r.surah}:{r.verse}</span>
                        <span className="book-list-arabic text-muted-foreground" dir="rtl">{surahs[r.surah - 1]?.name}</span>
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
                      <span className="book-list-name block font-medium truncate">{surah.englishName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{surah.verses} {t('quran.verses.count')}</span>
                    </span>
                    <span className="book-list-arabic shrink-0 text-muted-foreground" dir="rtl">{surah.name}</span>
                  </button>
                ))
              ) : (
                <p className="p-4 text-sm text-muted-foreground">{t('book.search.none')} “{wordResults.query}”</p>
              )
            ) : showFavourites ? (
              (favouriteSurahs.length || favourites.length) ? (<>
              {favouriteSurahs.map((n) => (
                <button key={`surah-${n}`} onClick={() => openAt(n)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 bg-muted/30">
                  <Star className="w-5 h-5 text-amber-400 shrink-0" fill="currentColor" />
                  <span className="flex-1 text-sm font-medium">
                    {n}. {surahs[n - 1]?.englishName}
                    <span className="block text-xs font-normal text-muted-foreground">{surahs[n - 1]?.verses} {t('quran.verses.count')}</span>
                  </span>
                  <span className="book-list-arabic text-muted-foreground" dir="rtl">{surahs[n - 1]?.name}</span>
                </button>
              ))}
              {favourites.map((f) => (
                <button key={`${f.surah}-${f.verse}`} onClick={() => openAt(f.surah, f.verse)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60">
                  <Star className="w-4 h-4 text-amber-400 shrink-0" fill="currentColor" />
                  <span className="flex-1 text-sm">
                    {surahs[f.surah - 1]?.englishName} {f.surah}:{f.verse + 1}
                  </span>
                  <span className="book-list-arabic text-muted-foreground" dir="rtl">{surahs[f.surah - 1]?.name}</span>
                </button>
              ))}
              </>) : (
                <p className="p-4 text-sm text-muted-foreground">{t('quran.favourites.empty')}</p>
              )
            ) : (
              <div className="quran-surah-grid">
                {filteredSurahs.map((surah, i) => (
                  <button key={surah.number} onClick={() => openAt(surah.number)}
                    className={`quran-surah-row w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left hover:bg-muted/60 ${i % 2 ? 'bg-muted/30' : ''}`}>
                    <span className="w-8 text-sm text-muted-foreground shrink-0">{surah.number}</span>
                    <span className="flex-1 min-w-0">
                      <span className="book-list-name block font-medium truncate">{surah.englishName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{surah.verses} {t('quran.verses.count')}</span>
                    </span>
                    <span className="book-list-arabic shrink-0 text-muted-foreground" dir="rtl">{surah.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
      <div data-window-drag data-book-chrome="top" className="quran-top flex flex-col gap-2 cursor-grab active:cursor-grabbing select-none shrink-0">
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
          {starButton(isFavouriteSurah, toggleFavouriteSurah, t('quran.favourite.surah.toggle'))}
          <BookWindowToggleButton />
        </div>
        <div className="quran-controls-row flex items-center justify-between gap-2 flex-wrap">
        {/* Chapter selector cut to 2/3 of its slot, with the
            verse-number box (1/7) in the remaining 1/3 after a
            small gap — PC only (CSS hides the box and restores
            the full-width selector on phone/touch). */}
        <div className="quran-chapter-verse">
          <Select value={selectedSurah} onValueChange={(v) => { setSelectedSurah(v); setReadingVerse(0); setVerseEditing(null); pendingScrollRef.current = null; }}>
            <SelectTrigger className="quran-chapter-select">
              <SelectValue placeholder={t('quran.select.surah.placeholder')} />
            </SelectTrigger>
            <SelectContent className="book-select-content" align="start" collisionPadding={6} sideOffset={6}>
              {surahs.map((s) => (
                <SelectItem key={s.number} value={String(s.number)} className="book-select-item">
                  {s.number}. {s.englishName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9/]*"
            aria-label={t('quran.verse.go.to')}
            title={t('quran.verse.go.to')}
            data-no-window-drag
            className="quran-verse-jump"
            value={verseEditing ?? `${currentDisplayVerse + 1}/${totalVerses}`}
            onFocus={(e) => { verseCancelRef.current = false; setVerseEditing(String(currentDisplayVerse + 1)); requestAnimationFrame(() => e.target.select()); }}
            onChange={(e) => setVerseEditing(e.target.value.replace(/[^0-9/]/g, '').slice(0, 7))}
            onBlur={commitVerseJump}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') { verseCancelRef.current = true; e.currentTarget.blur(); }
            }}
          />
        </div>

        <LanguageSelector compact />

        <Select
          value={String(quranAudio.reciterId)}
          onValueChange={(v) => quranAudio.setReciter(Number(v))}
        >
          <SelectTrigger className="w-[200px] max-w-full min-w-[140px] flex-1" title={t('quran.reciter')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="book-select-content" align="end" collisionPadding={6} sideOffset={6}>
            {RECITERS.map((r) => (
              <SelectItem key={r.id} value={String(r.id)} className="book-select-item">
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground">{t('quran.loading')}</div>}
      {error && <div className="text-sm text-red-500">{t('quran.error')}: {error}</div>}
      {quranAudio.error && isCurrentSurahLoaded && (
        <div className="text-sm text-red-500">{t('quran.error')}: {quranAudio.error}</div>
      )}

      <div data-book-scroll className="quran-verse-scroll flex-1 min-h-0 overflow-y-auto space-y-3">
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
              className={`quran-verse p-3 rounded transition cursor-pointer ${active ? "bg-accent/20 ring-1 ring-accent" : "hover:bg-muted/40"
                }`}
            >
              <div className="quran-verse-head">
                <span className="quran-verse-number">{idx + 1}</span>
                <div className="quran-verse-actions">
                  <button type="button"
                    aria-label={t('quran.favourite.toggle')}
                    aria-pressed={isVerseFavourite(idx)}
                    title={t('quran.favourite.toggle')}
                    onClick={(e) => { e.stopPropagation(); toggleVerseFavourite(idx); }}
                    className={`quran-verse-star ${isVerseFavourite(idx) ? 'text-amber-400' : 'text-muted-foreground'}`}>
                    <Star fill={isVerseFavourite(idx) ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button"
                    aria-label={t(isVerseLooping(idx) ? 'quran.loop.verse.off' : 'quran.loop.verse.on')}
                    aria-pressed={isVerseLooping(idx)}
                    title={t(isVerseLooping(idx) ? 'quran.loop.verse.off' : 'quran.loop.verse.on')}
                    onClick={(e) => { e.stopPropagation(); toggleVerseLoop(idx); }}
                    className="quran-verse-star quran-verse-loop text-muted-foreground">
                    <Repeat />
                  </button>
                </div>
              </div>
              <p dir="rtl" className="book-arabic-text text-right">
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
                  <p dir="ltr" className="book-transliteration-text text-left book-transliteration italic font-medium">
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
              {showTranslation && (() => {
                // Exact-gloss languages (English, Turkish, Bengali,
                // Hindi, Indonesian, Persian, Urdu, Tamil, Thai): on
                // the current verse the highlighted word-by-word gloss
                // REPLACES the full translation — showing both was a
                // duplicate. Other verses, and every language without
                // an exact gloss, show ONLY the normal full
                // translation. Ingush gloss is its only translation,
                // so it stays on every verse. Words whose gloss fell
                // back to another language (partial Tamil/Thai) show
                // a placeholder, never English fragments.
                const showGloss =
                  language !== 'inh' &&
                  !!words &&
                  !!WORD_GLOSS_LANGUAGES[language] &&
                  idx === currentDisplayVerse;
                return (
                <div className="mt-3 pt-2 border-t border-border/30">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground/60 mb-1">
                    {showGloss ? t('quran.gloss.section') : t('quran.translation.section')}
                  </p>
                  {language === 'inh' ? (
                    words && (
                      <p dir="ltr" className="book-gloss-text font-medium">
                        {words.map((w) => (
                          <span key={w.position} className={wordClass(w.position)}>
                            {w.translation || (
                              <span className="text-muted-foreground/50">—</span>
                            )}{" "}
                          </span>
                        ))}
                      </p>
                    )
                  ) : showGloss ? (
                    <p
                      dir={isRtlLanguage(language) ? "rtl" : "ltr"}
                      className={`book-gloss-text font-medium ${
                        isRtlLanguage(language) ? "text-right" : "text-left"
                      }`}
                    >
                      {words!.map((w) => (
                        <span key={w.position} className={wordClass(w.position)}>
                          {w.translation &&
                          w.glossLanguage === WORD_GLOSS_LANGUAGES[language] ? (
                            w.translation
                          ) : (
                            <span className="text-muted-foreground/50">—</span>
                          )}{" "}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p
                      dir={isRtlLanguage(language) ? "rtl" : "ltr"}
                      className={`book-translation-text text-foreground rounded px-1 -mx-1 transition-colors ${
                        isRtlLanguage(language) ? "text-right" : "text-left"
                      } ${active && quranAudio.isPlaying ? "bg-accent/25" : ""}`}
                    >
                      {v.translation}
                    </p>
                  )}
                  {!showGloss && (
                    <p
                      dir={isRtlLanguage(language) ? "rtl" : "ltr"}
                      className={`text-xs text-muted-foreground/70 mt-1 ${
                        isRtlLanguage(language) ? "text-right" : ""
                      }`}
                    >
                      {getLanguage(language).name} · {getLanguage(language).translator}
                    </p>
                  )}
                </div>
                );
              })()}
            </div>
          );
        })}
        {!loading && !verses.length && !error && (
          <div className="text-sm text-muted-foreground">{t('quran.no.verses')}</div>
        )}
      </div>

        </>
      )}

      {/* Fixed bottom bar, like a Qur'an app: options row, then
          brightness (left) | big prev/play/next (centre) |
          loop + close (right). Closing never stops the recitation:
          playback is global and continues in the mini-player. */}
      <div data-book-chrome="bottom" className="quran-bottom-bar shrink-0 select-none">
        <BookOptionsDrawer>
        <div className={`quran-options-row flex flex-wrap items-center gap-x-5 gap-y-2${view === 'reader' ? ' quran-options-row-reader' : ''}`}>
          {view === 'topics' && <BookNightModeToggle className="quran-round-btn" />}
          <BookTextSizeControl scale={fontScale} onChange={changeFontScale} />
          {view === 'reader' && (
          <div className="quran-toggle-group quran-show-toggle quran-transliteration-toggle flex items-center gap-2"
            onClick={(e) => { if (!(e.target as HTMLElement).closest('[role="switch"]')) setShowTransliteration(!showTransliteration); }}>
            <Switch checked={showTransliteration} onCheckedChange={setShowTransliteration}
              aria-label={t('quran.show.transliteration.label')} title={t('quran.show.transliteration.label')} />
            <span className="text-sm">{t('quran.transliteration.section')}</span>
          </div>
          )}
          <BookUiSizeControl />
          {view === 'reader' && (
          <div className="quran-toggle-group quran-show-toggle quran-translation-toggle flex items-center gap-2"
            onClick={(e) => { if (!(e.target as HTMLElement).closest('[role="switch"]')) setShowTranslation(!showTranslation); }}>
            <Switch checked={showTranslation} onCheckedChange={setShowTranslation}
              aria-label={t('quran.show.translation.label')} title={t('quran.show.translation.label')} />
            <span className="text-sm">{t('quran.translation.section')}</span>
          </div>
          )}
          {view === 'topics' && (
            <Button variant="outline" size="icon" onClick={onClose}
              aria-label={t('quran.close')} title={t('quran.close')}
              className="quran-round-btn"><X /></Button>
          )}
        </div>
        </BookOptionsDrawer>
        {view === 'reader' && (
        <div className="quran-playback-bar">
          <BookNightModeToggle className="quran-round-btn" />
          <div className="quran-playback-centre">
            <Button variant="outline" size="icon" onClick={prevVerse}
              disabled={currentDisplayVerse === 0 || !verses.length || !isCurrentSurahLoaded}
              aria-label={t('player.previous.verse')} title={t('player.previous.verse')}
              className="quran-round-btn quran-step-btn">
              <SkipBack />
            </Button>
            <Button variant="default" size="icon" onClick={togglePlay}
              disabled={!verses.length || loading || quranAudio.isLoading}
              aria-label={t(isCurrentSurahPlaying ? 'player.pause' : 'player.play')}
              title={t(isCurrentSurahPlaying ? 'player.pause' : 'player.play')}
              className="quran-round-btn quran-play-btn">
              {quranAudio.isLoading && isCurrentSurahLoaded
                ? <Loader2 className="animate-spin" />
                : isCurrentSurahPlaying ? <Pause /> : <Play />}
            </Button>
            <Button variant="outline" size="icon" onClick={nextVerse}
              disabled={!verses.length || currentDisplayVerse === verses.length - 1 || !isCurrentSurahLoaded}
              aria-label={t('player.next.verse')} title={t('player.next.verse')}
              className="quran-round-btn quran-step-btn">
              <SkipForward />
            </Button>
          </div>
          <div className="quran-playback-right">
            <Button variant={quranAudio.loopSurah ? 'default' : 'outline'} size="icon"
              onClick={quranAudio.toggleLoopSurah}
              aria-pressed={quranAudio.loopSurah}
              aria-label={t(quranAudio.loopSurah ? 'quran.loop.surah.off' : 'quran.loop.surah.on')}
              title={t(quranAudio.loopSurah ? 'quran.loop.surah.off' : 'quran.loop.surah.on')}
              className="quran-round-btn quran-loop-btn">
              <Repeat />
            </Button>
            {/* Total dhikr points, between loop and close: +2 per
                verse listened to, +1 per dhikr counted. */}
            <span aria-label={t('game.sirat.dhikr.total')} title={t('game.sirat.dhikr.total')}
              className="flex items-center justify-center text-sm font-black tabular-nums">
              {dhikrPoints}
            </span>
            <Button variant="outline" size="icon" onClick={onClose}
              aria-label={t('quran.close')} title={t('quran.close')}
              className="quran-round-btn">
              <X />
            </Button>
          </div>
        </div>
        )}
      </div>
    </Card>
    </BookWindow>
  );
}
