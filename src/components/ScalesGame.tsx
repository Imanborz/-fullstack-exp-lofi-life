import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  loadGameShop, markScalesVideo100Seen, recordScalesCheckpoint, setScalesRun,
  useGameShop, type GameMode,
} from '@/lib/gameShop';
import { spendDhikrPoints, useDhikrPoints } from '@/lib/dhikrPoints';

// Scales (Iman, 2026-12-31), game 2: like catching eggs in a basket,
// but good objects (miswak, prayer mat, Qur'an, prayer beads, chicken
// drumstick, glass of water — the objects from the scales video) and
// bad objects (whiskey bottle, beer, cigarette, 18+ sign, music
// notes, black spot, virus) fall randomly from dark clouds. The
// wicker basket slides along the ground with mouse/finger, never
// lifts, clicking does nothing. An item is caught when its bottom
// side hits the top of the basket (not the handles). Good = +2
// checkpoints, bad = -1 checkpoint; catching 10 bad items loses.
// Speed rises every 10 checkpoints reached. At 100 the scales video
// plays, then continue at 100+ or restart; +300 once. Death uses the
// same dhikr-checkpoint / main-page / restart popup as Sirat, Ctrl
// pauses, leaving auto-pauses, R restarts at 0. Hard mode starts at
// 0 points but at the speed of easy checkpoint 50, and only gets
// faster; checkpoints pay once per game across both modes (shared
// best in gameShop), so hard only earns past the easy benchmark and
// vice versa.

// Same length as the Sirat game window (960x360) so the checkpoint
// score at the top and the ground/basket at the bottom are both
// visible without scrolling (Iman, 2026-12-31).
const W = 960;
const H = 360;
// Basket lower (shorter and sitting lower) but the same wideness,
// and items spawn up by the clouds, so the fall to the basket is
// longer and there is time to catch them (Iman, 2026-12-31).
const GROUND_Y = 332;
const BASKET_W = 150;
const BASKET_H = 46;
const BASKET_TOP = GROUND_Y - BASKET_H;
const ITEM = 48;
const ITEM_SPAWN_Y = 28;

// Fall speed / spawn pace for a checkpoint. A little faster than the
// original egg game, faster every 10 checkpoints. Hard mode plays
// as if the checkpoint were 50 higher for speed only (points still
// start at 0), so it starts at easy checkpoint-50 speed.
const speedCheckpoint = (score: number, mode: GameMode) =>
  score + (mode === 'hard' ? 50 : 0);
// Speeds are scaled to the shorter 360px-tall window so the time an
// item takes to fall to the basket stays about the same as before.
const fallSpeedFor = (score: number, mode: GameMode) =>
  Math.min(360, 180 + Math.floor(speedCheckpoint(score, mode) / 10) * 16);
const spawnMsFor = (score: number, mode: GameMode) =>
  Math.max(500, 950 - Math.floor(speedCheckpoint(score, mode) / 10) * 45);

type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'dead' | 'video' | 'won';
type ItemKind =
  | 'miswak' | 'mat' | 'quran' | 'beads' | 'chicken' | 'water'
  | 'whiskey' | 'beer' | 'cigarette' | 'adult' | 'music' | 'spot' | 'virus';
const GOOD: ItemKind[] = ['miswak', 'mat', 'quran', 'beads', 'chicken', 'water'];
const BAD: ItemKind[] = ['whiskey', 'beer', 'cigarette', 'adult', 'music', 'spot', 'virus'];
interface Falling { x: number; y: number; kind: ItemKind; good: boolean; rot: number }
interface Flash { x: number; y: number; text: string; good: boolean; at: number }

