import { useQuranAudio } from '@/contexts/QuranAudioContext';
import { useTranslation } from '@/contexts/TranslationContext';
import { Circle, Palette, Play, Square, Volume2 } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HadithReader } from './HadithReader';
import { IslamicCalendar } from './IslamicCalendar';
import { PrayerTimes } from './PrayerTimes';
import QuranReader from './QuranReader';
import { SoundControls } from './SoundControls';

// Isolated Clock widget — its 1s timer only re-renders this component, not the entire tree
type ClockColour = 'black' | 'transparent' | 'white' | 'gold';
const CLOCK_STYLES: Record<ClockColour, { bg: string; fg: string; border: string }> = {
  black: { bg: 'rgba(0,0,0,0.7)', fg: '#ffffff', border: 'rgba(255,255,255,0.2)' },
  transparent: { bg: 'transparent', fg: '#ffffff', border: 'rgba(255,255,255,0.35)' },
  white: { bg: 'rgba(255,255,255,0.94)', fg: '#000000', border: 'rgba(0,0,0,0.15)' },
  gold: { bg: 'linear-gradient(135deg,#f6d365,#d4af37 55%,#b8860b)', fg: '#000000', border: 'rgba(0,0,0,0.2)' },
};

const ClockWidget = React.memo(({ position, scale, isDragging, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  position: Position;
  scale: number;
  isDragging: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void;
  onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t, language } = useTranslation();
  const [time, setTime] = useState(new Date());
  const [round, setRound] = useState(() => { try { return localStorage.getItem('clock-format-v1') === 'round'; } catch { return false; } });
  const [colour, setColour] = useState<ClockColour>(() => {
    try { const v = localStorage.getItem('clock-colour-v1'); return v === 'transparent' || v === 'white' || v === 'gold' ? v : 'black'; } catch { return 'black'; }
  });
  const [showColours, setShowColours] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const toggleRound = () => setRound(prev => {
    try { localStorage.setItem('clock-format-v1', prev ? 'square' : 'round'); } catch { /* ignore */ }
    return !prev;
  });
  const pickColour = (c: ClockColour) => {
    setColour(c); setShowColours(false);
    try { localStorage.setItem('clock-colour-v1', c); } catch { /* ignore */ }
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const style = CLOCK_STYLES[colour];
  const btn = "absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const sec = time.getSeconds(), min = time.getMinutes() + sec / 60, hr = (time.getHours() % 12) + min / 60;
  const hand = (angle: number, len: number, width: number, opacity = 1) => {
    const rad = (angle - 90) * Math.PI / 180;
    return <line x1="50" y1="50" x2={50 + len * Math.cos(rad)} y2={50 + len * Math.sin(rad)} stroke={style.fg} strokeWidth={width} strokeLinecap="round" opacity={opacity} />;
  };
  return (
    <div
      className="absolute cursor-move z-30 select-none"
      style={{ left: position.x, top: position.y, transform: `scale(${scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
    >
      <button type="button" aria-label={t(round ? 'clock.square' : 'clock.round')} title={t(round ? 'clock.square' : 'clock.round')}
        className={`${btn} -top-2 -left-2`} onMouseDown={stop} onTouchStart={stop} onClick={(e) => { stop(e); toggleRound(); }}>
        {round ? <Square className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
      </button>
      <button type="button" aria-label={t('clock.colour')} title={t('clock.colour')}
        className={`${btn} -top-2 -right-2`} onMouseDown={stop} onTouchStart={stop} onClick={(e) => { stop(e); setShowColours(v => !v); }}>
        <Palette className="w-3 h-3" />
      </button>
      {showColours && (
        <div className="absolute -right-2 top-5 z-40 flex gap-1 bg-black/70 backdrop-blur-sm rounded-full px-1.5 py-1 border border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop}>
          {(Object.keys(CLOCK_STYLES) as ClockColour[]).map(c => (
            <button key={c} type="button" aria-label={t(`clock.colour.${c}`)} title={t(`clock.colour.${c}`)}
              onClick={() => pickColour(c)}
              className={`w-5 h-5 rounded-full border ${colour === c ? 'ring-2 ring-white' : 'border-white/40'}`}
              style={{ background: c === 'transparent' ? 'repeating-conic-gradient(#999 0% 25%, #fff 0% 50%) 50% / 8px 8px' : CLOCK_STYLES[c].bg }} />
          ))}
        </div>
      )}
      {round ? (
        <svg viewBox="0 0 100 100" className="w-[110px] h-[110px] sm:w-[140px] sm:h-[140px] drop-shadow-lg" role="img"
          aria-label={time.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: false })}>
          <circle cx="50" cy="50" r="48" fill={colour === 'gold' ? 'url(#clockGold)' : style.bg} stroke={style.border} strokeWidth="1.5" />
          <defs><linearGradient id="clockGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f6d365" /><stop offset="55%" stopColor="#d4af37" /><stop offset="100%" stopColor="#b8860b" />
          </linearGradient></defs>
          {Array.from({ length: 12 }, (_, i) => {
            const rad = i * 30 * Math.PI / 180, big = i % 3 === 0;
            return <line key={i} x1={50 + (big ? 40 : 43) * Math.sin(rad)} y1={50 - (big ? 40 : 43) * Math.cos(rad)}
              x2={50 + 46 * Math.sin(rad)} y2={50 - 46 * Math.cos(rad)} stroke={style.fg} strokeWidth={big ? 2.4 : 1.2} opacity="0.85" />;
          })}
          {hand(hr * 30, 26, 4.5)}
          {hand(min * 6, 38, 3)}
          {hand(sec * 6, 42, 1.2, 0.7)}
          <circle cx="50" cy="50" r="3" fill={style.fg} />
        </svg>
      ) : (
        <div className="backdrop-blur-sm rounded-xl shadow-lg border px-2 py-2 sm:px-4 sm:py-3 min-w-[100px] sm:min-w-[140px]"
          style={{ background: style.bg, color: style.fg, borderColor: style.border, textShadow: colour === 'transparent' ? '0 1px 4px rgba(0,0,0,0.8)' : undefined }}>
          <div className="text-lg sm:text-2xl font-mono font-bold text-center leading-none">
            {time.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: false })}
          </div>
          <div className="text-[8px] sm:text-[10px] text-center mt-1 font-mono opacity-60">
            {time.toLocaleTimeString('en-US', { second: '2-digit' }).slice(-2)}s
          </div>
          <div className="text-[10px] sm:text-xs text-center mt-1 opacity-50">
            {time.toLocaleDateString(language, { weekday: 'short', day: 'numeric', month: 'short' })}
          </div>
        </div>
      )}
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
    </div>
  );
});
ClockWidget.displayName = 'ClockWidget';

// Corner drag handle to resize a widget (mouse + touch)
const ResizeHandle = ({ onMouseDown, onTouchStart }: {
  onMouseDown: (e: React.MouseEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div role="button" aria-label={t('widget.resize')} title={t('widget.resize')}
      className="absolute -bottom-2 -right-2 z-40 w-6 h-6 cursor-nwse-resize flex items-end justify-end"
      style={{ touchAction: 'none' }} onMouseDown={onMouseDown} onTouchStart={onTouchStart} onClick={e => e.stopPropagation()}>
      <svg viewBox="0 0 16 16" className="w-4 h-4 drop-shadow" aria-hidden="true">
        <path d="M14 6 L6 14 M14 10 L10 14" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M14 6 L6 14 M14 10 L10 14" stroke="rgba(0,0,0,0.45)" strokeWidth="0.7" strokeLinecap="round" fill="none" transform="translate(0.6,0.6)" />
      </svg>
    </div>
  );
};

interface Position {
  x: number;
  y: number;
}

interface ComponentState {
  position: Position;
  visible: boolean;
  scale: number;
}
const clampScale = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.min(2.5, Math.max(0.5, v)) : 1;

interface InteractiveComponentsProps {
  roomId: string;
}

const loadComponentState = (key: string, fallback: ComponentState): ComponentState => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    const x = v?.position?.x, y = v?.position?.y;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) return fallback;
    return { position: { x, y }, visible: typeof v.visible === 'boolean' ? v.visible : fallback.visible, scale: clampScale(v.scale) };
  } catch { return fallback; }
};

export const InteractiveComponents = ({ roomId }: InteractiveComponentsProps) => {
  const { t, language } = useTranslation();
  const quranAudio = useQuranAudio();
  const [dragState, setDragState] = useState<string | null>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const dragStartPos = useRef<Position>({ x: 0, y: 0 });
  const dragOffsetRef = useRef<Position>({ x: 0, y: 0 });
  const [showPrayerTimes, setShowPrayerTimes] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showQuran, setShowQuran] = useState(false);
  const [showBukhariHadith, setShowBukhariHadith] = useState(false);
  const [showMuslimHadith, setShowMuslimHadith] = useState(false);
  const [showSoundControls, setShowSoundControls] = useState(false);

  // Component states with room-specific storage keys

  // Grid layout: each widget ~90px wide, ~100px tall, 10px gap
  // Row 1 (y=200): Sound Controls, Prayer Mat
  // Row 2 (y=310): Quran, Bukhari, Muslim
  // Row 3 (y=420): Clock, Calendar

  const [clock, setClock] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`clock-${roomId}`, {
      position: isMobile ? { x: 10, y: 80 } : { x: 30, y: 30 },
      visible: true, scale: 1
    });
  });

  const [calendar, setCalendar] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`calendar-${roomId}`, {
      position: isMobile ? { x: 80, y: 80 } : { x: 170, y: 30 },
      visible: true, scale: 1
    });
  });

  const [prayerMat, setPrayerMat] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`prayerMat-${roomId}`, {
      position: isMobile ? { x: 165, y: 80 } : { x: 300, y: 30 },
      visible: true, scale: 1
    });
  });

  const [quran, setQuran] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`quran-${roomId}`, {
      position: isMobile ? { x: 10, y: 170 } : { x: 30, y: 160 },
      visible: true, scale: 1
    });
  });

  const [bukhariBook, setBukhariBook] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`bukhariBook-${roomId}`, {
      position: isMobile ? { x: 80, y: 170 } : { x: 170, y: 160 },
      visible: true, scale: 1
    });
  });

  const [muslimBook, setMuslimBook] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`muslimBook-${roomId}`, {
      position: isMobile ? { x: 150, y: 170 } : { x: 300, y: 160 },
      visible: true, scale: 1
    });
  });

  const [soundControls, setSoundControls] = useState<ComponentState>(() => {
    const isMobile = window.innerWidth < 640;
    return loadComponentState(`soundControls-${roomId}`, {
      position: isMobile ? { x: 250, y: 80 } : { x: 430, y: 30 },
      visible: true, scale: 1
    });
  });

  const [calendarTime] = useState(new Date()); // static for calendar date display

  // Keep a ref to all positions for stable saveAllPositions
  const positionsRef = useRef({ clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls });
  positionsRef.current = { clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls };

  // Save to localStorage only on mouseUp (end of drag) — stable callback
  const saveAllPositions = useCallback(() => {
    const p = positionsRef.current;
    localStorage.setItem(`clock-${roomId}`, JSON.stringify(p.clock));
    localStorage.setItem(`calendar-${roomId}`, JSON.stringify(p.calendar));
    localStorage.setItem(`prayerMat-${roomId}`, JSON.stringify(p.prayerMat));
    localStorage.setItem(`quran-${roomId}`, JSON.stringify(p.quran));
    localStorage.setItem(`bukhariBook-${roomId}`, JSON.stringify(p.bukhariBook));
    localStorage.setItem(`muslimBook-${roomId}`, JSON.stringify(p.muslimBook));
    localStorage.setItem(`soundControls-${roomId}`, JSON.stringify(p.soundControls));
  }, [roomId]);

  // Persist every adjustment (drag or visibility) for THIS room only,
  // so it survives leaving, choosing another room, and refreshing.
  useEffect(() => { saveAllPositions(); },
    [clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls, saveAllPositions]);

  const handleMouseDown = (e: React.MouseEvent, componentId: string, currentPosition: Position) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    setHasDragged(false);
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    setDragState(componentId);
    e.preventDefault();
  };

  const handleTouchStart = (e: React.TouchEvent, componentId: string, currentPosition: Position) => {
    const touch = e.touches[0];
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
    setHasDragged(false);
    dragStartPos.current = { x: touch.clientX, y: touch.clientY };
    setDragState(componentId);
    e.preventDefault();
  };

  // --- Corner-drag resizing (persisted per room/widget via ComponentState.scale) ---
  const [resizeId, setResizeId] = useState<string | null>(null);
  const resizeRef = useRef<{ id: string; startX: number; startY: number; startScale: number } | null>(null);
  const setterFor = (id: string) => ({
    clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
    quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
    soundControls: setSoundControls
  } as Record<string, React.Dispatch<React.SetStateAction<ComponentState>>>)[id];

  const startResize = (id: string, clientX: number, clientY: number, currentScale: number) => {
    resizeRef.current = { id, startX: clientX, startY: clientY, startScale: currentScale };
    setHasDragged(true); // suppress click-to-open after resizing
    setResizeId(id);
  };
  const resizeMouseDown = (id: string, currentScale: number) => (e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault(); startResize(id, e.clientX, e.clientY, currentScale);
  };
  const resizeTouchStart = (id: string, currentScale: number) => (e: React.TouchEvent) => {
    e.stopPropagation(); e.preventDefault();
    startResize(id, e.touches[0].clientX, e.touches[0].clientY, currentScale);
  };

  useEffect(() => {
    if (!resizeId) return;
    const apply = (clientX: number, clientY: number) => {
      const r = resizeRef.current; if (!r) return;
      const delta = ((clientX - r.startX) + (clientY - r.startY)) / 2;
      const setter = setterFor(r.id);
      if (setter) setter(prev => ({ ...prev, scale: clampScale(r.startScale + delta / 90) }));
    };
    const onMove = (e: MouseEvent) => apply(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); apply(e.touches[0].clientX, e.touches[0].clientY); };
    const onEnd = () => { resizeRef.current = null; setResizeId(null); saveAllPositions(); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resizeId, saveAllPositions]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    // If mouse moved more than 5px, consider it a drag (not a click)
    const dx = e.clientX - dragStartPos.current.x;
    const dy = e.clientY - dragStartPos.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setHasDragged(true);
    }

    const newPosition = {
      x: e.clientX - dragOffsetRef.current.x,
      y: e.clientY - dragOffsetRef.current.y
    };

    // Constrain to viewport
    const constrainedPosition = {
      x: Math.max(0, Math.min(window.innerWidth - 50, newPosition.x)),
      y: Math.max(0, Math.min(window.innerHeight - 50, newPosition.y))
    };

    // We need to read dragState from the closure, but since this is only
    // attached when dragState is set, we use a ref
    const setterMap: Record<string, React.Dispatch<React.SetStateAction<ComponentState>>> = {
      clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
      quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
      soundControls: setSoundControls
    };
    // dragState is captured in closure via the useEffect that attaches this
    // We store it in a ref to keep handleMouseMove stable
    const setter = setterMap[dragStateRef.current || ''];
    if (setter) {
      setter(prev => ({ ...prev, position: constrainedPosition }));
    }
  }, []);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    e.preventDefault(); // Prevent default scrolling behavior
    const touch = e.touches[0];
    const dx = touch.clientX - dragStartPos.current.x;
    const dy = touch.clientY - dragStartPos.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setHasDragged(true);
    }

    const newPosition = {
      x: touch.clientX - dragOffsetRef.current.x,
      y: touch.clientY - dragOffsetRef.current.y
    };

    const constrainedPosition = {
      x: Math.max(0, Math.min(window.innerWidth - 50, newPosition.x)),
      y: Math.max(0, Math.min(window.innerHeight - 50, newPosition.y))
    };

    const setterMap: Record<string, React.Dispatch<React.SetStateAction<ComponentState>>> = {
      clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
      quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
      soundControls: setSoundControls
    };
    const setter = setterMap[dragStateRef.current || ''];
    if (setter) {
      setter(prev => ({ ...prev, position: constrainedPosition }));
    }
  }, []);

  const dragStateRef = useRef<string | null>(null);

  const handleMouseUp = useCallback(() => {
    if (dragStateRef.current) {
      saveAllPositions();
    }
    dragStateRef.current = null;
    setDragState(null);
  }, [saveAllPositions]);

  const handleTouchEnd = useCallback(() => {
    if (dragStateRef.current) {
      saveAllPositions();
    }
    dragStateRef.current = null;
    setDragState(null);
  }, [saveAllPositions]);

  useEffect(() => {
    if (dragState) {
      dragStateRef.current = dragState;
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove);
      document.addEventListener('touchend', handleTouchEnd);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
      };
    }
  }, [dragState, handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd]);

  // Stable onClose callbacks for memoized children
  const closeQuran = useCallback(() => setShowQuran(false), []);
  const closeBukhariHadith = useCallback(() => setShowBukhariHadith(false), []);
  const closeMuslimHadith = useCallback(() => setShowMuslimHadith(false), []);
  const closeSoundControls = useCallback(() => setShowSoundControls(false), []);
  const closePrayerTimes = useCallback(() => setShowPrayerTimes(false), []);
  const closeCalendar = useCallback(() => setShowCalendar(false), []);

  return (
    <>
      {/* Hidden toggle buttons for InteractiveControlsMenu */}
      <button id={`toggle-clock-${roomId}`} className="hidden" onClick={() => setClock(prev => ({ ...prev, visible: !prev.visible }))} />

      {/* Clock Widget — isolated component with its own timer */}
      {clock.visible && (
        <ClockWidget
          position={clock.position}
          scale={clock.scale}
          isDragging={dragState === 'clock'}
          onMouseDown={(e) => handleMouseDown(e, 'clock', clock.position)}
          onTouchStart={(e) => handleTouchStart(e, 'clock', clock.position)}
          onResizeMouseDown={resizeMouseDown('clock', clock.scale)}
          onResizeTouchStart={resizeTouchStart('clock', clock.scale)}
        />
      )}

      {/* Calendar Component */}
      {calendar.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: calendar.position.x,
            top: calendar.position.y,
            transform: `scale(${calendar.scale * (dragState === 'calendar' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'calendar', calendar.position)}
          onTouchStart={(e) => handleTouchStart(e, 'calendar', calendar.position)}
          onClick={() => { if (!hasDragged) setShowCalendar(true); }}
        >
          <div className="w-14 h-16 sm:w-20 sm:h-24 bg-gradient-to-br from-red-600 to-red-800 rounded-lg shadow-lg border border-red-900 hover:shadow-xl transition-shadow">
            <div className="h-4 sm:h-5 bg-red-900 rounded-t-lg flex items-center justify-center">
              <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-red-300 rounded-full"></div>
            </div>
            <div className="p-1 sm:p-2 text-white text-center">
              <div className="text-[10px] sm:text-xs font-bold">{calendarTime.toLocaleDateString(language, { month: 'short' }).toUpperCase()}</div>
              <div className="text-base sm:text-xl font-bold leading-none">{calendarTime.getDate()}</div>
              <div className="text-[10px] sm:text-xs">{calendarTime.getFullYear()}</div>
            </div>
            <ResizeHandle onMouseDown={resizeMouseDown('calendar', calendar.scale)} onTouchStart={resizeTouchStart('calendar', calendar.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.calendar.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Prayer Mat Component */}
      {prayerMat.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: prayerMat.position.x,
            top: prayerMat.position.y,
            transform: `scale(${prayerMat.scale * (dragState === 'prayerMat' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'prayerMat', prayerMat.position)}
          onTouchStart={(e) => handleTouchStart(e, 'prayerMat', prayerMat.position)}
          onClick={() => { if (!hasDragged) setShowPrayerTimes(true); }}
        >
          <div className="w-16 h-14 sm:w-28 sm:h-20 bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-800 rounded-lg shadow-lg border-2 border-emerald-900 relative overflow-hidden hover:shadow-xl transition-shadow">
            {/* Prayer mat pattern */}
            <div className="absolute inset-1 border border-emerald-400 rounded">
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                <div className="w-6 h-6 sm:w-10 sm:h-10 border border-emerald-300 rounded-full opacity-60"></div>
                <div className="absolute top-1/2 left-1/2 w-3 h-3 sm:w-5 sm:h-5 border border-emerald-200 rounded-full transform -translate-x-1/2 -translate-y-1/2 opacity-80"></div>
              </div>
              {/* Decorative corners */}
              <div className="absolute top-0 left-0 w-2 h-2 sm:w-3 sm:h-3 border-r border-b border-emerald-300 opacity-60"></div>
              <div className="absolute top-0 right-0 w-2 h-2 sm:w-3 sm:h-3 border-l border-b border-emerald-300 opacity-60"></div>
              <div className="absolute bottom-0 left-0 w-2 h-2 sm:w-3 sm:h-3 border-r border-t border-emerald-300 opacity-60"></div>
              <div className="absolute bottom-0 right-0 w-2 h-2 sm:w-3 sm:h-3 border-l border-t border-emerald-300 opacity-60"></div>
            </div>
            <ResizeHandle onMouseDown={resizeMouseDown('prayerMat', prayerMat.scale)} onTouchStart={resizeTouchStart('prayerMat', prayerMat.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.prayers.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Quran Component */}
      {quran.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: quran.position.x,
            top: quran.position.y,
            transform: `scale(${quran.scale * (dragState === 'quran' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'quran', quran.position)}
          onTouchStart={(e) => handleTouchStart(e, 'quran', quran.position)}
          onClick={() => { if (!hasDragged) setShowQuran(true); }}
        >
          <div className="relative">
            <div className="w-14 h-16 sm:w-20 sm:h-24 bg-gradient-to-br from-amber-800 via-amber-700 to-amber-900 rounded-lg shadow-lg border border-amber-950 relative overflow-hidden hover:shadow-xl transition-shadow">
              {/* Book spine effect */}
              <div className="absolute left-0 top-0 bottom-0 w-0.5 sm:w-1 bg-amber-950"></div>
              {/* Cover design */}
              <div className="absolute inset-2 border border-amber-400 rounded opacity-60">
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-amber-200 text-[10px] sm:text-sm font-bold">
                  القرآن
                </div>
              </div>
              {/* Decorative elements */}
              <div className="absolute top-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-amber-300 opacity-80"></div>
              <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-amber-300 opacity-80"></div>
              {/* Playing indicator */}
              {quranAudio.isPlaying && (
                <div className="absolute top-1 right-1 bg-green-500 rounded-full p-1 animate-pulse">
                  <Play className="w-2 h-2 sm:w-3 sm:h-3 text-white fill-white" />
                </div>
              )}
            </div>
            {/* Pages effect */}
            <div className="absolute top-0.5 right-0.5 w-18 h-22 bg-cream-100 rounded-r-lg border-r border-t border-b border-amber-200 opacity-30"></div>
            <ResizeHandle onMouseDown={resizeMouseDown('quran', quran.scale)} onTouchStart={resizeTouchStart('quran', quran.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.quran.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Bukhari Hadith Book Component */}
      {bukhariBook.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: bukhariBook.position.x,
            top: bukhariBook.position.y,
            transform: `scale(${bukhariBook.scale * (dragState === 'bukhariBook' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'bukhariBook', bukhariBook.position)}
          onTouchStart={(e) => handleTouchStart(e, 'bukhariBook', bukhariBook.position)}
          onClick={() => { if (!hasDragged) setShowBukhariHadith(true); }}
        >
          <div className="relative">
            <div className="w-14 h-16 sm:w-20 sm:h-24 bg-gradient-to-br from-green-800 via-green-700 to-green-900 rounded-lg shadow-lg border border-green-950 relative overflow-hidden hover:shadow-xl transition-shadow">
              {/* Book spine effect */}
              <div className="absolute left-0 top-0 bottom-0 w-0.5 sm:w-1 bg-green-950"></div>
              {/* Cover design */}
              <div className="absolute inset-2 border border-green-400 rounded opacity-60">
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-green-200 text-[10px] sm:text-sm font-bold text-center">
                  البخاري
                </div>
              </div>
              {/* Decorative elements */}
              <div className="absolute top-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-green-300 opacity-80"></div>
              <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-green-300 opacity-80"></div>
            </div>
            {/* Pages effect */}
            <div className="absolute top-0.5 right-0.5 w-18 h-22 bg-cream-100 rounded-r-lg border-r border-t border-b border-green-200 opacity-30"></div>
            <ResizeHandle onMouseDown={resizeMouseDown('bukhariBook', bukhariBook.scale)} onTouchStart={resizeTouchStart('bukhariBook', bukhariBook.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.bukhari.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Muslim Hadith Book Component */}
      {muslimBook.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: muslimBook.position.x,
            top: muslimBook.position.y,
            transform: `scale(${muslimBook.scale * (dragState === 'muslimBook' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'muslimBook', muslimBook.position)}
          onTouchStart={(e) => handleTouchStart(e, 'muslimBook', muslimBook.position)}
          onClick={() => { if (!hasDragged) setShowMuslimHadith(true); }}
        >
          <div className="relative">
            <div className="w-14 h-16 sm:w-20 sm:h-24 bg-gradient-to-br from-blue-800 via-blue-700 to-blue-900 rounded-lg shadow-lg border border-blue-950 relative overflow-hidden hover:shadow-xl transition-shadow">
              {/* Book spine effect */}
              <div className="absolute left-0 top-0 bottom-0 w-0.5 sm:w-1 bg-blue-950"></div>
              {/* Cover design */}
              <div className="absolute inset-2 border border-blue-400 rounded opacity-60">
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-blue-200 text-[10px] sm:text-sm font-bold text-center">
                  مسلم
                </div>
              </div>
              {/* Decorative elements */}
              <div className="absolute top-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-blue-300 opacity-80"></div>
              <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 w-8 h-0.5 bg-blue-300 opacity-80"></div>
            </div>
            {/* Pages effect */}
            <div className="absolute top-0.5 right-0.5 w-18 h-22 bg-cream-100 rounded-r-lg border-r border-t border-b border-blue-200 opacity-30"></div>
            <ResizeHandle onMouseDown={resizeMouseDown('muslimBook', muslimBook.scale)} onTouchStart={resizeTouchStart('muslimBook', muslimBook.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.muslim.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Sound Controls Component */}
      {soundControls.visible && (
        <div
          className="absolute cursor-move z-30 select-none"
          style={{
            left: soundControls.position.x,
            top: soundControls.position.y,
            transform: `scale(${soundControls.scale * (dragState === 'soundControls' ? 1.05 : 1)})`, transformOrigin: 'top left',
            touchAction: 'none'
          }}
          onMouseDown={(e) => handleMouseDown(e, 'soundControls', soundControls.position)}
          onTouchStart={(e) => handleTouchStart(e, 'soundControls', soundControls.position)}
          onClick={() => { if (!hasDragged) setShowSoundControls(true); }}
        >
          <div className="w-14 h-16 sm:w-20 sm:h-24 bg-gradient-to-br from-purple-600 to-purple-800 rounded-lg shadow-lg border border-purple-900 hover:shadow-xl transition-shadow">
            <div className="h-4 sm:h-5 bg-purple-900 rounded-t-lg flex items-center justify-center">
              <Volume2 className="w-3 h-3 sm:w-4 sm:h-4 text-purple-300" />
            </div>
            <div className="p-1 sm:p-2 text-white text-center flex flex-col items-center justify-center" style={{ height: 'calc(100% - 16px)' }}>
              <div className="text-[8px] sm:text-[10px] font-bold leading-tight">{t('sound.controls')}</div>
            </div>
            <ResizeHandle onMouseDown={resizeMouseDown('soundControls', soundControls.scale)} onTouchStart={resizeTouchStart('soundControls', soundControls.scale)} />
            {/* Tooltip */}
            <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 bg-black/80 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity">
              {t('component.sound.tooltip')}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <PrayerTimes isOpen={showPrayerTimes} onClose={closePrayerTimes} />
      <IslamicCalendar isOpen={showCalendar} onClose={closeCalendar} />
      <QuranReader isVisible={showQuran} onClose={closeQuran} />
      <HadithReader isVisible={showBukhariHadith} onClose={closeBukhariHadith} collection="bukhari" />
      <HadithReader isVisible={showMuslimHadith} onClose={closeMuslimHadith} collection="muslim" />
      <SoundControls roomId={roomId} isVisible={showSoundControls} onClose={closeSoundControls} />

      {/* Global visibility controls - exposed via custom event */}
      <div className="hidden">

        <button
          id={`toggle-calendar-${roomId}`}
          onClick={() => setCalendar(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-prayerMat-${roomId}`}
          onClick={() => setPrayerMat(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-quran-${roomId}`}
          onClick={() => setQuran(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-bukhariBook-${roomId}`}
          onClick={() => setBukhariBook(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-muslimBook-${roomId}`}
          onClick={() => setMuslimBook(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-soundControls-${roomId}`}
          onClick={() => setSoundControls(prev => ({ ...prev, visible: !prev.visible }))}
        />
      </div>
    </>
  );
};