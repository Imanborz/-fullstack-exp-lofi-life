import { useMemo } from 'react';
import type { EffectTag } from '@/lib/rooms';

/** Where the fire sits in each fireplace room's image (percent of the
 *  frame: x = centre of the firebox, y = base of the flames, w = width
 *  of the flame cluster). Audited against the room images 2026-12-28. */
const FIREPLACE_POS: Record<string, { x: number; y: number; w: number }> = {
  'living-room': { x: 43, y: 68, w: 11 },
  'winter-fireplace': { x: 68, y: 63, w: 12 },
  'snowy-cabin-window': { x: 20, y: 67, w: 11 },
  'ski-lodge': { x: 72, y: 65, w: 10 },
  'campfire-night': { x: 37, y: 79, w: 9 },
  'forest-cabin': { x: 11, y: 84, w: 13 },
  'mountain-lodge': { x: 38, y: 81, w: 13 },
};
const DEFAULT_FIRE = { x: 50, y: 82, w: 12 };

/** Animated wood fire: layered flickering flames, rising embers and a
 *  warm glow, blended over the painted fireplace (screen blend). */
const FireplaceFx = ({ roomId }: { roomId?: string }) => {
  const pos = (roomId && FIREPLACE_POS[roomId]) || DEFAULT_FIRE;
  const flames = useMemo(() => Array.from({ length: 7 }, (_, i) => ({
    left: 6 + i * 13.5, h: 52 + ((i * 29) % 44), delay: (i * 0.23) % 1.1, dur: 0.9 + ((i * 17) % 10) / 16,
  })), []);
  const embers = useMemo(() => Array.from({ length: 16 }, (_, i) => ({
    left: 12 + ((i * 37.3) % 76), size: 2 + (i % 3), delay: (i * 0.47) % 3.4, dur: 2.2 + ((i * 13) % 10) / 6,
    drift: ((i * 23) % 17) - 8,
  })), []);
  return (
    <>
      <div className="fx-firelight" style={{ background: `radial-gradient(ellipse 46% 42% at ${pos.x}% ${pos.y}%, rgba(255,150,60,.22), transparent 70%)` }} />
      <div className="fx-fireplace" style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${pos.w}%` }}>
        <div className="fx-fire-glow" />
        {flames.map((f, i) => (
          <span key={`f${i}`} className="fx-flame" style={{ left: `${f.left}%`, height: `${f.h}%`, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }} />
        ))}
        <div className="fx-ember-bed" />
        {embers.map((e, i) => (
          <span key={`e${i}`} className="fx-ember" style={{ left: `${e.left}%`, width: e.size, height: e.size, animationDelay: `${e.delay}s`, animationDuration: `${e.dur}s`, ['--drift' as string]: `${e.drift}px` }} />
        ))}
      </div>
    </>
  );
};

/** Subtle animated overlays (rain, snow, aurora, fireplace…) driven by
 *  the room's effect tags. Pure CSS, respects prefers-reduced-motion
 *  via the .room-fx media query in index.css. */
export const RoomEffects = ({ effects, roomId }: { effects: EffectTag[]; roomId?: string }) => {
  const drops = useMemo(() => Array.from({ length: 42 }, (_, i) => ({
    left: (i * 37.7) % 100, delay: (i * 0.37) % 2.4, dur: 0.9 + ((i * 13) % 10) / 14,
  })), []);
  const flakes = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    left: (i * 29.3) % 100, delay: (i * 0.83) % 9, dur: 7 + ((i * 17) % 10) / 1.6,
    size: 2 + (i % 4),
  })), []);
  const motes = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    left: 8 + ((i * 41.9) % 84), top: 18 + ((i * 23.7) % 62), delay: (i * 0.61) % 6,
  })), []);

  return (
    <div className="room-fx absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {effects.includes('rain') && drops.map((d, i) => (
        <span key={`r${i}`} className="fx-rain" style={{ left: `${d.left}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s` }} />
      ))}
      {effects.includes('snow') && flakes.map((f, i) => (
        <span key={`s${i}`} className="fx-snow" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }} />
      ))}
      {effects.includes('wind') && <div className="fx-wind" />}
      {effects.includes('fog') && <><div className="fx-fog" /><div className="fx-fog fx-fog-2" /></>}
      {effects.includes('aurora') && <div className="fx-aurora" />}
      {effects.includes('fireplace') && <FireplaceFx roomId={roomId} />}
      {effects.includes('waves') && <div className="fx-waves" />}
      {effects.includes('lightning') && <div className="fx-lightning" />}
      {(effects.includes('steam') || effects.includes('twinkle')) && motes.map((m, i) => (
        <span key={`m${i}`} className="fx-mote" style={{ left: `${m.left}%`, top: `${m.top}%`, animationDelay: `${m.delay}s` }} />
      ))}
    </div>
  );
};
