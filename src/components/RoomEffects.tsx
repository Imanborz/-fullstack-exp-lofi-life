import { useMemo } from 'react';
import type { EffectTag } from '@/lib/rooms';

/** Subtle animated overlays (rain, snow, aurora, firelight…) driven by
 *  the room's effect tags. Pure CSS, respects prefers-reduced-motion
 *  via the .room-fx media query in index.css. */
export const RoomEffects = ({ effects }: { effects: EffectTag[] }) => {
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
      {effects.includes('fireplace') && <div className="fx-firelight" />}
      {effects.includes('waves') && <div className="fx-waves" />}
      {effects.includes('lightning') && <div className="fx-lightning" />}
      {(effects.includes('steam') || effects.includes('twinkle')) && motes.map((m, i) => (
        <span key={`m${i}`} className="fx-mote" style={{ left: `${m.left}%`, top: `${m.top}%`, animationDelay: `${m.delay}s` }} />
      ))}
    </div>
  );
};
