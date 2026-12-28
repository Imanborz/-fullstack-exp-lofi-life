import { useMemo } from 'react';
import type { EffectTag } from '@/lib/rooms';

/** Where the fire sits in each fireplace room's 16:9 image (percent:
 *  x = centre of the firebox, y = base of the flames/logs, w = width).
 *  Audited full-size against each room image 2026-12-28. The overlay
 *  lives inside the same 16:9 cover stage as the background image
 *  (Room.tsx), so these percentages stay glued to the firebox at any
 *  viewport aspect ratio. */
const FIREPLACE_POS: Record<string, { x: number; y: number; w: number }> = {
  'living-room': { x: 62, y: 69, w: 10 },
  'winter-fireplace': { x: 53, y: 63, w: 11 },
  'snowy-cabin-window': { x: 25.5, y: 64, w: 10 },
  'ski-lodge': { x: 52, y: 64, w: 9.5 },
  'campfire-night': { x: 46.5, y: 80, w: 9 },
  'forest-cabin': { x: 11.5, y: 77, w: 13 },
  'mountain-lodge': { x: 12, y: 72, w: 12.5 },
};
const DEFAULT_FIRE = { x: 50, y: 82, w: 11 };

/** Real fire footage (Coverr, royalty-free; see public/fx/CREDITS.md)
 *  screen-blended over the painted fireplace, feather-masked at the
 *  edges, with a subtle warm glow pulse. No CSS flames. */
const FireplaceFx = ({ roomId }: { roomId?: string }) => {
  const pos = (roomId && FIREPLACE_POS[roomId]) || DEFAULT_FIRE;
  return (
    <>
      <div className="fx-firelight" style={{ background: `radial-gradient(ellipse 40% 36% at ${pos.x}% ${pos.y - 6}%, rgba(255,150,60,.18), transparent 70%)` }} />
      <video
        className="fx-fire-video"
        style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: `${pos.w}%` }}
        autoPlay muted loop playsInline preload="auto" aria-hidden
        poster="/fx/fire-poster.jpg"
      >
        <source src="/fx/fire-loop.webm" type="video/webm" />
        <source src="/fx/fire-loop.mp4" type="video/mp4" />
      </video>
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
