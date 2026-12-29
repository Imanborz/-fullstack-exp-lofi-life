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
  // Scene pan: only by click+drag on empty room (no hover parallax).
  // Widgets are anchored to the scene, so they receive this offset and
  // follow the background from their placed point. Per-room, session only.
  const [pan, setPan] = useState<{ x: number; y: number }>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(`room-pan-${roomId}`) || 'null');
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) return { x: v.x, y: v.y };
    } catch { /* ignore */ }
    return { x: 0, y: 0 };
  });
  const [panning, setPanning] = useState(false);
  const panDrag = useRef<{ id: number; startX: number; startY: number; panX: number; panY: number } | null>(null);
  const clampPan = (x: number, y: number) => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const stageW = Math.max(vw, 1.7778 * vh), stageH = Math.max(vh, 0.5625 * vw);
    // Stage is scaled 1.15, so ~7.5% overscan each side; stay inside it.
    const maxX = Math.min(stageW * 0.065, vw * 0.35);
    const maxY = Math.min(stageH * 0.065, vh * 0.35);
    return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
  };
  useEffect(() => {
    let next = { x: 0, y: 0 };
    try {
      const v = JSON.parse(sessionStorage.getItem(`room-pan-${roomId}`) || 'null');
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) next = v;
    } catch { /* ignore */ }
    setPan(clampPan(next.x, next.y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);
  const onPanDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    panDrag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setPanning(true);
  };
  const onPanMove = (e: React.PointerEvent) => {
    const d = panDrag.current;
    if (!d || d.id !== e.pointerId) return;
    setPan(clampPan(d.panX + e.clientX - d.startX, d.panY + e.clientY - d.startY));
  };
  const onPanUp = (e: React.PointerEvent) => {
    if (!panDrag.current || panDrag.current.id !== e.pointerId) return;
    panDrag.current = null;
    setPanning(false);
    setPan(prev => {
      try { sessionStorage.setItem(`room-pan-${roomId}`, JSON.stringify(prev)); } catch { /* ignore */ }
      return prev;
    });
  };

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
        onPointerDown={onPanDown} onPointerMove={onPanMove}
        onPointerUp={onPanUp} onPointerCancel={onPanUp}
        style={{
          left: "50%", top: "50%",
          width: "max(100vw, 177.78vh)", height: "max(100vh, 56.25vw)",
          backgroundImage: `url(${room.image})`,
          backgroundSize: "100% 100%",
          transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(1.15)`,
          transition: "filter 0.6s ease",
          cursor: panning ? "grabbing" : "grab",
          touchAction: "none",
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
      <InteractiveComponents roomId={roomId} pan={pan} />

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
