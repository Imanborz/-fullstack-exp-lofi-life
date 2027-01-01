import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  loadGameShop, markHeartVideo100Seen, recordHeartCheckpoint, setHeartRun,
  useGameShop, type GameMode,
} from '@/lib/gameShop';
import { spendDhikrPoints, useDhikrPoints } from '@/lib/dhikrPoints';

// Character (renamed from Heart by Iman, 2027-01-01), game 4: Bubble Trouble style. The player
// is a red heart on sandy ground under a light-blue sky (no clouds),
// moving left/right with Q/A and D. The bow constantly follows the
// mouse; left-click fires an arrow at the mouse with a small fast
// pull-back animation. Black spots bounce on walls and ground: a
// big spot (heart size) is +1 checkpoint and splits into 2 half-size
// spots (+1 each), which split once more into 2 quarter-size spots
// each. Wave 1 starts with 1 spot and the last split gives +2 each;
// after a 3-2-1 countdown wave 2 has 2 spots and the last split
// gives +4 each; wave 3 has 3 spots and +6 each, and so on. Spots
// bounce high enough to dodge under at their highest point, at about
// the Scales items' falling pace, a little faster every countdown
// (hard mode faster still). One spot touching the heart loses, with
// the same dhikr-checkpoint / main-page / restart popup as the other
// games; Ctrl pauses, leaving auto-pauses, R restarts at 0. The
// checkpoint counter sits under the ground so heart and spots stay
// visible. Sounds are Iman's picks: bounce 3 (0-~1s) on bounces,
// pop 1 (0-1s) when an arrow hits a spot, blop 2 (0-1s) when a spot
// hits the heart. No music. At checkpoint 100: +300 once, then the
// approved black-heart-to-clear-heart video (Sahih al-Bukhari 52)
// plays once, then the choice to continue or restart.
const W = 960;
const H = 400;
// Sandy ground surface; the strip under it holds the checkpoint.
const GROUND_Y = 338;
const HEART = 58;
const HEART_Y = GROUND_Y - HEART / 2;
const GRAVITY = 300;
// Bounce height per tier: even the smallest spot's highest point
// clears the heart, so you can dodge under it.
const BOUNCE_VY = [360, 330, 305];
const TIER_R = [HEART / 2, HEART / 4, HEART / 8];
const ARROW_SPEED = 1150;

type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'dead' | 'video' | 'won';
interface Spot { x: number; y: number; vx: number; vy: number; tier: number; seed: number }
interface Arrow { x: number; y: number; vx: number; vy: number }
interface Flash { x: number; y: number; text: string; at: number }

const pointsFor = (tier: number, wave: number) => tier < 2 ? 1 : wave * 2;

