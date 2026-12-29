// src/components/Room.tsx
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/contexts/TranslationContext";
import { useSound } from "@/contexts/SoundContext";
import { roomById } from "@/lib/rooms";
import { ArrowLeft, Moon, SlidersHorizontal, Star, Sun, Volume2, VolumeX } from "lucide-react";
import { InteractiveComponents } from "./InteractiveComponents";
import { InteractiveControlsMenu } from "./InteractiveControlsMenu";
import { RoomEffects } from "./RoomEffects";
import { SoundControls } from "./SoundControls";
import { AlivePanel, SpiderwebIcon, aliveTitle } from "./AlivePanel";
import { useFavourites } from "@/lib/favourites";

interface RoomProps { roomId: string; onBack: () => void; }

export const Room = ({ roomId, onBack }: RoomProps) => {
  const { t } = useTranslation();
  const { enabled, setEnabled, startRoomSounds, stopAllSounds } = useSound();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showMixer, setShowMixer] = useState(false);
  const [showAlive, setShowAlive] = useState(false);
  const { isFavourite, toggle } = useFavourites();
  const bgRef = useRef<HTMLDivElement>(null);
  const room = roomById(roomId);

  // Ambient sounds for this room; stop when leaving. Entering the room is
  // a user click, so starting audio here satisfies autoplay policies;
  // the speaker toggle gives an explicit on/off too.
  useEffect(() => {
    if (room) startRoomSounds(roomId);
    return () => stopAllSounds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [isDarkMode]);

  useEffect(() => {
    let rafId = 0;
    const onMove = (e: MouseEvent) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const x = (e.clientX / window.innerWidth - 0.5) * 2;
        const y = (e.clientY / window.innerHeight - 0.5) * 2;
        if (bgRef.current) {
          bgRef.current.style.transform = `translate(calc(-50% + ${x * 12}px), calc(-50% + ${y * 12}px)) scale(1.06)`;
        }
      });
    };
    window.addEventListener("mousemove", onMove);
    return () => { window.removeEventListener("mousemove", onMove); cancelAnimationFrame(rafId); };
  }, []);

  if (!room) {
    return (
      <div className="min-h-screen bg-gradient-cozy flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 text-center">
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('room.not.found')}</h2>
          <p className="text-muted-foreground mb-6">{t('room.not.found.text')}</p>
          <Button onClick={onBack} className="w-full">{t('room.back.selector')}</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* 16:9 cover stage: exactly replicates bg-cover cropping of the
          16:9 room image at any viewport aspect, and the effects overlay
          lives inside it so positioned FX (fireplace video) stay glued
          to the image instead of drifting on portrait screens. */}
      <div ref={bgRef}
        className="absolute bg-no-repeat"
        style={{
          left: "50%", top: "50%",
          width: "max(100vw, 177.78vh)", height: "max(100vh, 56.25vw)",
          backgroundImage: `url(${room.image})`,
          backgroundSize: "100% 100%",
          transform: "translate(-50%, -50%) scale(1.06)",
          transition: "transform 0.1s ease-out, filter 0.6s ease",
          filter: isDarkMode ? "brightness(0.35) contrast(1.15)" : "brightness(0.88) contrast(1.05)",
        }}>
        <div className={`absolute inset-0 transition-all duration-1000 ${isDarkMode
          ? "bg-gradient-to-br from-black/50 via-blue-900/30 to-black/60"
          : "bg-gradient-to-br from-black/15 via-transparent to-black/25"}`} />
        <RoomEffects effects={room.effects} roomId={room.id} />
      </div>

      <div className="absolute top-4 sm:top-6 left-4 sm:left-6 right-4 sm:right-6 flex justify-between items-start gap-4 z-10">
        <Button onClick={onBack} variant="secondary" size="sm"
          className="bg-card/80 hover:bg-card text-card-foreground">
          <ArrowLeft className="w-4 h-4 mr-2" />{t("room.back")}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground"
            title={t('sound.ambient.sounds')}
            onClick={() => { const v = !enabled; setEnabled(v); if (v) setTimeout(() => startRoomSounds(roomId), 0); }}>
            {enabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </Button>
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground"
            title={t('sound.controls')} onClick={() => setShowMixer(true)}>
            <SlidersHorizontal className="w-4 h-4" />
          </Button>
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground"
            title={aliveTitle(t)} aria-label={aliveTitle(t)}
            onClick={() => setShowAlive(true)}>
            <SpiderwebIcon className="w-4 h-4" />
          </Button>
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground"
            title={t('filter.favourites')} aria-label={t('filter.favourites')}
            onClick={() => toggle(roomId)}>
            <Star className={`w-4 h-4 ${isFavourite(roomId) ? 'fill-amber-400 text-amber-400' : ''}`} />
          </Button>
          <Button onClick={() => setIsDarkMode((v) => !v)} variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground">
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <InteractiveControlsMenu roomId={roomId} />
      <InteractiveComponents roomId={roomId} />

      <Card className="absolute bottom-4 sm:bottom-6 left-1/2 transform -translate-x-1/2 p-3 sm:p-4 bg-card/80 backdrop-blur-sm border-border/50 w-[calc(100%-2rem)] sm:w-auto max-w-xs text-center z-10">
        <h3 className="font-semibold text-card-foreground mb-1 text-sm sm:text-base">
          {t(`room.${roomId}.name`)}
        </h3>
        <p className="text-xs text-muted-foreground">{t("room.quran.click")}</p>
      </Card>

      <SoundControls roomId={roomId} isVisible={showMixer} onClose={() => setShowMixer(false)} />
      <AlivePanel isVisible={showAlive} onClose={() => setShowAlive(false)} />
    </div>
  );
};
