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
import { addDhikrPoints } from '@/lib/dhikrPoints';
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
  /** Flip surah loop from the live value (never a stale closure) */
  toggleLoopSurah: () => void;
  /** Repeat one verse until turned off (default off). Turning it on
   *  turns surah loop off, and vice versa — never both at once. */
  loopVerse: { surah: number; verseIndex: number } | null;
  setLoopVerse: (loop: { surah: number; verseIndex: number } | null) => void;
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

// Playback persistence (Iman, 2026-12-30): if the Qur'an is reading, it
// keeps reading across going back a page (provider stays mounted) and
// across refresh — surah, exact position, playing/paused, reciter and
// loop choices are saved and restored where he left off. Browsers may
// block autoplay after a refresh, so a blocked resume retries on the
// first tap/keypress instead of silently staying paused.
const PLAYBACK_KEY = 'quran-playback-v1';
interface SavedPlayback {
  surah: number; verse: number; timeSec: number; playing: boolean;
  reciterId: number; loopSurah: boolean;
  loopVerse: { surah: number; verseIndex: number } | null;
}
const loadSavedPlayback = (): SavedPlayback | null => {
  try {
    const v = JSON.parse(localStorage.getItem(PLAYBACK_KEY) || 'null');
    if (!v || !Number.isFinite(v.surah) || v.surah < 1 || v.surah > 114) return null;
    return {
      surah: v.surah,
      verse: Number.isFinite(v.verse) ? Math.max(0, v.verse) : 0,
      timeSec: Number.isFinite(v.timeSec) ? Math.max(0, v.timeSec) : 0,
      playing: v.playing === true,
      reciterId: v.reciterId === 2 || v.reciterId === 7 ? v.reciterId : 7,
      loopSurah: v.loopSurah === true,
      loopVerse: v.loopVerse && Number.isFinite(v.loopVerse.surah) && Number.isFinite(v.loopVerse.verseIndex)
        ? { surah: v.loopVerse.surah, verseIndex: v.loopVerse.verseIndex } : null,
    };
  } catch { return null; }
};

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
  const [loopVerse, setLoopVerseState] = useState<{ surah: number; verseIndex: number } | null>(null);
  const loopVerseRef = useRef<{ surah: number; verseIndex: number } | null>(null);
  // One-shot timer that fires exactly at the looped verse's end, so the
  // repeat does not depend on rAF/timeupdate cadence (both can lag or
  // be throttled, letting 1-2s of the next verse play first).
  const loopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loopTimerFireAtRef = useRef(0);
  const syncPositionRef = useRef<() => void>(() => {});
  // True during a loop seek-back: the pause we issue to stop any
  // next-verse bleed while seeking must not flip the UI to "paused".
  const loopSeekRef = useRef(false);
  const currentSurahRef = useRef<number | null>(null);
  const lastPositionMsRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recitationRef = useRef<ChapterRecitation | null>(null);
  const loadTokenRef = useRef(0);
  const endedRef = useRef(false);
  const stateRef = useRef({ currentVerse, currentWord, isPlaying });
  stateRef.current = { currentVerse, currentWord, isPlaying };
  const reciterRef = useRef(reciterId);
  reciterRef.current = reciterId;
  // True while playback should be sounding but the browser has not let
  // it start yet (autoplay block after refresh): retry on first gesture.
  const pendingResumeRef = useRef(false);
  const restoredRef = useRef(false);

  const savePlayback = useCallback((playingOverride?: boolean) => {
    const surah = currentSurahRef.current;
    if (surah === null) return;
    const audio = audioRef.current;
    const playing = playingOverride ?? (pendingResumeRef.current || (!!audio && !audio.paused && !endedRef.current));
    try {
      localStorage.setItem(PLAYBACK_KEY, JSON.stringify({
        surah,
        verse: stateRef.current.currentVerse,
        timeSec: audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        playing,
        reciterId: reciterRef.current,
        loopSurah: loopSurahRef.current,
        loopVerse: loopVerseRef.current,
      } satisfies SavedPlayback));
    } catch { /* storage unavailable */ }
  }, []);

  const armResumeOnGesture = useCallback(() => {
    if (typeof window === 'undefined') return;
    const retry = () => {
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
      if (!pendingResumeRef.current) return;
      audioRef.current?.play().catch(() => { /* still blocked */ });
    };
    window.addEventListener('pointerdown', retry);
    window.addEventListener('keydown', retry);
  }, []);

  const setLoopVerse = useCallback((loop: { surah: number; verseIndex: number } | null) => {
    loopVerseRef.current = loop;
    setLoopVerseState(loop);
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (loop) {
      // Verse loop and surah loop are never on together: the native
      // whole-file loop would fight the verse-end seek-back.
      loopSurahRef.current = false;
      setLoopSurahState(false);
      if (audioRef.current) audioRef.current.loop = false;
    }
    savePlayback();
  }, [savePlayback]);
  const setLoopSurah = useCallback((loop: boolean) => {
    loopSurahRef.current = loop;
    setLoopSurahState(loop);
    if (audioRef.current) audioRef.current.loop = loop;
    if (loop) {
      loopVerseRef.current = null;
      setLoopVerseState(null);
    }
    savePlayback();
  }, [savePlayback]);
  const toggleLoopSurah = useCallback(() => {
    setLoopSurah(!loopSurahRef.current);
  }, [setLoopSurah]);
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
    const nowMs = audio.currentTime * 1000;
    const lastMs = lastPositionMsRef.current;
    lastPositionMsRef.current = nowMs;
    // Verse loop: repeat the instant the reciter finishes the verse,
    // with none of the next verse audible — not even its first
    // letters. Two things make a boundary-exact cut too late:
    // the next verse's speech can start before its timestamp_from
    // (Mishary's first-word segment starts ~75ms earlier, median),
    // and phone audio output lags the pause/seek by ~100-300ms, so
    // audio already queued past the boundary still plays. The cut
    // therefore fires well before the earliest credible start of
    // the next verse: its first word's segment start, its
    // timestamp_from, or this verse's timestamp_to, whichever is
    // first — minus a guard that absorbs the output lag. Where the
    // pause after the verse is long, it instead cuts just after
    // the last word's segment end, so the final word is not
    // clipped. A segment end far before the verse boundary is not
    // trusted — it may be missing the final words.
    const loop = loopVerseRef.current;
    if (loop && !audio.paused && loop.surah === currentSurahRef.current) {
      const timing = recitation.timings[loop.verseIndex];
      if (timing) {
        const nextTiming = recitation.timings[loop.verseIndex + 1];
        const nextSpeechMs = nextTiming
          ? nextTiming.segments.reduce(
              (min, seg) =>
                seg.startMs > timing.fromMs && seg.startMs < min
                  ? seg.startMs
                  : min,
              Number.POSITIVE_INFINITY
            )
          : Number.POSITIVE_INFINITY;
        const hardEnds = [
          timing.toMs,
          nextTiming?.fromMs ?? 0,
          Number.isFinite(nextSpeechMs) ? nextSpeechMs : 0,
        ].filter((ms) => ms > timing.fromMs);
        if (!hardEnds.length && Number.isFinite(audio.duration)) {
          hardEnds.push(audio.duration * 1000);
        }
        const hardEndMs = hardEnds.length ? Math.min(...hardEnds) : 0;
        const lastWordEndMs = timing.segments.reduce(
          (max, seg) =>
            seg.startMs >= timing.fromMs - 1000 && seg.endMs > max
              ? seg.endMs
              : max,
          0
        );
        const speechEndMs =
          lastWordEndMs > timing.fromMs &&
          (!hardEndMs ||
            (lastWordEndMs >= hardEndMs - 4000 &&
              lastWordEndMs <= hardEndMs + 500))
            ? Math.min(lastWordEndMs, hardEndMs || lastWordEndMs)
            : 0;
        const endMs = speechEndMs || hardEndMs;
        // Cut 320ms before the next verse can start (absorbs phone
        // output lag), or 30ms after the last word ends when the
        // pause between verses is long enough that no guard is
        // needed — whichever comes first.
        const triggerMs = speechEndMs
          ? hardEndMs
            ? Math.min(speechEndMs + 30, hardEndMs - 320)
            : speechEndMs + 30
          : hardEndMs - 320;
        if (endMs > timing.fromMs && nowMs < triggerMs) {
          // Schedule a precise one-shot at the trigger moment instead
          // of relying on rAF/timeupdate, which can lag 1-2s (e.g.
          // throttled on a phone) and let the next verse bleed in.
          // Reschedule sooner if a seek moved the end closer.
          const remainingMs = triggerMs - nowMs;
          const fireAt = performance.now() + remainingMs;
          if (
            !loopTimerRef.current ||
            fireAt < loopTimerFireAtRef.current - 50
          ) {
            if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
            loopTimerFireAtRef.current = fireAt;
            loopTimerRef.current = setTimeout(() => {
              loopTimerRef.current = null;
              syncPositionRef.current();
            }, remainingMs);
          }
        } else if (
          endMs > timing.fromMs &&
          nowMs >= triggerMs &&
          lastMs < triggerMs &&
          lastMs >= timing.fromMs - 1000
        ) {
          // Only a genuine crossing (previous position inside the
          // verse) triggers it, so seeking elsewhere never snaps
          // back; manual seeks clear the loop too. Pause before
          // seeking so no next-verse audio can play while the seek
          // completes, then resume at the verse start.
          if (loopTimerRef.current) {
            clearTimeout(loopTimerRef.current);
            loopTimerRef.current = null;
          }
          loopSeekRef.current = true;
          // The looped verse was listened to in full: +2 dhikr points.
          addDhikrPoints(2);
          // Mute first, then pause and seek: any next-verse audio
          // already queued in the phone's output buffer is silenced
          // even if the pause lands late. Volume is restored once
          // the seek completes (fallback timer in case 'seeked'
          // never fires), before the repeated verse's first word.
          audio.volume = 0;
          audio.pause();
          audio.currentTime = timing.fromMs / 1000;
          lastPositionMsRef.current = timing.fromMs;
          endedRef.current = false;
          setCurrentVerse(loop.verseIndex);
          setCurrentWord(null);
          let restored = false;
          const restoreVolume = () => {
            if (restored) return;
            restored = true;
            audio.volume = perceptualGain(volumeRef.current / 100);
          };
          audio.addEventListener("seeked", restoreVolume, { once: true });
          setTimeout(restoreVolume, 400);
          audio
            .play()
            .catch(() => setIsPlaying(false))
            .finally(() => {
              loopSeekRef.current = false;
            });
          return;
        }
      }
    }
    const { verseIndex, wordPosition } = locateInTimings(
      recitation.timings,
      nowMs
    );
    if (verseIndex !== stateRef.current.currentVerse) {
      // +2 dhikr points per verse listened to: only a natural
      // advance while playing (small forward step, next verse),
      // never a seek/jump.
      if (!audio.paused
        && verseIndex === stateRef.current.currentVerse + 1
        && nowMs > lastMs && nowMs - lastMs < 3000) {
        addDhikrPoints(2);
      }
      setCurrentVerse(verseIndex);
    }
    if (wordPosition !== stateRef.current.currentWord) {
      setCurrentWord(wordPosition);
    }
  }, []);
  syncPositionRef.current = syncPosition;

  useEffect(() => {
    const audio = getAudio();
    const onTimeUpdate = () => syncPosition();
    const onPlay = () => {
      endedRef.current = false;
      pendingResumeRef.current = false;
      setIsPlaying(true);
      savePlayback(true);
    };
    const onPause = () => {
      // Pause issued by a verse-loop seek-back is not a user pause.
      if (!loopSeekRef.current) {
        setIsPlaying(false);
        if (!pendingResumeRef.current) savePlayback(false);
      }
    };
    const onEnded = () => {
      const loop = loopVerseRef.current;
      const timing = loop && loop.surah === currentSurahRef.current
        ? recitationRef.current?.timings[loop.verseIndex]
        : undefined;
      if (loop && timing) {
        audio.currentTime = timing.fromMs / 1000;
        lastPositionMsRef.current = timing.fromMs;
        endedRef.current = false;
        setCurrentVerse(loop.verseIndex);
        setCurrentWord(null);
        audio.play().catch(() => setIsPlaying(false));
        return;
      }
      // Last verse of the surah listened to in full: +2 dhikr points.
      addDhikrPoints(2);
      endedRef.current = true;
      pendingResumeRef.current = false;
      setIsPlaying(false);
      setCurrentWord(null);
      savePlayback(false);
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
  }, [getAudio, syncPosition, savePlayback]);

  // Keep the saved position fresh while reading (refresh resumes at
  // the exact second), and save on page hide/close too.
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => savePlayback(true), 1000);
    return () => clearInterval(id);
  }, [isPlaying, savePlayback]);
  useEffect(() => {
    const onHide = () => savePlayback();
    const onVisibility = () => { if (document.visibilityState === 'hidden') savePlayback(); };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [savePlayback]);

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
      autoplay: boolean,
      startTimeSec?: number
    ) => {
      const token = ++loadTokenRef.current;
      if (loopVerseRef.current && loopVerseRef.current.surah !== surah) {
        loopVerseRef.current = null;
        setLoopVerseState(null);
      }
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
        const startMs = startTimeSec !== undefined
          ? startTimeSec * 1000
          : recitation.timings[verseIndex]?.fromMs ?? 0;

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
            pendingResumeRef.current = true;
            audio.play().catch(() => {
              // Autoplay blocked (e.g. after refresh): stay loaded at
              // the saved position and resume on the first gesture.
              if (token === loadTokenRef.current) {
                setIsPlaying(false);
                armResumeOnGesture();
              }
            });
          } else {
            pendingResumeRef.current = false;
            setIsPlaying(false);
          }
          savePlayback(autoplay);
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
    [getAudio, syncPosition, savePlayback, armResumeOnGesture]
  );

  // Restore after refresh: reload the saved surah at the saved second
  // and keep reading if it was reading (gesture retry if blocked).
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const saved = loadSavedPlayback();
    if (!saved) return;
    if (saved.loopSurah) {
      loopSurahRef.current = true;
      setLoopSurahState(true);
    }
    if (saved.loopVerse && saved.loopVerse.surah === saved.surah) {
      loopVerseRef.current = saved.loopVerse;
      setLoopVerseState(saved.loopVerse);
    }
    setReciterId(saved.reciterId);
    saveReciterId(saved.reciterId);
    currentSurahRef.current = saved.surah;
    setCurrentSurah(saved.surah);
    setCurrentVerse(saved.verse);
    stateRef.current.currentVerse = saved.verse;
    void loadAndPlay(saved.surah, saved.reciterId, saved.verse, saved.playing, saved.timeSec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playSurah = useCallback(
    (surah: number, versesData: VerseDTO[], startFrom: number = 0) => {
      currentSurahRef.current = surah;
      setCurrentSurah(surah);
      setVerses(versesData);
      void loadAndPlay(surah, reciterId, startFrom, true);
    },
    [loadAndPlay, reciterId]
  );

  const pause = useCallback(() => {
    // Only pause the element — position is kept, resume() continues here.
    pendingResumeRef.current = false;
    audioRef.current?.pause();
    setIsPlaying(false);
    savePlayback(false);
  }, [savePlayback]);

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
    pendingResumeRef.current = true;
    audio.play().catch(() => { setIsPlaying(false); armResumeOnGesture(); });
    savePlayback(true);
  }, [currentSurah, savePlayback, armResumeOnGesture]);

  const stop = useCallback(() => {
    pendingResumeRef.current = false;
    try { localStorage.removeItem(PLAYBACK_KEY); } catch { /* noop */ }
    loadTokenRef.current++;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    recitationRef.current = null;
    loopVerseRef.current = null;
    setLoopVerseState(null);
    currentSurahRef.current = null;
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
      const loop = loopVerseRef.current;
      if (loop && (loop.surah !== currentSurahRef.current || loop.verseIndex !== clamped)) {
        loopVerseRef.current = null;
        setLoopVerseState(null);
      }
      endedRef.current = false;
      audio.currentTime = (recitation.timings[clamped]?.fromMs ?? 0) / 1000;
      setCurrentVerse(clamped);
      stateRef.current.currentVerse = clamped;
      setCurrentWord(null);
      syncPosition();
      if (autoplay) {
        pendingResumeRef.current = true;
        audio.play().catch(() => { setIsPlaying(false); armResumeOnGesture(); });
      }
      savePlayback(autoplay || !audio.paused);
    },
    [syncPosition, savePlayback, armResumeOnGesture]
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
      toggleLoopSurah,
      loopVerse,
      setLoopVerse,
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
      toggleLoopSurah,
      loopVerse,
      setLoopVerse,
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
