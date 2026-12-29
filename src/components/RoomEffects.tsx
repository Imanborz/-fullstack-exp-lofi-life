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
  // Cities v2 (2026-12-29): measured firebox bounds, twin span inside
  // opening, right-shifted, tips below opening top; composite-verified.
  'amsterdam': { x: 67.6, y: 66.7, w: 1.58 },      // glass stove 65.2-69.6 top59
  'andorra-la-vella': { x: 39.1, y: 51.0, w: 2.09 }, // glass stove 35.9-41.7 top43.3
  'dublin': { x: 83.2, y: 74, w: 4.68 },           // 76-89 top52
  'kabul': { x: 69.6, y: 66, w: 1.08 },            // stove 68-71 top60
  'london-rain': { x: 29.4, y: 62, w: 5.4 },       // 21-36 top44
  'moscow-snow': { x: 18.5, y: 72, w: 3.1 },       // tiled stove 13.8-22.4 top59.2
  'oslo': { x: 25.6, y: 53.5, w: 4.25 },           // 19-30.8 top42.2
  'ottawa': { x: 12.9, y: 66.5, w: 2.3 },          // wood stove 9.4-15.8 top57
  'paris': { x: 26.3, y: 71.5, w: 5.15 },          // 18.3-32.6 top52
  'sarajevo': { x: 92.8, y: 65.9, w: 1.69 },       // stove 90.2-94.9 top57.1
  'skopje': { x: 87.4, y: 64.6, w: 1.84 },         // stove 84.6-89.7 top55.6
  'tallinn': { x: 76.6, y: 66.8, w: 2.12 },        // stove 73.4-79.3 top57.1
  'thimphu': { x: 67.0, y: 67.5, w: 0.97 },        // stove 65.6-68.3 top62.2
  'ulaanbaatar': { x: 46.8, y: 62.8, w: 0.97 },    // stove 45.4-48.1 top57.5
  'vilnius': { x: 15.0, y: 59.8, w: 1.84 },        // stove 12.2-17.3 top48.8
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

/** Rain only falls OUTSIDE: window/outside areas per rain room
 *  (percent rects [x1,y1,x2,y2] of the 16:9 image, audited on
 *  gridded contact sheets 2026-12-29). Rain drops render inside
 *  overflow-hidden containers clipped to these rects, so rain
 *  never falls inside a closed room (Iman: Bedroom rain was
 *  falling indoors). A rain room with no entry gets no rain. */
const RAIN_WINDOWS: Record<string, [number, number, number, number][]> = {
  'bedroom': [[0, 0, 18, 58]],
  'living-room': [[0, 0, 20, 45]],
  'night-train-cabin': [[52, 2, 88, 42]],
  'rainy-attic': [[42, 0, 74, 42]],
  'thunderstorm-room': [[2, 2, 38, 68]],
  'treehouse': [[0, 0, 52, 62]],           // open balcony/outside
  'fishing-dock-cabin': [[58, 5, 100, 72]],
  'surf': [[18, 5, 68, 68]],
  'car-garage': [[68, 5, 100, 52]],
  'amsterdam': [[0, 0, 40, 55]],
  'bandar-seri-begawan': [[48, 3, 96, 52]],
  'brussels': [[68, 0, 100, 58]],
  'dhaka': [[3, 5, 38, 78]],
  'dublin': [[2, 0, 40, 68]],
  'georgia': [[38, 3, 100, 62]],
  'hong-kong': [[2, 5, 20, 70], [62, 12, 96, 62]],
  'jakarta': [[38, 10, 68, 62]],
  'kuala-lumpur': [[28, 8, 66, 58]],
  'london-rain': [[58, 0, 90, 55]],
  'seoul-rain': [[32, 5, 92, 50]],
  'taipei': [[35, 5, 86, 72]],
  'cozy-bus': [[48, 0, 100, 72]],
  'noisy-bus': [[5, 12, 72, 62], [82, 25, 100, 58]],
  'full-tram': [[62, 0, 100, 72]],
};

/** Snow only falls OUTSIDE too: window/outside areas per snow room
 *  (percent rects [x1,y1,x2,y2] of the 16:9 image, audited on
 *  gridded contact sheets 2026-12-29). Flakes render inside
 *  overflow-hidden containers clipped to these rects, so snow
 *  never falls inside a closed room. Balcony/outside rooms
 *  (Antarctica, Iceland, Swiss Alps) clip to the open-air area,
 *  excluding the cabin wall. A snow room with no entry gets
 *  no snow. */
const SNOW_WINDOWS: Record<string, [number, number, number, number][]> = {
  'snowy-cabin-window': [[45, 5, 72, 62], [74, 5, 84, 62]],
  'winter-fireplace': [[0, 0, 25, 58], [27, 5, 34, 52]],
  'ice-hockey': [[0, 0, 20, 52]],
  'ski-lodge': [[3, 5, 29, 65], [31, 10, 38, 62]],
  'mountain-lodge': [[43, 15, 49, 52], [52, 8, 96, 58]],
  'andorra-la-vella': [[7, 12, 24, 52], [63, 10, 93, 42]],
  'astana': [[33, 6, 43, 55], [45, 3, 76, 58]],
  'copenhagen': [[10, 0, 58, 56]],
  'helsinki': [[14, 7, 84, 54]],
  'kabul': [[21, 25, 27, 52], [29, 12, 57, 54]],
  'minsk': [[48, 0, 100, 52]],
  'moscow-snow': [[41, 16, 49, 58], [51, 12, 87, 60]],
  'new-york-snow': [[0, 15, 55, 64]],
  'oslo': [[44, 8, 96, 62]],
  'ottawa': [[49, 4, 79, 52]],
  'reykjavik': [[34, 3, 95, 58]],
  'sarajevo': [[8, 14, 38, 62]],
  'stockholm': [[0, 0, 61, 68]],
  'tallinn': [[1, 6, 20, 55], [32, 11, 42, 46]],
  'ulaanbaatar': [[65, 4, 96, 58]],
  'vilnius': [[20, 8, 47, 48]],
  'antarctica-aurora': [[18, 0, 100, 100]], // open balcony/outside
  'iceland-northern-lights': [[18, 0, 100, 100]], // open balcony/outside
  'swiss-alps': [[0, 28, 18, 62], [20, 10, 100, 100]], // open balcony/outside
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
      {effects.includes('rain') && (roomId ? RAIN_WINDOWS[roomId] ?? [] : []).map(([x1, y1, x2, y2], ri) => (
        <div key={`rw${ri}`} className="absolute overflow-hidden" style={{ left: `${x1}%`, top: `${y1}%`, width: `${x2 - x1}%`, height: `${y2 - y1}%` }}>
          {drops.map((d, i) => (
            <span key={`r${i}`} className="fx-rain" style={{ left: `${d.left}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s` }} />
          ))}
        </div>
      ))}
      {effects.includes('snow') && (roomId ? SNOW_WINDOWS[roomId] ?? [] : []).map(([x1, y1, x2, y2], ri) => (
        <div key={`sw${ri}`} className="absolute overflow-hidden" style={{ left: `${x1}%`, top: `${y1}%`, width: `${x2 - x1}%`, height: `${y2 - y1}%` }}>
          {flakes.slice(0, Math.max(10, Math.min(flakes.length, Math.round(flakes.length * (x2 - x1) / 70)))).map((f, i) => (
            <span key={`s${i}`} className="fx-snow" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }} />
          ))}
        </div>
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
