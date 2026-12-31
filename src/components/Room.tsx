// src/components/Room.tsx
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/contexts/TranslationContext";
import { useSound } from "@/contexts/SoundContext";
import { roomById } from "@/lib/rooms";
import { ArrowLeft, Circle, Maximize, Minimize, Moon, Star, Sun, Volume2, VolumeX } from "lucide-react";
import { InteractiveComponents } from "./InteractiveComponents";
import { InteractiveControlsMenu } from "./InteractiveControlsMenu";
import { BooksMenu } from "./BooksMenu";
import { RoomEffects } from "./RoomEffects";
import { SoundControls } from "./SoundControls";
import { AlivePanel, aliveTitle } from "./AlivePanel";
import { useFavourites } from "@/lib/favourites";
import { GameRoomOverlay } from "./GameRoom";

interface RoomProps { roomId: string; onBack: () => void; }

// Normal heart with an arrow inside it. The two neighbouring toolbar
// buttons (sound mixer, Animals) use opposite directions so their
// arrows point at each other, as in Iman's reference drawing.
const HeartArrowIcon = ({ direction, className }: { direction: "left" | "right"; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    {direction === "right" ? (
      <>
        <path d="M8 11.5h7" />
        <path d="m12.5 9 2.5 2.5-2.5 2.5" />
      </>
    ) : (
      <>
        <path d="M16 11.5H9" />
        <path d="m11.5 9-2.5 2.5 2.5 2.5" />
      </>
    )}
  </svg>
);

export const Room = ({ roomId, onBack }: RoomProps) => {
  const { t } = useTranslation();
  const { enabled, setEnabled, startRoomSounds, stopAllSounds } = useSound();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showMixer, setShowMixer] = useState(false);
  const [showAlive, setShowAlive] = useState(false);
  // View info: hover names on toolbar buttons and room icons, a short
  // tutorial for whoever needs it. On by default; the circle button
  // turns it off/on and the choice is remembered.
  const [viewInfo, setViewInfo] = useState(() => {
    try { return localStorage.getItem('view-info-v1') !== 'off'; } catch { return true; }
  });
  const toggleViewInfo = () => setViewInfo(v => {
    try { localStorage.setItem('view-info-v1', v ? 'off' : 'on'); } catch { /* ignore */ }
    return !v;
  });
  const { isFavourite, toggle } = useFavourites();
  const bgRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Touch toggle for the top toolbar (the hover equivalent on phones/
  // tablets): tapping empty room space shows/hides it. null = no touch
  // override yet, so the defaults apply (visible normally, hidden in
  // fullscreen until hover/focus/tap). Mouse use clears the override,
  // so desktop behaviour is unchanged.
  const [touchToolbarVisible, setTouchToolbarVisible] = useState<boolean | null>(null);
  const toolbarVisible = touchToolbarVisible ?? !isFullscreen;
  // Press R (not while typing) = reset THIS room only to defaults:
  // icon positions/visibility/size/rotation, this room's volumes and
  // pan. Other rooms and global settings (master, Animals, language)
  // are untouched. Reload applies the defaults.
  useEffect(() => {
    const onResetKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      try {
        const suffix = `-${roomId}`;
        Object.keys(localStorage).filter(k => k.endsWith(suffix)).forEach(k => localStorage.removeItem(k));
        const vols = JSON.parse(localStorage.getItem('room-sound-volumes-v2') || '{}');
        if (vols && typeof vols === 'object') { delete vols[roomId]; localStorage.setItem('room-sound-volumes-v2', JSON.stringify(vols)); }
        sessionStorage.removeItem(`room-pan-${roomId}`);
      } catch { /* ignore */ }
      window.location.reload();
    };
    document.addEventListener('keydown', onResetKey);
    return () => document.removeEventListener('keydown', onResetKey);
  }, [roomId]);
  useEffect(() => {
    // Escape-to-fullscreen state. Entering on the Escape *keydown*
    // does not stay big: the browser treats that same press as its
    // own exit-fullscreen gesture and shrinks straight back. So the
    // keydown only arms the request and fullscreen is entered on
    // key *release*, after the browser's exit gesture is over.
    let escapePendingEnter = false;
    // One-shot safety net: if a browser still throws us out within
    // moments of an Escape entry, re-enter once. Any deliberate exit
    // (second Escape, clicking the button) disarms it first.
    let escapeRetryArmed = false;
    let enteredAt = 0;
    const sync = () => {
      setIsFullscreen(!!document.fullscreenElement);
      // Entering/leaving fullscreen restores the default for that mode
      // (hidden in fullscreen, visible outside it).
      setTouchToolbarVisible(null);
      if (document.fullscreenElement) {
        enteredAt = Date.now();
      } else if (escapeRetryArmed && Date.now() - enteredAt < 700) {
        escapeRetryArmed = false;
        void toggleFullscreenRef.current();
      } else {
        escapeRetryArmed = false;
      }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    const keyBlocked = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return true;
      // A book/dialog/menu owns Escape (and Shift is for typing there).
      return !!document.querySelector('.book-window, [role="dialog"]');
    };
    const onKey = (e: KeyboardEvent) => {
      if (keyBlocked(e)) { escapePendingEnter = false; return; }
      if (e.key === 'Escape') {
        if (e.repeat) return;
        // Escape toggles full view, same as the fullscreen button.
        // (Leaving fullscreen, the browser itself handles Escape;
        // the keyup that follows must not re-enter, so only a
        // keydown seen while NOT fullscreen arms the entry.)
        escapeRetryArmed = false;
        if (document.fullscreenElement) {
          escapePendingEnter = false;
          document.exitFullscreen?.().catch(() => {});
        } else {
          escapePendingEnter = true;
        }
      } else if (e.key === 'Shift' && e.location === 1 && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Left Shift = back to the main page, on the selector page
        // left behind before entering this room.
        handleBackRef.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !escapePendingEnter) return;
      escapePendingEnter = false;
      if (keyBlocked(e) || document.fullscreenElement) return;
      escapeRetryArmed = true;
      enteredAt = Date.now();
      window.setTimeout(() => { escapeRetryArmed = false; }, 2000);
      void toggleFullscreenRef.current();
    };
    const onPointerDown = () => { escapeRetryArmed = false; };
    const onBlur = () => { escapePendingEnter = false; };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  const toggleFullscreenRef = useRef<() => Promise<void>>(async () => {});
  const handleBackRef = useRef<() => void>(() => {});
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        const el = rootRef.current as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
        if (el?.requestFullscreen) await el.requestFullscreen();
        else await el?.webkitRequestFullscreen?.();
      }
    } catch { /* fullscreen unsupported/blocked (e.g. iPhone Safari) */ }
  };
  const handleBack = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    onBack();
  };
  toggleFullscreenRef.current = toggleFullscreen;
  handleBackRef.current = handleBack;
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
  // A short, still touch on empty room space is a tap: it toggles the
  // top toolbar. Dragging to pan, a second finger, or a long press
  // cancels the tap, so panning never flips the toolbar.
  const tapCandidate = useRef<{ id: number; startX: number; startY: number; time: number; cancelled: boolean } | null>(null);
  // Pointers currently down on a room icon/widget (or the toolbar).
  // While any finger is on an icon the room must not move: dragging
  // or pinching an icon (second finger usually lands on the empty
  // room beside it) would otherwise start a pan with that finger.
  // The room only pans when the finger is on empty room space.
  const widgetPointers = useRef<Set<number>>(new Set());
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest?.('.room-widget, .room-toolbar')) return;
      widgetPointers.current.add(e.pointerId);
      // Touching an icon stops any pan already in progress.
      panDrag.current = null;
      setPanning(false);
      if (tapCandidate.current) tapCandidate.current.cancelled = true;
    };
    const onUp = (e: PointerEvent) => { widgetPointers.current.delete(e.pointerId); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
    };
  }, []);
  const onPanDown = (e: React.PointerEvent) => {
    // A finger is on an icon/widget: never pan (and no tap-toggle).
    if (widgetPointers.current.size > 0) return;
    if ((e.target as HTMLElement | null)?.closest?.('.room-widget, .room-toolbar')) return;
    if (e.pointerType === 'touch') {
      if (tapCandidate.current && tapCandidate.current.id !== e.pointerId) tapCandidate.current.cancelled = true;
      else tapCandidate.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, time: performance.now(), cancelled: false };
    } else {
      // Mouse/pen: desktop rules again (visible, hover in fullscreen).
      setTouchToolbarVisible(null);
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    panDrag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setPanning(true);
  };
  const onPanMove = (e: React.PointerEvent) => {
    if (widgetPointers.current.size > 0) {
      // An icon is being touched: the room stays still.
      panDrag.current = null;
      setPanning(false);
      return;
    }
    const tap = tapCandidate.current;
    if (tap && tap.id === e.pointerId
      && Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY) > 10) tap.cancelled = true;
    const d = panDrag.current;
    if (!d || d.id !== e.pointerId) return;
    setPan(clampPan(d.panX + e.clientX - d.startX, d.panY + e.clientY - d.startY));
  };
  const onPanUp = (e: React.PointerEvent) => {
    const tap = tapCandidate.current;
    if (tap && tap.id === e.pointerId) {
      tapCandidate.current = null;
      if (e.type === 'pointerup' && !tap.cancelled
        && performance.now() - tap.time < 600
        && Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY) <= 10) {
        setTouchToolbarVisible(!toolbarVisible);
      }
    }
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
    <div ref={rootRef} className={`room-root min-h-screen relative overflow-hidden bg-black ${viewInfo ? 'view-info-on' : ''}`}>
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
          imageRendering: room.category === "games" ? "pixelated" : undefined,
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

      {/* Gaming Room: no room icons (books, calendar, clock, mat,
          dhikr, sound) — only the top settings toolbar, the title,
          8 game windows, store and trophy/records. */}
      {roomId === 'game-room' && <GameRoomOverlay onMainPage={handleBack} />}

      {/* Toolbar at the top; on small screens it fills the whole top
          width in two spread-out rows with big buttons (index.css),
          on desktop it is the compact single row as before. */}
      <div className="room-toolbar absolute top-[max(0.5rem,env(safe-area-inset-top))] lg:top-6 left-2 lg:left-6 right-2 lg:right-6 flex flex-wrap justify-between items-start gap-2 lg:gap-4 z-[60]"
        data-fullscreen={isFullscreen}
        data-touch-visible={touchToolbarVisible === null ? undefined : touchToolbarVisible}
        onTouchStartCapture={(e) => {
          // In fullscreen the toolbar starts hidden: a tap where it sits
          // only reveals it, without pressing the button underneath.
          // (When touch-hidden outside fullscreen the buttons take no
          // taps at all, so that tap lands on the room and toggles it
          // back on instead.)
          if (isFullscreen && !toolbarVisible) {
            e.preventDefault(); e.stopPropagation();
            setTouchToolbarVisible(true);
          }
        }}>
        <div className="flex w-full lg:w-auto justify-between lg:justify-start gap-2 lg:gap-3">
          <Button onClick={handleBack} variant="secondary" size="sm" data-info-label={t('info.back')} data-info-align="start"
            className="bg-card/80 hover:bg-card text-card-foreground">
            <ArrowLeft className="w-4 h-4 mr-2" />{t("room.back")}
          </Button>
          <Button onClick={toggleFullscreen} variant="secondary" size="sm" data-info-label={t('info.fullscreen')} data-info-align="start"
            className="bg-card/80 hover:bg-card text-card-foreground"
            aria-label={t(isFullscreen ? 'room.exit.fullscreen' : 'room.fullscreen')}>
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </Button>
        </div>
        <div className="flex w-full lg:w-auto flex-wrap justify-between lg:justify-end gap-2 lg:gap-3">
          {roomId !== 'game-room' && <BooksMenu roomId={roomId} infoLabel={t('hadith.books.menu')} />}
          <Button variant="secondary" size="sm" data-info-label={t('info.view')}
            aria-label={t('info.view')} aria-pressed={viewInfo}
            className={`bg-card/80 hover:bg-card ${viewInfo ? 'text-red-500' : 'text-card-foreground'}`}
            onClick={toggleViewInfo}>
            <Circle className={`w-4 h-4 ${viewInfo ? 'fill-red-500' : ''}`} />
          </Button>
          <Button variant="secondary" size="sm" data-info-label={t('info.all.volume')}
            className="bg-card/80 hover:bg-card text-card-foreground"
            onClick={() => { const v = !enabled; setEnabled(v); if (v) setTimeout(() => startRoomSounds(roomId), 0); }}>
            {enabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </Button>
          {roomId !== 'game-room' && <InteractiveControlsMenu roomId={roomId} infoLabel={t('controls.title')} />}
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground" aria-label={t('sound.controls')} data-info-label={t('sound.controls')}
            onClick={() => setShowMixer(true)}>
            <HeartArrowIcon direction="right" className="w-4 h-4" />
          </Button>
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground" aria-label={aliveTitle(t)} data-info-label={aliveTitle(t)} data-info-align="end"
            onClick={() => setShowAlive(true)}>
            <HeartArrowIcon direction="left" className="w-4 h-4" />
          </Button>
          <Button variant="secondary" size="sm"
            className="bg-card/80 hover:bg-card text-card-foreground" aria-label={t('filter.favourites')} data-info-label={t('info.favourite')} data-info-align="end"
            onClick={() => toggle(roomId)}>
            <Star className={`w-4 h-4 ${isFavourite(roomId) ? 'fill-amber-400 text-amber-400' : ''}`} />
          </Button>
          <Button onClick={() => setIsDarkMode((v) => !v)} variant="secondary" size="sm" data-info-label={t('info.dark')} data-info-align="end"
            className="bg-card/80 hover:bg-card text-card-foreground">
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {roomId !== 'game-room' && <InteractiveComponents roomId={roomId} pan={pan} />}

      <SoundControls roomId={roomId} isVisible={showMixer} onClose={() => setShowMixer(false)} />
      <AlivePanel isVisible={showAlive} onClose={() => setShowAlive(false)} />
    </div>
  );
};
