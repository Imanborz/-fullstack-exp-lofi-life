import { useMemo } from 'react';
import type { EffectTag } from '@/lib/rooms';

/** Where the fire sits in each fireplace room's 16:9 image (percent:
 *  x = centre of the firebox, y = base of the flames/logs, w = width).
 *  Audited full-size against each room image 2026-12-28. The overlay
 *  lives inside the same 16:9 cover stage as the background image
 *  (Room.tsx), so these percentages stay glued to the firebox at any
 *  viewport aspect ratio. */
const FIREPLACE_POS: Record<string, { x: number; y: number; w: number }> = {
  // bounds (left–right, top, log base) measured on gridded images;
  // x = firebox centre, y = log base. w is HALF the opening-relative
  // width used before: the clip is near-square (352x368), so on the
  // 16:9 stage its height is ~1.86x w in image-height percent — at
  // w=11 the flames spanned the whole opening and spilled over the
  // stones. At these widths flame height is ~7–11% of image height,
  // sitting on the logs with tips well below the opening top.
  // Verified by compositing a clip frame into all 7 rooms.
  'living-room': { x: 65.1, y: 68, w: 5.25 },        // 57–71.5, top 50
  'winter-fireplace': { x: 53.8, y: 60, w: 5.5 },    // 45–60.5, top 40
  'snowy-cabin-window': { x: 29.3, y: 63, w: 4.25 }, // 23–34.5, top 49
  'ski-lodge': { x: 55.4, y: 63.5, w: 3.75 },          // 50–60, top 47
  'campfire-night': { x: 50.1, y: 78.5, w: 4 },        // pit 43–55, top 69
  'forest-cabin': { x: 12.6, y: 74, w: 5.25 },       // 4.5–19, top 50
  'mountain-lodge': { x: 13.0, y: 68, w: 5.75 },     // 3.5–20, top 45
};
const DEFAULT_FIRE = { x: 50, y: 82, w: 5.5 };

/** Real fire footage (Coverr, royalty-free; see public/fx/CREDITS.md)
 *  screen-blended over the painted fireplace, feather-masked at the
 *  edges, with a subtle warm glow pulse. No CSS flames.
 *  Twin instances side by side (Iman 2026-12-28: single fire left a
 *  gap on the right, and ±35% still left a big right gap in his
 *  living-room video): each scaled 1.15x, centres offset ±55% of
 *  the scaled width from the firebox centre. Combined span =
 *  2.1 x 1.15w = 2.42w, filling most of the log width while still
 *  inside every measured firebox bound above (tightest cases:
 *  living-room 58.0–70.6 within 57–71.5, ski-lodge 50.5–59.5
 *  within 50–60, snowy-cabin 23.7–33.9 within 23–34.5). Flame
 *  height ~1.86 x 1.15w = 2.14w in image-height percent (8–12%),
 *  tips still well below every opening top. The right instance is
 *  mirrored and time-offset so the two don't move in sync. */
const FireplaceFx = ({ roomId }: { roomId?: string }) => {
  const pos = (roomId && FIREPLACE_POS[roomId]) || DEFAULT_FIRE;
  const fw = pos.w * 1.15;
  const off = fw * 0.55;
  const fire = (cx: number, mirrored: boolean) => (
    <video
      key={mirrored ? 'r' : 'l'}
      className="fx-fire-video"
      style={{
        left: `${cx}%`, top: `${pos.y}%`, width: `${fw}%`,
        ...(mirrored ? { transform: 'translate(-50%,-100%) scaleX(-1)' } : {}),
      }}
      autoPlay muted loop playsInline preload="auto" aria-hidden
      poster="/fx/fire-poster.jpg"
      onLoadedMetadata={mirrored ? (e) => { e.currentTarget.currentTime = 3.7; } : undefined}
    >
      <source src="/fx/fire-loop.webm" type="video/webm" />
      <source src="/fx/fire-loop.mp4" type="video/mp4" />
    </video>
  );
  return (
    <>
      <div className="fx-firelight" style={{ background: `radial-gradient(ellipse 40% 36% at ${pos.x}% ${pos.y - 6}%, rgba(255,150,60,.18), transparent 70%)` }} />
      {fire(pos.x - off, false)}
      {fire(pos.x + off, true)}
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
