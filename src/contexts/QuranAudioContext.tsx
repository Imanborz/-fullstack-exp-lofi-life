// src/contexts/QuranAudioContext.tsx
// Global Qur'an recitation player.
//
// Mounted once in main.tsx above <App/>, so playback keeps going when the
// reader is closed, the user goes back to the room selector, or changes
// rooms. One <audio> element plays the whole surah (Quran.com API v4
// chapter recitations); the current verse and word are derived from
// audio.currentTime against the word timing segments, which drives the
// word-by-word highlighting in the reader.
//
// Reciters: Mishary Rashid Alafasy (id 7, default) and Abdul Basit
// Abdul Samad Murattal (id 2). Switching reciter reloads the same surah
// and continues from the same verse, preserving playing/paused state.
import { VerseDTO } from "@/lib/quranApi";
import {
  ChapterRecitation,
  fetchChapterRecitation,
  loadSavedReciterId,
  locateInTimings,
  saveReciterId,
  SURAH_ENGLISH_NAMES,
} from "@/lib/quranRecitation";
import { perceptualGain } from '@/lib/volumeCurve';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

interface QuranAudioContextType {
  currentSurah: number | null;
  currentSurahName: string | null;
  /** 0-based index of the verse currently being recited */
  currentVerse: number;
  /** 1-based position of the word currently being pronounced, if known */
  currentWord: number | null;
  isPlaying: boolean;
  /** A surah's audio is loaded (mini-player should be visible) */
  isLoaded: boolean;
  isLoading: boolean;
  error: string | null;
  verses: VerseDTO[];
  totalVerses: number;
  reciterId: number;
  /** Repeat the loaded surah until turned off (default off) */
  loopSurah: boolean;
  setLoopSurah: (loop: boolean) => void;
  playSurah: (surah: number, versesData: VerseDTO[], startFrom?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  nextVerse: () => void;
  previousVerse: () => void;
  seekToVerse: (verseIndex: number, autoplay?: boolean) => void;
  setReciter: (reciterId: number) => void;
  /** Recitation volume 0-100 (persisted), controlled from room sound mixer */
  volume: number;
  setVolume: (volume: number) => void;
  getGlobalAyahNumber: (surah: number, ayah: number) => number;
}

const QuranAudioContext = createContext<QuranAudioContextType | undefined>(
  undefined
);

const VERSES_PER_SURAH = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99,
  128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34,
  30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29,
  18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12,
  12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19,
  36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export const QuranAudioProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [currentSurah, setCurrentSurah] = useState<number | null>(null);
  const [currentVerse, setCurrentVerse] = useState<number>(0);
  const [currentWord, setCurrentWord] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [verses, setVerses] = useState<VerseDTO[]>([]);
  const [totalVerses, setTotalVerses] = useState<number>(0);
  const [reciterId, setReciterId] = useState<number>(() =>
    loadSavedReciterId()
  );
  const [loopSurah, setLoopSurahState] = useState<boolean>(false);
  const loopSurahRef = useRef(false);
  const setLoopSurah = useCallback((loop: boolean) => {
    loopSurahRef.current = loop;
    setLoopSurahState(loop);
    if (audioRef.current) audioRef.current.loop = loop;
  }, []);
  const [volume, setVolumeState] = useState<number>(() => {
    const saved = Number(localStorage.getItem('quran-volume'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 100 && localStorage.getItem('quran-volume') !== null ? saved : 100;
  });
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(100, v));
    setVolumeState(clamped);
    localStorage.setItem('quran-volume', String(clamped));
    if (audioRef.current) audioRef.current.volume = perceptualGain(clamped / 100);
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recitationRef = useRef<ChapterRecitation | null>(null);
  const loadTokenRef = useRef(0);
  const endedRef = useRef(false);
  const stateRef = useRef({ currentVerse, currentWord, isPlaying });
  stateRef.current = { currentVerse, currentWord, isPlaying };

  const getAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audio.loop = loopSurahRef.current;
      audio.volume = perceptualGain(volumeRef.current / 100);
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const syncPosition = useCallback(() => {
    const audio = audioRef.current;
    const recitation = recitationRef.current;
    if (!audio || !recitation) return;
    const { verseIndex, wordPosition } = locateInTimings(
      recitation.timings,
      audio.currentTime * 1000
    );
    if (verseIndex !== stateRef.current.currentVerse) {
      setCurrentVerse(verseIndex);
    }
    if (wordPosition !== stateRef.current.currentWord) {
      setCurrentWord(wordPosition);
    }
  }, []);

  useEffect(() => {
    const audio = getAudio();
    const onTimeUpdate = () => syncPosition();
    const onPlay = () => {
      endedRef.current = false;
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      endedRef.current = true;
      setIsPlaying(false);
      setCurrentWord(null);
    };
    const onError = () => {
      if (!audio.src) return;
      setIsPlaying(false);
      setIsLoading(false);
      setError("Audio failed to load. Check your connection and try again.");
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [getAudio, syncPosition]);

  // rAF loop while playing for smooth word highlighting
  // (timeupdate alone only fires ~4x/second).
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const tick = () => {
      syncPosition();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, syncPosition]);

  const loadAndPlay = useCallback(
    async (
      surah: number,
      reciter: number,
      startVerseIndex: number,
      autoplay: boolean
    ) => {
      const token = ++loadTokenRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const recitation = await fetchChapterRecitation(reciter, surah);
        if (token !== loadTokenRef.current) return;
        recitationRef.current = recitation;
        setTotalVerses(recitation.timings.length);

        const audio = getAudio();
        const verseIndex = Math.min(
          Math.max(startVerseIndex, 0),
          recitation.timings.length - 1
        );
        const startMs = recitation.timings[verseIndex]?.fromMs ?? 0;

        audio.src = recitation.audioUrl;
        audio.loop = loopSurahRef.current;
        endedRef.current = false;
        setCurrentVerse(verseIndex);
        setCurrentWord(null);

        const seekAndMaybePlay = () => {
          if (token !== loadTokenRef.current) return;
          try {
            audio.currentTime = startMs / 1000;
          } catch {
            // seeking before metadata can throw; start from beginning
          }
          syncPosition();
          setIsLoading(false);
          if (autoplay) {
            audio.play().catch(() => {
              if (token === loadTokenRef.current) setIsPlaying(false);
            });
          } else {
            setIsPlaying(false);
          }
        };

        if (audio.readyState >= 1) {
          seekAndMaybePlay();
        } else {
          const onMeta = () => {
            audio.removeEventListener("loadedmetadata", onMeta);
            seekAndMaybePlay();
          };
          audio.addEventListener("loadedmetadata", onMeta);
          audio.load();
        }
      } catch (e) {
        if (token !== loadTokenRef.current) return;
        setIsLoading(false);
        setIsPlaying(false);
        setError(
          e instanceof Error
            ? e.message
            : "Could not load recitation. Check your connection and try again."
        );
      }
    },
    [getAudio, syncPosition]
  );

  const playSurah = useCallback(
    (surah: number, versesData: VerseDTO[], startFrom: number = 0) => {
      setCurrentSurah(surah);
      setVerses(versesData);
      void loadAndPlay(surah, reciterId, startFrom, true);
    },
    [loadAndPlay, reciterId]
  );

  const pause = useCallback(() => {
    // Only pause the element — position is kept, resume() continues here.
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || currentSurah === null) return;
    if (
      endedRef.current ||
      (audio.duration && audio.currentTime >= audio.duration)
    ) {
      audio.currentTime = 0;
      endedRef.current = false;
      setCurrentVerse(0);
    }
    audio.play().catch(() => setIsPlaying(false));
  }, [currentSurah]);

