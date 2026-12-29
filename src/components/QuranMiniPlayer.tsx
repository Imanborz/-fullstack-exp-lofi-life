// src/components/QuranMiniPlayer.tsx
// Floating mini-player for the global Qur'an recitation. Mounted in App so
// it stays visible (and playback keeps going) on the room selector, inside
// rooms, and after closing the Qur'an reader. The reader overlay (z-50)
// covers it while open.
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useQuranAudio } from "@/contexts/QuranAudioContext";
import { RECITERS } from "@/lib/quranRecitation";
import { useTranslation } from "@/contexts/TranslationContext";
import { Loader2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function QuranMiniPlayer() {
  const {
    isLoaded,
    isPlaying,
    isLoading,
    currentSurah,
    currentSurahName,
    currentVerse,
    totalVerses,
    reciterId,
    pause,
    resume,
    stop,
    nextVerse,
    previousVerse,
  } = useQuranAudio();
  const { t } = useTranslation();
  // Invisible until hovered (mouse), focused (keyboard) or tapped
  // (touch: first tap reveals for a few seconds, then it fades).
  const [revealed, setRevealed] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const revealFor = (ms: number) => {
    setRevealed(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setRevealed(false), ms);
  };
  useEffect(() => () => { if (hideTimer.current) window.clearTimeout(hideTimer.current); }, []);

  if (!isLoaded || currentSurah === null) return null;

  const reciter = RECITERS.find((r) => r.id === reciterId);

  return (
    <Card
      data-revealed={revealed}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setRevealed(true); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setRevealed(false); }}
      onFocus={() => setRevealed(true)}
      onBlur={() => setRevealed(false)}
      onPointerDownCapture={(e) => {
        if (e.pointerType === 'touch') {
          if (!revealed) { e.preventDefault(); e.stopPropagation(); }
          revealFor(4000);
        }
      }}
      className={`fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur transition-opacity duration-300 ${revealed ? 'opacity-100' : 'opacity-0'}`}
    >
      <div className="min-w-0 pr-1 leading-tight">
        <div className="truncate text-sm font-medium">
          {currentSurah}. {currentSurahName ?? ""}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {t('player.verse')} {currentVerse + 1}
          {totalVerses > 0 ? ` / ${totalVerses}` : ""}
          {reciter ? ` · ${reciter.shortName}` : ""}
        </div>
      </div>

      <Button
        variant="outline"
        size="icon"
        onClick={previousVerse}
        disabled={currentVerse === 0}
        className="h-9 w-9 shrink-0"
        title={t('player.previous.verse')}
      >
        <SkipBack className="h-4 w-4" />
      </Button>
      <Button
        variant="default"
        size="icon"
        onClick={isPlaying ? pause : resume}
        disabled={isLoading}
        className="h-10 w-10 shrink-0"
        title={isPlaying ? t('player.pause') : t('player.play')}
      >
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : isPlaying ? (
          <Pause className="h-5 w-5" />
        ) : (
          <Play className="h-5 w-5" />
        )}
      </Button>
      <Button
        variant="outline"
        size="icon"
        onClick={nextVerse}
        disabled={totalVerses > 0 && currentVerse >= totalVerses - 1}
        className="h-9 w-9 shrink-0"
        title={t('player.next.verse')}
      >
        <SkipForward className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={stop}
        className="h-9 w-9 shrink-0"
        title={t('player.stop')}
      >
        <X className="h-4 w-4" />
      </Button>
    </Card>
  );
}