export const ScalesGame = ({ mode, onClose, onMainPage }: {
  mode: GameMode;
  onClose: () => void;
  onMainPage: () => void;
}) => {
  const shop = useGameShop();
  const { t, language } = useTranslation();
  const dhikr = useDhikrPoints();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initial = useRef(loadGameShop().scales);
  const initialRun = mode === 'hard' ? initial.current.runHard : initial.current.runEasy;
  const [phase, setPhase] = useState<Phase>(() =>
    initialRun.state === 'dead' ? 'dead'
      : initialRun.state === 'won' ? (initial.current.video100Seen ? 'won' : 'video')
        : initialRun.state === 'paused' && (initialRun.score > 0 || initialRun.bad > 0) ? 'paused'
          : 'ready');
  const [score, setScore] = useState(initialRun.score);
  const [bad, setBad] = useState(initialRun.bad);
  const [countdown, setCountdown] = useState(3);
  const fmt = (() => {
    try { return new Intl.NumberFormat(language); } catch { return new Intl.NumberFormat('en'); }
  })();

  const g = useRef({
    phase: phase as Phase,
    score: initialRun.score,
    bad: initialRun.bad,
    basketX: W / 2,
    targetX: W / 2,
    items: [] as Falling[],
    flashes: [] as Flash[],
    spawnIn: 500,
    shakeAt: 0,
    last: 0,
    raf: 0,
  });
  g.current.phase = phase;

  // Catch sounds only (Iman, 2026-12-31): a simple short "plop" for
  // a good catch and a simple short "tsh" for a bad catch. No other
  // background sounds during this game — the old dishes recording
  // overlapped into constant noise.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const tickSound = useCallback((good: boolean) => {
    try {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      void ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      if (good) {
        // Plop: a quick pitch drop, gone in ~0.15s.
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(170, now + 0.13);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.16);
      } else {
        // Tsh: a short burst of filtered noise, gone in ~0.18s.
        const len = Math.floor(ctx.sampleRate * 0.18);
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 2800;
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        src.connect(filter).connect(gain);
        src.start(now);
      }
    } catch { /* silent if audio is unavailable */ }
  }, []);

  const startCountdown = useCallback((fromScore: number, fromBad: number) => {
    g.current.score = fromScore;
    g.current.bad = fromBad;
    g.current.items = [];
    g.current.flashes = [];
    g.current.spawnIn = 650;
    setScore(fromScore);
    setBad(fromBad);
    setCountdown(3);
    setPhase('countdown');
  }, []);

  const restart = useCallback(() => {
    setScalesRun(mode, 0, 0, 'idle');
    startCountdown(0, 0);
  }, [mode, startCountdown]);

  const pause = useCallback(() => {
    if (g.current.phase !== 'playing' && g.current.phase !== 'countdown') return;
    setScalesRun(mode, g.current.score, g.current.bad, 'paused');
    setPhase('paused');
  }, [mode]);

  const unpause = useCallback(() => {
    if (g.current.phase !== 'paused') return;
    startCountdown(g.current.score, g.current.bad);
  }, [startCountdown]);

  // Countdown 3 -> 2 -> 1 -> 0, then play.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown < 0) { setPhase('playing'); return; }
    const id = window.setTimeout(
      () => setCountdown(c => c - 1),
      countdown === 0 ? 320 : 620,
    );
    return () => window.clearTimeout(id);
  }, [phase, countdown]);

  // Leaving the game/room unpaused auto-pauses at the checkpoint.
  useEffect(() => () => {
    const s = g.current;
    if (s.phase === 'playing' || s.phase === 'countdown') {
      setScalesRun(mode, s.score, s.bad, 'paused');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keys: Ctrl pause/unpause, R restart at 0. Clicking does nothing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (g.current.phase === 'playing' || g.current.phase === 'countdown') pause();
        else if (g.current.phase === 'paused') unpause();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        restart();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [pause, unpause, restart]);

  const die = useCallback(() => {
    const s = g.current;
    s.items = [];
    setScalesRun(mode, s.score, s.bad, 'dead');
    setPhase('dead');
  }, [mode]);

  const win = useCallback(() => {
    const s = g.current;
    s.items = [];
    setScalesRun(mode, s.score, s.bad, 'won');
    setPhase(loadGameShop().scales.video100Seen ? 'won' : 'video');
  }, [mode]);

  // Basket follows mouse/finger along the ground; it never lifts.
  // No delay (Iman, 2026-12-31): the basket is exactly under the
  // mouse/finger the instant it moves, no easing toward it.
  const moveBasket = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    g.current.targetX = Math.min(W - BASKET_W / 2, Math.max(BASKET_W / 2, x));
    g.current.basketX = g.current.targetX;
  };

  // Main loop + drawing.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = g.current;
    s.last = performance.now();
    const clouds = [90, 250, 410, 570, 730, 880];

    const drawItem = (it: Falling) => {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      const u = ITEM / 2;
      switch (it.kind) {
        case 'miswak': // brown stick with pale bristles on top
          ctx.fillStyle = '#a97c50';
          ctx.fillRect(-5, -u + 14, 10, ITEM - 14);
          ctx.strokeStyle = '#e8dcc4';
          ctx.lineWidth = 2;
          for (let i = -3; i <= 3; i++) {
            ctx.beginPath(); ctx.moveTo(i * 1.6, -u + 15); ctx.lineTo(i * 2.4, -u); ctx.stroke();
          }
          break;
        case 'mat': // blue prayer mat with gold border, rolled edge
          ctx.fillStyle = '#1e3a8a';
          ctx.beginPath(); ctx.roundRect(-u, -u + 8, ITEM, ITEM - 16, 5); ctx.fill();
          ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3;
          ctx.strokeRect(-u + 6, -u + 14, ITEM - 12, ITEM - 28);
          ctx.beginPath();
          ctx.moveTo(0, -u + 18); ctx.lineTo(10, 0); ctx.lineTo(0, u - 18); ctx.lineTo(-10, 0);
          ctx.closePath(); ctx.stroke();
          break;
        case 'quran': // black book with gold frame and medallion
          ctx.fillStyle = '#111827';
          ctx.beginPath(); ctx.roundRect(-u + 6, -u, ITEM - 12, ITEM, 4); ctx.fill();
          ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 2.5;
          ctx.strokeRect(-u + 12, -u + 6, ITEM - 24, ITEM - 12);
          ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#e7d8ae';
          ctx.fillRect(u - 9, -u + 3, 3, ITEM - 6);
          break;
        case 'beads': // loop of wooden beads with tassel
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 17, Math.sin(a) * 19 - 4, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#d9b98a'; ctx.fill();
            ctx.strokeStyle = 'rgba(120,80,40,0.6)'; ctx.lineWidth = 1; ctx.stroke();
          }
          ctx.strokeStyle = '#c9a876'; ctx.lineWidth = 2;
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath(); ctx.moveTo(0, 15); ctx.lineTo(i * 4, u); ctx.stroke();
          }
          break;
        case 'chicken': // fried drumstick
          ctx.fillStyle = '#e8a33d';
          ctx.beginPath();
          ctx.ellipse(0, -8, 19, 21, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d98a26';
          ctx.beginPath(); ctx.ellipse(-6, -14, 9, 11, 0.4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#e8a33d'; ctx.lineWidth = 11; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(9, u - 8); ctx.stroke();
          ctx.fillStyle = '#fff7e6';
          ctx.beginPath(); ctx.arc(6, u - 5, 5, 0, Math.PI * 2); ctx.arc(13, u - 5, 5, 0, Math.PI * 2); ctx.fill();
          break;
        case 'water': // glass of water
          ctx.strokeStyle = 'rgba(90,120,140,0.9)'; ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-15, -u); ctx.lineTo(-12, u); ctx.lineTo(12, u); ctx.lineTo(15, -u);
          ctx.stroke();
          ctx.fillStyle = 'rgba(147,197,253,0.55)';
          ctx.beginPath();
          ctx.moveTo(-14, -u + 9); ctx.lineTo(-11.5, u - 2); ctx.lineTo(11.5, u - 2); ctx.lineTo(14, -u + 9);
          ctx.closePath(); ctx.fill();
          break;
        case 'whiskey': // generic amber bottle, no brand
          ctx.fillStyle = '#b45309';
          ctx.beginPath(); ctx.roundRect(-13, -6, 26, u + 6, 4); ctx.fill();
          ctx.fillRect(-6, -u + 8, 12, 16);
          ctx.fillStyle = '#111827';
          ctx.fillRect(-7, -u, 14, 10);
          ctx.fillRect(-13, 4, 26, 18);
          break;
        case 'beer': // beer glass with foam
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(-14, -u + 12); ctx.lineTo(-11, u); ctx.lineTo(11, u); ctx.lineTo(14, -u + 12);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.ellipse(0, -u + 11, 16, 9, 0, 0, Math.PI * 2);
          ctx.ellipse(-10, -u + 17, 6, 8, 0, 0, Math.PI * 2);
          ctx.ellipse(11, -u + 16, 5, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'cigarette': // lit cigarette with smoke
          ctx.save();
          ctx.rotate(-0.6);
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(-u, -4, ITEM - 16, 8);
          ctx.fillStyle = '#d97706'; ctx.fillRect(-u, -4, 13, 8);
          ctx.fillStyle = '#f97316'; ctx.fillRect(u - 18, -4, 4, 8);
          ctx.restore();
          ctx.strokeStyle = 'rgba(100,116,139,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(16, 12);
          ctx.bezierCurveTo(4, 2, 24, -6, 12, -18);
          ctx.bezierCurveTo(4, -26, 16, -28, 14, -u);
          ctx.stroke();
          break;
        case 'adult': // red 18+ sign
          ctx.beginPath(); ctx.arc(0, 0, u - 2, 0, Math.PI * 2);
          ctx.fillStyle = '#dc2626'; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, u - 6, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 21px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('18+', 0, 8);
          break;
        case 'music': // music notes on a staff
          ctx.strokeStyle = '#292524'; ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(-u, -12 + i * 8);
            ctx.bezierCurveTo(-10, -18 + i * 8, 10, -6 + i * 8, u, -12 + i * 8);
            ctx.stroke();
          }
          ctx.fillStyle = '#292524';
          for (const [nx, ny] of [[-14, 8], [2, 2], [16, -4]] as const) {
            ctx.beginPath(); ctx.ellipse(nx, ny, 6, 4.5, -0.3, 0, Math.PI * 2); ctx.fill();
            ctx.fillRect(nx + 5, ny - 20, 2.5, 20);
          }
          break;
        case 'spot': // black spot
          ctx.fillStyle = '#0a0a0a';
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 13, Math.sin(a) * 13, 13 - (i % 3) * 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
          break;
        case 'virus': // green virus ball with spikes
          ctx.strokeStyle = '#65a30d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
            ctx.lineTo(Math.cos(a) * (u - 4), Math.sin(a) * (u - 4));
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(Math.cos(a) * (u - 4), Math.sin(a) * (u - 4), 4, 0, Math.PI * 2);
            ctx.fillStyle = '#65a30d'; ctx.fill();
          }
          ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fillStyle = '#84cc16'; ctx.fill();
          break;
      }
      ctx.restore();
    };

    const drawBasket = (cx: number, now: number) => {
      const shake = now - s.shakeAt < 320 ? Math.sin(now / 28) * 4 : 0;
      const x = cx + shake;
      ctx.save();
      // Side handles (not part of the catch: catch is the basket top).
      ctx.strokeStyle = '#9a6a34';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(x - BASKET_W / 2 + 4, BASKET_TOP + 4, 14, Math.PI * 0.95, Math.PI * 1.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + BASKET_W / 2 - 4, BASKET_TOP + 4, 14, Math.PI * 1.05, Math.PI * 2.05);
      ctx.stroke();
      // Wicker body: wider at the top, weave lines over it.
      const top = BASKET_TOP;
      const bot = GROUND_Y;
      const tw = BASKET_W / 2;
      const bw = BASKET_W / 2 - 22;
      const body = new Path2D();
      body.moveTo(x - tw, top);
      body.lineTo(x + tw, top);
      body.lineTo(x + bw, bot - 8);
      body.quadraticCurveTo(x, bot + 6, x - bw, bot - 8);
      body.closePath();
      ctx.fillStyle = '#c08b4a';
      ctx.fill(body);
      ctx.save();
      ctx.clip(body);
      ctx.strokeStyle = 'rgba(122,78,36,0.75)';
      ctx.lineWidth = 3;
      for (let y = top + 9; y < bot; y += 9) {
        ctx.beginPath(); ctx.moveTo(x - tw, y); ctx.lineTo(x + tw, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(146,96,48,0.8)';
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 13, top);
        ctx.lineTo(x + i * 10, bot);
        ctx.stroke();
      }
      ctx.restore();
      // Rim: the top of the basket items land in.
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(x, top, tw, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6d451f';
      ctx.beginPath();
      ctx.ellipse(x, top, tw - 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - s.last) / 1000);
      s.last = now;

      if (s.phase === 'playing') {
        // Basket is under the mouse/finger with no delay, on the ground.
        s.basketX = s.targetX;
        const speed = fallSpeedFor(s.score, mode);
        s.spawnIn -= dt * 1000;
        if (s.spawnIn <= 0) {
          const good = Math.random() < 0.55;
          const pool = good ? GOOD : BAD;
          const cloudX = clouds[Math.floor(Math.random() * clouds.length)];
          s.items.push({
            x: Math.min(W - 40, Math.max(40, cloudX + (Math.random() - 0.5) * 90)),
            y: ITEM_SPAWN_Y,
            kind: pool[Math.floor(Math.random() * pool.length)],
            good,
            rot: (Math.random() - 0.5) * 0.35,
          });
          s.spawnIn = spawnMsFor(s.score, mode) * (0.75 + Math.random() * 0.5);
        }
        const kept: Falling[] = [];
        let stopped = false;
        for (const it of s.items) {
          if (stopped) break;
          const prevBottom = it.y + ITEM / 2;
          it.y += speed * dt;
          const bottom = it.y + ITEM / 2;
          // Caught only when the item's bottom side hits the top of
          // the basket (rim), handles do not count.
          const caught = prevBottom <= BASKET_TOP + 4 && bottom >= BASKET_TOP
            && Math.abs(it.x - s.basketX) <= BASKET_W / 2 - 10;
          if (caught) {
            tickSound(it.good);
            if (it.good) {
              const before = s.score;
              s.score += 2;
              setScore(s.score);
              recordScalesCheckpoint(s.score);
              setScalesRun(mode, s.score, s.bad, 'paused');
              s.flashes.push({ x: it.x, y: BASKET_TOP - 16, text: '+2', good: true, at: now });
              if (before < 100 && s.score >= 100) { win(); stopped = true; }
            } else {
              s.bad += 1;
              s.score = Math.max(0, s.score - 1);
              s.shakeAt = now;
              setBad(s.bad);
              setScore(s.score);
              setScalesRun(mode, s.score, s.bad, 'paused');
              s.flashes.push({ x: it.x, y: BASKET_TOP - 16, text: '-1', good: false, at: now });
              if (s.bad >= 10) { die(); stopped = true; }
            }
            continue;
          }
          if (bottom < GROUND_Y + 14) kept.push(it);
        }
        if (!stopped) s.items = kept;
      }
      s.flashes = s.flashes.filter(f => now - f.at < 750);

      // --- draw ---
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#7dd3fc');
      sky.addColorStop(0.75, '#bae6fd');
      sky.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      // No white clouds (Iman, 2026-12-31): only the dark clouds.
      // Grass ground the basket slides on.
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(0, GROUND_Y, W, 9);

      for (const it of s.items) drawItem(it);
      drawBasket(s.basketX, now);

      // Dark clouds on top: the items fall from these. Moved up so
      // only a little bit of cloud is viewable above the Checkpoint
      // pill (Iman, 2026-12-31): cloud bottoms sit at y=18, the
      // pill starts at y=10 and is drawn over them.
      for (const cx of clouds) {
        ctx.fillStyle = '#141c26';
        ctx.beginPath();
        ctx.ellipse(cx, -10, 74, 28, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - 44, -2, 46, 20, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 46, -3, 48, 21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#232f3e';
        ctx.beginPath();
        ctx.ellipse(cx - 16, -14, 44, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const f of s.flashes) {
        ctx.font = 'bold 30px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = f.good ? '#15803d' : '#dc2626';
        ctx.fillText(f.text, f.x, f.y - (now - f.at) / 22);
      }

      // "Checkpoint N" in the middle top, like Sirat.
      ctx.font = 'bold 30px ui-monospace, monospace';
      const cpLabel = `${t('game.sirat.checkpoint')} ${s.score}`;
      const cpW = ctx.measureText(cpLabel).width + 36;
      ctx.fillStyle = 'rgba(20,20,20,0.88)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - cpW / 2, 10, cpW, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(cpLabel, W / 2, 42);
      // No bad-items counter in the corner (Iman, 2026-12-31).
      ctx.font = 'bold 24px ui-monospace, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(t('game.scales.name'), 18, 40);

      s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [die, mode, t, tickSound, win]);

  const useCheckpoint = () => {
    // Not enough dhikr points: nothing happens.
    if (!spendDhikrPoints(score)) return;
    startCountdown(score, 0);
  };
  const continueAt100 = () => startCountdown(score, bad);

  return (
    <div className="relative select-none">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        aria-label={t('game.scales.name')}
        className="block h-auto w-full rounded-lg border border-black/30"
        style={{ touchAction: 'none' }}
        onPointerMove={moveBasket}
        onPointerDown={(e) => { e.stopPropagation(); moveBasket(e); }}
      />
      <div className="absolute right-2 top-12 flex gap-2">
        {(phase === 'playing' || phase === 'countdown') && (
          <button type="button" aria-label={t('game.sirat.pause')} title={t('game.sirat.pause')}
            onClick={(e) => { e.stopPropagation(); pause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white cursor-pointer">
            <Pause className="h-5 w-5" aria-hidden />
          </button>
        )}
        {phase === 'paused' && (
          <button type="button" aria-label={t('game.sirat.resume')} title={t('game.sirat.resume')}
            onClick={(e) => { e.stopPropagation(); unpause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white cursor-pointer">
            <Play className="h-5 w-5" aria-hidden />
          </button>
        )}
        <button type="button" aria-label={t('game.sirat.restart')} title={t('game.sirat.restart')}
          onClick={(e) => { e.stopPropagation(); restart(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white cursor-pointer">
          <RotateCcw className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" aria-label={t('common.close')} title={t('common.close')}
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white cursor-pointer">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {phase === 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
          <p className="text-2xl font-black text-neutral-800 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)] sm:text-3xl">
            {t('game.scales.name')}
          </p>
          <p className="max-w-lg px-4 text-sm font-semibold text-neutral-800 sm:text-base">
            {t('game.scales.how')}
          </p>
          <button type="button"
            onClick={(e) => { e.stopPropagation(); startCountdown(score, bad); }}
            className="mt-1 min-h-11 rounded-lg bg-emerald-600 px-6 py-2 text-base font-black text-white cursor-pointer">
            {t('game.play')}
          </button>
        </div>
      )}
      {phase === 'countdown' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-28 w-28 items-center justify-center rounded-full bg-black/70 text-7xl font-black text-white">
            {fmt.format(Math.max(0, countdown))}
          </span>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35 text-center">
          <p className="text-3xl font-black text-white">{t('game.sirat.paused')}</p>
          <p className="text-base font-semibold text-white/90">
            {t('game.sirat.checkpoint')}: {fmt.format(score)}
          </p>
          <button type="button" onClick={(e) => { e.stopPropagation(); unpause(); }}
            className="min-h-11 rounded-lg bg-white px-5 py-2 text-base font-black text-black cursor-pointer">
            {t('game.sirat.resume')}
          </button>
        </div>
      )}
      {phase === 'video' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-3">
          <video
            src="/video/scales-100.mp4"
            autoPlay
            controls
            playsInline
            aria-label={t('game.scales.video')}
            className="max-h-full w-full max-w-2xl rounded-lg"
            onEnded={() => { markScalesVideo100Seen(); setPhase('won'); }}
          />
          <button type="button" aria-label={t('common.close')} title={t('common.close')}
            onClick={(e) => {
              e.stopPropagation();
              markScalesVideo100Seen();
              setPhase('won');
            }}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      {phase === 'won' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-3">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 p-4 text-center text-white shadow-xl">
            <p className="text-xl font-black">{t('game.scales.win')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.scales.best, score))}
            </p>
            <p className="mt-1 text-base font-semibold">
              {t('game.sirat.checkpoint')}: {fmt.format(score)}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); continueAt100(); }}
                className="min-h-12 rounded-lg bg-emerald-600 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.scales.continue')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); restart(); }}
                className="min-h-12 rounded-lg bg-red-700 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.restart')}
              </button>
            </div>
          </div>
        </div>
      )}
      {phase === 'dead' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-3">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 p-4 text-center text-white shadow-xl">
            <p className="text-xl font-black">{t('game.scales.dead')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.scales.best, score))}
            </p>
            <p className="mt-1 text-base font-semibold">
              {t('game.sirat.checkpoint')}: {fmt.format(score)}
            </p>
            <p className="mt-1 text-base">
              {t('game.sirat.dhikr.total')}: <span className="font-black">{fmt.format(dhikr)}</span>
            </p>
            {dhikr < score && (
              <p className="mt-1 text-sm font-semibold text-red-300">
                {t('game.sirat.dhikr.need')} {fmt.format(score)}
              </p>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); useCheckpoint(); }}
                className="min-h-12 rounded-lg bg-emerald-600 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.use.checkpoint')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onMainPage(); }}
                className="min-h-12 rounded-lg bg-white/15 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.main.page')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); restart(); }}
                className="min-h-12 rounded-lg bg-red-700 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.restart')}
              </button>
            </div>
          </div>
        </div>
      )}
      <p className="mt-2 text-center text-xs font-semibold text-white/85 sm:text-sm">
        {t('game.scales.keys')}
      </p>
    </div>
  );
};