  const stop = useCallback(() => {
    loadTokenRef.current++;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    recitationRef.current = null;
    endedRef.current = false;
    setIsPlaying(false);
    setIsLoading(false);
    setError(null);
    setCurrentSurah(null);
    setCurrentVerse(0);
    setCurrentWord(null);
    setVerses([]);
    setTotalVerses(0);
  }, []);

  const seekToVerse = useCallback(
    (verseIndex: number, autoplay: boolean = true) => {
      const audio = audioRef.current;
      const recitation = recitationRef.current;
      if (!audio || !recitation || !recitation.timings.length) return;
      const clamped = Math.min(
        Math.max(verseIndex, 0),
        recitation.timings.length - 1
      );
      endedRef.current = false;
      audio.currentTime = (recitation.timings[clamped]?.fromMs ?? 0) / 1000;
      setCurrentVerse(clamped);
      setCurrentWord(null);
      syncPosition();
      if (autoplay) {
        audio.play().catch(() => setIsPlaying(false));
      }
    },
    [syncPosition]
  );

  const nextVerse = useCallback(() => {
    const recitation = recitationRef.current;
    if (!recitation) return;
    if (stateRef.current.currentVerse < recitation.timings.length - 1) {
      seekToVerse(
        stateRef.current.currentVerse + 1,
        stateRef.current.isPlaying
      );
    }
  }, [seekToVerse]);

  const previousVerse = useCallback(() => {
    seekToVerse(
      Math.max(stateRef.current.currentVerse - 1, 0),
      stateRef.current.isPlaying
    );
  }, [seekToVerse]);

  const setReciter = useCallback(
    (nextReciterId: number) => {
      setReciterId(nextReciterId);
      saveReciterId(nextReciterId);
      if (currentSurah !== null) {
        void loadAndPlay(
          currentSurah,
          nextReciterId,
          stateRef.current.currentVerse,
          stateRef.current.isPlaying
        );
      }
    },
    [currentSurah, loadAndPlay]
  );

  const getGlobalAyahNumber = useCallback(
    (surah: number, ayah: number): number => {
      let global = 0;
      for (let i = 0; i < surah - 1 && i < VERSES_PER_SURAH.length; i++) {
        global += VERSES_PER_SURAH[i];
      }
      return global + ayah;
    },
    []
  );

  const value = useMemo<QuranAudioContextType>(
    () => ({
      currentSurah,
      currentSurahName:
        currentSurah !== null
          ? SURAH_ENGLISH_NAMES[currentSurah - 1] ?? null
          : null,
      currentVerse,
      currentWord,
      isPlaying,
      isLoaded: currentSurah !== null,
      isLoading,
      error,
      verses,
      totalVerses: totalVerses || verses.length,
      reciterId,
      loopSurah,
      setLoopSurah,
      playSurah,
      pause,
      resume,
      stop,
      nextVerse,
      previousVerse,
      seekToVerse,
      setReciter,
      volume,
      setVolume,
      getGlobalAyahNumber,
    }),
    [
      currentSurah,
      currentVerse,
      currentWord,
      isPlaying,
      isLoading,
      error,
      verses,
      totalVerses,
      reciterId,
      loopSurah,
      setLoopSurah,
      playSurah,
      pause,
      resume,
      stop,
      nextVerse,
      previousVerse,
      seekToVerse,
      setReciter,
      volume,
      setVolume,
      getGlobalAyahNumber,
    ]
  );

  return (
    <QuranAudioContext.Provider value={value}>
      {children}
    </QuranAudioContext.Provider>
  );
};

export const useQuranAudio = () => {
  const context = useContext(QuranAudioContext);
  if (context === undefined) {
    throw new Error("useQuranAudio must be used within a QuranAudioProvider");
  }
  return context;
};
