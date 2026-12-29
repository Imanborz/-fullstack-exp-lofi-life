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
import { fetchSurahVerses, loadCachedSurah, VerseDTO } from "@/lib/quranApi";
import { fetchVerseWords, RECITERS, VerseWords } from "@/lib/quranRecitation";
import { LanguageSelector } from "./LanguageSelector";
import { BookWindow } from "./BookWindow";
import { getLanguage } from "@/lib/languages";
import { Loader2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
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
 * follows the recitation. There is no official word-alignment data for
 * verse translations (only English has true word-by-word data, shown
 * separately above), so the current Arabic word position is mapped
 * proportionally onto the translation's word tokens: Arabic word k of N
 * highlights the token(s) at roughly k/N through the translation.
 * This is approximate — word order differs between languages — but it
 * moves in sync and gives readers a place to follow. The translation
 * text itself is the untouched official translation.
 */
function HighlightedTranslation({
  text,
  arabicWordCount,
  currentWord,
  active,
}: {
  text: string;
  arabicWordCount: number;
  currentWord: number | null;
  active: boolean;
}) {
  // Split keeping whitespace so punctuation/spacing render unchanged.
  const parts = text.split(/(\s+)/);
  const tokenCount = parts.filter((p) => p.trim().length > 0).length;

  let highlightStart = -1;
  let highlightEnd = -1; // inclusive token indices
  if (active && currentWord !== null && arabicWordCount > 0 && tokenCount > 0) {
    const wordPos = Math.min(Math.max(currentWord, 1), arabicWordCount);
    // Window of 1–3 tokens, sized by how many translation tokens each
    // Arabic word accounts for, so movement is smooth and visible.
    const windowSize = Math.min(
      3,
      Math.max(1, Math.round(tokenCount / arabicWordCount))
    );
    const center = Math.floor(((wordPos - 0.5) / arabicWordCount) * tokenCount);
    highlightStart = Math.min(
      Math.max(center - Math.floor(windowSize / 2), 0),
      Math.max(tokenCount - windowSize, 0)
    );
    highlightEnd = Math.min(highlightStart + windowSize - 1, tokenCount - 1);
    // Last Arabic word: make sure the highlight reaches the final token.
    if (wordPos === arabicWordCount) {
      highlightEnd = tokenCount - 1;
      highlightStart = Math.min(highlightStart, highlightEnd);
    }
  }

  let tokenIndex = -1;
  return (
    <>
      {parts.map((part, i) => {
        if (!part.trim()) return <span key={i}>{part}</span>;
        tokenIndex += 1;
        const highlighted =
          tokenIndex >= highlightStart && tokenIndex <= highlightEnd;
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
      }));
    } catch { /* ignore */ }
  }, [selectedSurah]);

  // On open, scroll back to the verse left off at (when not playing)
  const restoredRef = useRef(false);
  useEffect(() => {
    if (!isVisible) { restoredRef.current = false; return; }
    if (restoredRef.current || !verses.length || quranAudio.isPlaying) return;
    try {
      const v = JSON.parse(localStorage.getItem('quran-position-v1') || 'null');
      if (v && v.surah === Number(selectedSurah) && v.verse > 0) {
        restoredRef.current = true;
        document.getElementById(`quran-verse-${v.verse}`)?.scrollIntoView({ block: 'center' });
      }
    } catch { /* ignore */ }
  }, [isVisible, verses, selectedSurah, quranAudio.isPlaying]);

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
    fetchVerseWords(Number(selectedSurah))
      .then((w) => {
        if (mounted) setVerseWords(w);
      })
      .catch(() => {
        if (mounted) setVerseWords(null);
      });
    return () => {
      mounted = false;
    };
  }, [selectedSurah]);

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
    try { localStorage.setItem('quran-position-v1', JSON.stringify({ surah: Number(selectedSurah), verse: index })); } catch { /* ignore */ }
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
  const currentDisplayVerse = isCurrentSurahLoaded ? quranAudio.currentVerse : 0;



  if (!isVisible) return null;

  return (
    <BookWindow storageKey="book-window-quran-v1">
    <Card className="h-full w-full p-3 sm:p-4 space-y-3 sm:space-y-4 bg-card/95 backdrop-blur border border-border overflow-hidden flex flex-col shadow-2xl">
      <div data-window-drag className="flex items-center justify-between gap-2 flex-wrap cursor-grab active:cursor-grabbing select-none shrink-0">
        <Select value={selectedSurah} onValueChange={setSelectedSurah}>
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

          <Button variant="ghost" size="icon" onClick={onClose} title={t('quran.close')} className="h-10 w-10 sm:h-9 sm:w-9">
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </Button>
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground">{t('quran.loading')}</div>}
      {error && <div className="text-sm text-red-500">{t('quran.error')}: {error}</div>}
      {quranAudio.error && isCurrentSurahLoaded && (
        <div className="text-sm text-red-500">{t('quran.error')}: {quranAudio.error}</div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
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
                  {words && language === 'en' && (
                    <p className="text-sm font-medium">
                      {words.map((w) => (
                        <span key={w.position} className={wordClass(w.position)}>
                          {w.translation}{" "}
                        </span>
                      ))}
                    </p>
                  )}
                  <p
                    dir="auto"
                    className={`text-base leading-relaxed text-foreground rounded px-1 -mx-1 transition-colors ${
                      active ? "bg-accent/10 font-medium" : ""
                    }`}
                  >
                    <HighlightedTranslation
                      text={v.translation}
                      arabicWordCount={
                        words?.length ??
                        v.arabic.split(/\s+/).filter(Boolean).length
                      }
                      currentWord={quranAudio.currentWord}
                      active={active}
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

      <div className="flex flex-col gap-2 shrink-0">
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
    </Card>
    </BookWindow>
  );
}