export const HeartGame = ({ mode, onClose, onMainPage }: {
  mode: GameMode;
  onClose: () => void;
  onMainPage: () => void;
}) => {
  const shop = useGameShop();
  const { t, language } = useTranslation();
  const dhikr = useDhikrPoints();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initial = useRef(loadGameShop().heart);
  const initialRun = mode === 'hard' ? initial.current.runHard : initial.current.runEasy;
  const [phase, setPhase] = useState<Phase>(() =>
    initialRun.state === 'dead' ? 'dead'
      : initialRun.state === 'won' ? (initial.current.video100Seen ? 'won' : 'video')
        : initialRun.state === 'paused' && initialRun.score > 0 ? 'paused'
          : 'ready');
  const [score, setScore] = useState(initialRun.score);
  const [countdown, setCountdown] = useState(3);
  const fmt = (() => {
    try { return new Intl.NumberFormat(language); } catch { return new Intl.NumberFormat('en'); }
  })();

  const g = useRef({
    phase: phase as Phase,
    score: initialRun.score,
    wave: initialRun.wave,
    heartX: W / 2,
    mouseX: W / 2 + 160,
    mouseY: 120,
    keys: new Set<string>(),
    spots: [] as Spot[],
    arrows: [] as Arrow[],
    flashes: [] as Flash[],
    drawAt: -9999,
    respawn: true,
    lastBounceAt: 0,
    last: 0,
    raf: 0,
  });
  g.current.phase = phase;

  // Iman's chosen recordings (trimmed 0-~1s by him): bounce 3 for
  // spots bouncing, pop 1 for an arrow hitting a spot, blop 2 for a
  // spot hitting the heart. No music, no other sounds.
  const sounds = useRef<Record<string, HTMLAudioElement>>({});
  const playSound = useCallback((name: 'bounce' | 'pop' | 'blop', volume = 0.7) => {
    try {
      const base = sounds.current[name] ?? new Audio(`/sounds/heart-${name}.mp3`);
      sounds.current[name] = base;
      const el = base.cloneNode() as HTMLAudioElement;
      el.volume = Math.min(1, volume);
      void el.play().catch(() => {});
    } catch { /* silent if audio is unavailable */ }
  }, []);

  const spawnWave = useCallback((wave: number) => {
    const s = g.current;
    const speedUp = 1 + (wave - 1) * 0.07;
    s.spots = Array.from({ length: wave }, (_, i) => ({
      x: W * ((i + 1) / (wave + 1)) + (Math.random() - 0.5) * 60,
      y: 80 + (i % 3) * 26,
      vx: (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 35) * speedUp,
      vy: 0,
      tier: 0,
      seed: Math.random() * 1000,
    }));
    s.arrows = [];
  }, []);

  const startCountdown = useCallback((fromScore: number, wave: number, respawn: boolean) => {
    const s = g.current;
    s.score = fromScore;
    s.wave = wave;
    s.respawn = respawn;
    if (respawn) spawnWave(wave);
    setScore(fromScore);
    setCountdown(3);
    setPhase('countdown');
  }, [spawnWave]);

  const restart = useCallback(() => {
    setHeartRun(mode, 0, 1, 'idle');
    g.current.heartX = W / 2;
    startCountdown(0, 1, true);
  }, [mode, startCountdown]);

  const pause = useCallback(() => {
    if (g.current.phase !== 'playing' && g.current.phase !== 'countdown') return;
    setHeartRun(mode, g.current.score, g.current.wave, 'paused');
    setPhase('paused');
  }, [mode]);

  const unpause = useCallback(() => {
    if (g.current.phase !== 'paused') return;
    // Resume the spots as they were if they are still there (pause
    // during play); after leaving/reopening they respawn the wave.
    startCountdown(g.current.score, g.current.wave, g.current.spots.length === 0);
  }, [startCountdown]);

  // Countdown 3 -> 2 -> 1 -> 0 before each wave, then play.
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
      setHeartRun(mode, s.score, s.wave, 'paused');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keys: Q/A left, D right (arrows too), Ctrl pause/unpause,
  // R restart at 0 like the previous games.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'Control') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (g.current.phase === 'playing' || g.current.phase === 'countdown') pause();
        else if (g.current.phase === 'paused') unpause();
      } else if (k === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        restart();
      } else if (['q', 'a', 'd', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        g.current.keys.add(k);
      }
    };
    const up = (e: KeyboardEvent) => g.current.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, [pause, unpause, restart]);

  const die = useCallback(() => {
    const s = g.current;
    playSound('blop', 0.9);
    setHeartRun(mode, s.score, s.wave, 'dead');
    setPhase('dead');
  }, [mode, playSound]);

  const win = useCallback(() => {
    const s = g.current;
    setHeartRun(mode, s.score, s.wave, 'won');
    // Checkpoint-100 video plays once, then continue or restart.
    setPhase(loadGameShop().heart.video100Seen ? 'won' : 'video');
  }, [mode]);

  const pointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };
  // The bow constantly follows the mouse.
  const aim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pointerPos(e);
    if (!p) return;
    g.current.mouseX = p.x;
    g.current.mouseY = p.y;
  };
  // Left-click fires the bow at the mouse: small fast pull-back
  // animation first, then the arrow flies very fast at the target.
  const fire = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    aim(e);
    const s = g.current;
    if (s.phase !== 'playing') return;
    const now = performance.now();
    if (now - s.drawAt < 240) return;
    s.drawAt = now;
    const dx = s.mouseX - s.heartX;
    const dy = s.mouseY - HEART_Y;
    const len = Math.hypot(dx, dy) || 1;
    window.setTimeout(() => {
      if (g.current.phase !== 'playing') return;
      g.current.arrows.push({
        x: g.current.heartX + (dx / len) * 34,
        y: HEART_Y + (dy / len) * 34,
        vx: (dx / len) * ARROW_SPEED,
        vy: (dy / len) * ARROW_SPEED,
      });
    }, 110);
  };

  // Main loop + drawing.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = g.current;
    s.last = performance.now();
    if (s.spots.length === 0 && (s.phase === 'ready' || s.phase === 'paused' || s.phase === 'dead' || s.phase === 'video' || s.phase === 'won')) {
      spawnWave(s.wave);
    }

    const heartPath = (cx: number, cy: number, size: number) => {
      const u = size / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + u * 0.92);
      ctx.bezierCurveTo(cx - u * 1.25, cy + u * 0.15, cx - u * 0.95, cy - u * 0.95, cx - u * 0.42, cy - u * 0.95);
      ctx.bezierCurveTo(cx - u * 0.12, cy - u * 0.95, cx, cy - u * 0.62, cx, cy - u * 0.42);
      ctx.bezierCurveTo(cx, cy - u * 0.62, cx + u * 0.12, cy - u * 0.95, cx + u * 0.42, cy - u * 0.95);
      ctx.bezierCurveTo(cx + u * 0.95, cy - u * 0.95, cx + u * 1.25, cy + u * 0.15, cx, cy + u * 0.92);
      ctx.closePath();
    };
    const drawHeart = (now: number) => {
      const grad = ctx.createRadialGradient(
        s.heartX - 12, HEART_Y - 16, 6, s.heartX, HEART_Y, HEART * 0.75);
      grad.addColorStop(0, '#f87171');
      grad.addColorStop(0.55, '#dc2626');
      grad.addColorStop(1, '#991b1b');
      heartPath(s.heartX, HEART_Y, HEART);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(127,29,29,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(s.heartX - 13, HEART_Y - 15, 9, 5.5, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fill();

      // Bow: follows the mouse, about the heart's size. During the
      // pull-back the string and arrow draw back, then release.
      const angle = Math.atan2(s.mouseY - HEART_Y, s.mouseX - s.heartX);
      const drawAge = now - s.drawAt;
      const pull = drawAge < 110 ? (drawAge / 110) * 16 : 0;
      ctx.save();
      ctx.translate(s.heartX, HEART_Y);
      ctx.rotate(angle);
      const bowR = 34;
      const tipTop = { x: 16, y: -bowR };
      const tipBot = { x: 16, y: bowR };
      const stringMid = { x: 16 - pull, y: 0 };
      ctx.strokeStyle = '#3f2a17';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipTop.x, tipTop.y);
      ctx.quadraticCurveTo(38, 0, tipBot.x, tipBot.y);
      ctx.stroke();
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(27, -8);
      ctx.quadraticCurveTo(31, 0, 27, 8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(60,45,30,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tipTop.x, tipTop.y);
      ctx.lineTo(stringMid.x, stringMid.y);
      ctx.lineTo(tipBot.x, tipBot.y);
      ctx.stroke();
      if (drawAge < 110) {
        // Arrow nocked, pulled back with the string.
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(stringMid.x, 0);
        ctx.lineTo(46, 0);
        ctx.stroke();
        ctx.fillStyle = '#d6d3d1';
        ctx.beginPath();
        ctx.moveTo(46, 0);
        ctx.lineTo(36, -5);
        ctx.lineTo(36, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(stringMid.x, 0);
        ctx.lineTo(stringMid.x + 9, -5);
        ctx.lineTo(stringMid.x + 9, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    const drawSpot = (sp: Spot) => {
      const r = TIER_R[sp.tier];
      ctx.fillStyle = '#0a0a0a';
      // Fuzzy black spot: overlapping blobs around the rim.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + sp.seed;
        const rr = r * (0.78 + ((i * 37 + Math.floor(sp.seed)) % 5) * 0.07);
        ctx.beginPath();
        ctx.arc(sp.x + Math.cos(a) * r * 0.55, sp.y + Math.sin(a) * r * 0.55, rr * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
    };
    const drawArrow = (a: Arrow) => {
      const angle = Math.atan2(a.vy, a.vx);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(12, -5);
      ctx.lineTo(12, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-11, -5);
      ctx.lineTo(-11, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.033, (now - s.last) / 1000);
      s.last = now;
      // Hard mode: same game, spots move faster.
      const dt = rawDt * (mode === 'hard' ? 1.5 : 1);

      if (s.phase === 'playing') {
        const left = s.keys.has('q') || s.keys.has('a') || s.keys.has('arrowleft');
        const right = s.keys.has('d') || s.keys.has('arrowright');
        if (left) s.heartX -= 340 * rawDt;
        if (right) s.heartX += 340 * rawDt;
        s.heartX = Math.min(W - HEART / 2, Math.max(HEART / 2, s.heartX));

        const speedUp = 1 + (s.wave - 1) * 0.07;
        for (const sp of s.spots) {
          sp.vy += GRAVITY * speedUp * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          const r = TIER_R[sp.tier];
          if (sp.x < r) { sp.x = r; sp.vx = Math.abs(sp.vx); bounce(now, sp.tier); }
          if (sp.x > W - r) { sp.x = W - r; sp.vx = -Math.abs(sp.vx); bounce(now, sp.tier); }
          if (sp.y > GROUND_Y - r) {
            sp.y = GROUND_Y - r;
            sp.vy = -BOUNCE_VY[sp.tier] * Math.sqrt(speedUp);
            bounce(now, sp.tier);
          }
          if (sp.y < r) { sp.y = r; sp.vy = Math.abs(sp.vy); }
        }

        // Arrows fly straight and very fast at the clicked target.
        const keptArrows: Arrow[] = [];
        let stopped = false;
        for (const a of s.arrows) {
          if (stopped) break;
          const px = a.x;
          const py = a.y;
          a.x += a.vx * rawDt;
          a.y += a.vy * rawDt;
          let hit: Spot | null = null;
          for (const sp of s.spots) {
            const r = TIER_R[sp.tier] + 6;
            // Segment (prev -> now) against the spot's circle.
            const dx = a.x - px;
            const dy = a.y - py;
            const len2 = dx * dx + dy * dy || 1;
            const tt = Math.max(0, Math.min(1, ((sp.x - px) * dx + (sp.y - py) * dy) / len2));
            const cx = px + dx * tt;
            const cy = py + dy * tt;
            if (Math.hypot(sp.x - cx, sp.y - cy) <= r) { hit = sp; break; }
          }
          if (hit) {
            playSound('pop', 0.85);
            const before = s.score;
            const gained = pointsFor(hit.tier, s.wave);
            s.score += gained;
            setScore(s.score);
            recordHeartCheckpoint(s.score);
            setHeartRun(mode, s.score, s.wave, 'paused');
            s.flashes.push({ x: hit.x, y: hit.y - TIER_R[hit.tier] - 8, text: `+${gained}`, at: now });
            s.spots = s.spots.filter(sp => sp !== hit);
            if (hit.tier < 2) {
              const childTier = hit.tier + 1;
              for (const dir of [-1, 1]) {
                s.spots.push({
                  x: Math.min(W - TIER_R[childTier], Math.max(TIER_R[childTier],
                    hit.x + dir * TIER_R[childTier] * 1.4)),
                  y: hit.y,
                  vx: dir * Math.max(85, Math.abs(hit.vx)) * (1 + (s.wave - 1) * 0.07),
                  vy: -BOUNCE_VY[childTier] * 0.82,
                  tier: childTier,
                  seed: Math.random() * 1000,
                });
              }
            }
            if (before < 100 && s.score >= 100) { win(); stopped = true; }
            else if (s.spots.length === 0) {
              // Wave cleared: countdown, then one more spot.
              startCountdown(s.score, s.wave + 1, true);
              stopped = true;
            }
            continue;
          }
          if (a.x > -40 && a.x < W + 40 && a.y > -40 && a.y < GROUND_Y + 10) keptArrows.push(a);
        }
        if (!stopped) s.arrows = keptArrows;

        // One spot touching the heart loses.
        if (!stopped && s.phase === 'playing') {
          for (const sp of s.spots) {
            if (Math.hypot(sp.x - s.heartX, sp.y - HEART_Y) <= TIER_R[sp.tier] * 0.82 + 23) {
              die();
              break;
            }
          }
        }
      }
      s.flashes = s.flashes.filter(f => now - f.at < 750);

      // --- draw ---
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#7dd3fc');
      sky.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, GROUND_Y);
      // Sandy ground; checkpoint counted under the ground.
      ctx.fillStyle = '#e7c98a';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#f2dda6';
      ctx.fillRect(0, GROUND_Y, W, 10);
      ctx.fillStyle = 'rgba(160,120,60,0.5)';
      for (let i = 0; i < 46; i++) {
        const gx = (i * 173) % W;
        const gy = GROUND_Y + 14 + ((i * 61) % 40);
        ctx.fillRect(gx, gy, 5, 2);
      }

      for (const sp of s.spots) drawSpot(sp);
      for (const a of s.arrows) drawArrow(a);
      drawHeart(now);

      for (const f of s.flashes) {
        ctx.font = 'bold 30px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#15803d';
        ctx.fillText(f.text, f.x, f.y - (now - f.at) / 22);
      }

      // Checkpoint under the ground, middle, so heart and spots
      // stay visible. Wave on the left of the same strip.
      ctx.font = 'bold 28px ui-monospace, monospace';
      const cpLabel = `${t('game.sirat.checkpoint')} ${s.score}`;
      const cpW = ctx.measureText(cpLabel).width + 36;
      ctx.fillStyle = 'rgba(60,40,15,0.88)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - cpW / 2, GROUND_Y + 12, cpW, 40, 20);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(cpLabel, W / 2, GROUND_Y + 41);
      ctx.font = 'bold 22px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5b421c';
      ctx.fillText(`${t('game.heart.wave')} ${s.wave}`, 18, GROUND_Y + 40);

      s.raf = requestAnimationFrame(frame);
    };
    const bounce = (now: number, tier: number) => {
      if (now - s.lastBounceAt < 90) return;
      s.lastBounceAt = now;
      playSound('bounce', tier === 0 ? 0.55 : tier === 1 ? 0.4 : 0.28);
    };
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [die, mode, playSound, spawnWave, startCountdown, t, win]);

  const useCheckpoint = () => {
    // Not enough dhikr points: nothing happens.
    if (!spendDhikrPoints(score)) return;
    startCountdown(score, g.current.wave, true);
  };
  const continueAt100 = () =>
    startCountdown(score, g.current.wave, g.current.spots.length === 0);

  return (
    <div className="relative select-none">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        aria-label={t('game.heart.name')}
        className="block h-auto w-full cursor-crosshair rounded-lg border border-black/30"
        style={{ touchAction: 'none' }}
        onPointerMove={aim}
        onPointerDown={fire}
      />
      <div className="absolute right-2 top-2 flex gap-2">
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
            {t('game.heart.name')}
          </p>
          <p className="max-w-lg px-4 text-sm font-semibold text-neutral-800 sm:text-base">
            {t('game.heart.how')}
          </p>
          <button type="button"
            onClick={(e) => { e.stopPropagation(); startCountdown(score, g.current.wave, true); }}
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
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-3">
          <video
            src="/video/character-100.mp4"
            autoPlay
            controls
            playsInline
            aria-label={t('game.heart.video')}
            className="max-h-full w-full max-w-2xl rounded-lg"
            onEnded={() => { markHeartVideo100Seen(); setPhase('won'); }}
          />
          <button type="button" aria-label={t('common.close')} title={t('common.close')}
            onClick={(e) => {
              e.stopPropagation();
              markHeartVideo100Seen();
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
            <p className="text-xl font-black">{t('game.heart.win')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.heart.best, score))}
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
            <p className="text-xl font-black">{t('game.heart.dead')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.heart.best, score))}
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
        {t('game.heart.keys')}
      </p>
    </div>
  );
};
