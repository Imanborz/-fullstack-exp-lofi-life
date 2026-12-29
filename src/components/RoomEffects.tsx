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
  // Tightened 2026-12-29 (Iman: rain fell over the plant): every rect
  // sits strictly inside a glass pane — inset from frames/mullions/
  // curtains, split where a frame or indoor object (plant, lamp,
  // sofa, desk) crosses the glass, and stopping above sill objects.
  'bedroom': [[1, 2, 8, 40], [10, 2, 16, 40]],
  'living-room': [[2, 2, 10, 40], [12, 2, 19, 38]],
  'night-train-cabin': [[32, 6, 50, 42], [52, 6, 60, 33], [61, 6, 85, 42]],
  'rainy-attic': [[36, 16, 60, 34]], // slanted skylight: conservative inner rect
  'thunderstorm-room': [[4, 4, 17, 60], [19, 4, 32, 60]],
  'treehouse': [[2, 10, 24, 48], [26, 10, 46, 48]], // open balcony, above railing
  'fishing-dock-cabin': [[44, 7, 56, 52], [60, 7, 74, 60], [78, 7, 97, 64]],
  'surf': [[16, 7, 38, 60], [42, 7, 62, 56]],
  'car-garage': [[76, 7, 85, 38], [89, 7, 98, 38]],
  'amsterdam': [[7, 4, 14, 50], [17, 4, 26, 50], [30, 4, 39, 50]],
  'bandar-seri-begawan': [[40, 8, 46, 48], [50, 8, 66, 48], [78, 8, 92, 40]],
  'brussels': [[60, 4, 72, 56], [76, 4, 88, 56], [92, 4, 98, 56]],
  'dhaka': [[5, 6, 16, 66], [20, 6, 28, 66], [32, 6, 35, 60]],
  'dublin': [[5, 4, 18, 54], [22, 4, 34, 54]],
  'georgia': [[34, 6, 60, 44], [44, 46, 60, 56], [64, 6, 95, 54]],
  'hong-kong': [[4, 8, 9, 60], [11, 8, 18, 60], [42, 14, 56, 54], [60, 14, 74, 50]],
  'jakarta': [[60, 14, 72, 44], [76, 14, 88, 58]],
  'kuala-lumpur': [[10, 10, 22, 52], [26, 10, 42, 52], [46, 10, 62, 52]],
  'london-rain': [[56, 4, 62, 52], [66, 4, 74, 52], [78, 4, 84, 52]],
  'seoul-rain': [[32, 7, 50, 52], [54, 7, 72, 52], [76, 7, 90, 52]],
  'taipei': [[46, 8, 60, 38], [62, 8, 92, 60]],
  'cozy-bus': [[36, 14, 46, 42], [54, 4, 72, 50], [76, 4, 98, 62]],
  'noisy-bus': [[6, 16, 16, 52], [20, 16, 32, 52], [36, 18, 48, 50], [52, 20, 55, 48], [59, 20, 62, 48], [84, 28, 92, 52], [94, 28, 99, 52]],
  'full-tram': [[52, 20, 58, 64], [64, 6, 70, 66], [74, 6, 86, 66], [90, 6, 98, 66]],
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
  // Tightened 2026-12-29 like RAIN_WINDOWS: strictly inside glass
  // panes, split at mullions/curtains/indoor objects, above sill
  // objects. Balcony rooms clip to open air above the railing/deck.
  'snowy-cabin-window': [[46, 7, 58, 50], [62, 7, 70, 54], [74, 7, 82, 54]],
  'winter-fireplace': [[3, 4, 16, 52], [20, 6, 26, 48]],
  'ice-hockey': [[2, 4, 8, 48], [10, 4, 17, 48]],
  'ski-lodge': [[5, 7, 26, 58], [30, 12, 36, 58]],
  'mountain-lodge': [[44, 18, 48, 48], [54, 10, 94, 50]],
  'andorra-la-vella': [[9, 14, 15, 46], [64, 12, 92, 38]],
  'astana': [[46, 6, 74, 52]],
  'copenhagen': [[13, 4, 22, 50], [26, 4, 30, 18], [26, 22, 38, 50], [42, 4, 52, 50]],
  'helsinki': [[16, 24, 34, 48], [38, 10, 56, 48], [60, 10, 82, 48]],
  'kabul': [[21, 27, 26, 46], [30, 14, 42, 50], [46, 14, 56, 50]],
  'minsk': [[56, 4, 66, 44], [70, 4, 97, 48]],
  'moscow-snow': [[38, 18, 48, 52], [52, 14, 90, 54]],
  'new-york-snow': [[3, 14, 12, 56], [16, 14, 26, 56], [30, 14, 40, 50]],
  'oslo': [[44, 10, 66, 56], [70, 10, 95, 56]],
  'ottawa': [[50, 8, 60, 46], [64, 8, 78, 46]],
  'reykjavik': [[36, 6, 62, 48], [66, 6, 94, 48]],
  'sarajevo': [[10, 16, 22, 54], [26, 16, 36, 54]],
  'stockholm': [[3, 4, 18, 58], [22, 4, 40, 58], [44, 4, 58, 58]],
  'tallinn': [[3, 8, 16, 50], [34, 13, 40, 42]],
  'ulaanbaatar': [[66, 8, 80, 52], [84, 8, 94, 52]],
  'vilnius': [[22, 12, 32, 42], [36, 12, 45, 42]],
  'antarctica-aurora': [[20, 4, 98, 50]], // open balcony, above railing/deck
  'iceland-northern-lights': [[20, 4, 98, 60], [60, 62, 96, 90]],
  'swiss-alps': [[2, 30, 16, 56], [22, 14, 98, 58]],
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
