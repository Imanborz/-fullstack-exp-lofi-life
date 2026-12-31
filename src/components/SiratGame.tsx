import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  loadGameShop, markSiratVideo100Seen, recordSiratCheckpoint, setSiratRun,
  useGameShop, type GameMode,
} from '@/lib/gameShop';
import { spendDhikrPoints, useDhikrPoints } from '@/lib/dhikrPoints';

// Sirat (Iman, 2026-12-31): the Chrome offline dino game, but the
// dino is a football rolling on a thin thread between two cliffs.
// Day: green ground pins (sharp end up, jump them) and red air pins
// (sharp end left, do NOT jump). At 50 pins it turns dark: yellow
// ground pins, blue air pins. Speed grows every 10 pins passed.
// Score = pins passed = checkpoint. At 100 the ball rests on the
// far cliff and the ball video plays once, then play continues.
// Hitting a pin: the ball explodes, falls, and the bottom turns to
// fire. Death popup: spend dhikr points equal to the checkpoint to
// resume there (3-2-1-0 countdown), go to the main page (popup is
// still there when you return), or restart from 0. Ctrl pauses /
// unpauses (countdown on unpause); leaving unpaused auto-pauses;
// R restarts at checkpoint 0 immediately.

const W = 960;
const H = 360;
const GROUND = 300;
const BALL_X = 150;
const BALL_R = 22;

type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'dying' | 'dead' | 'arriving' | 'video';
interface Pin { x: number; air: boolean; counted: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; r: number; dark: boolean }

// Hard mode: exactly double the easy speed (and double jump below).
const speedFor = (score: number, mode: GameMode = 'easy') =>
  Math.min(760, 380 + Math.floor(score / 10) * 32) * (mode === 'hard' ? 2 : 1);

export const SiratGame = ({ mode, onClose, onMainPage }: {
  mode: GameMode;
  onClose: () => void;
  onMainPage: () => void;
}) => {
  const shop = useGameShop();
  const { t, language } = useTranslation();
  const dhikr = useDhikrPoints();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initial = useRef(loadGameShop().sirat);
  const [phase, setPhase] = useState<Phase>(() =>
    initial.current.runState === 'dead' ? 'dead'
      : initial.current.runState === 'paused' && initial.current.runScore > 0 ? 'paused'
        : 'ready');
  const [score, setScore] = useState(initial.current.runScore);
  const [countdown, setCountdown] = useState(3);
  const fmt = (() => {
    try { return new Intl.NumberFormat(language); } catch { return new Intl.NumberFormat('en'); }
  })();

  const g = useRef({
    phase: phase as Phase,
    score: initial.current.runScore,
    ballY: GROUND - BALL_R,
    vy: 0,
    jumps: 0,
    rot: 0,
    pins: [] as Pin[],
    particles: [] as Particle[],
    spawnIn: 520,
    groundPins: 0,
    dieAt: 0,
    cliffAt: 0,
    // World scroll: the ball rolls right while the ground (start
    // cliff, thread marks, bridge planks) moves left under it.
    ballX: BALL_X,
    scroll: 0,
    startCliff: initial.current.runScore === 0 ? BALL_X + 8 : null as number | null,
    endCliff: null as number | null,
    bridge: initial.current.runScore >= 100,
    arriveAt: 0,
    last: 0,
    raf: 0,
  });
  g.current.phase = phase;

  // --- sounds: recorded ball/fire, no music ---
  const audioRef = useRef<{
    ctx: AudioContext; rollGain: GainNode; rollRate: AudioBufferSourceNode;
    fire: HTMLAudioElement | null;
  } | null>(null);
  const ensureAudio = useCallback(() => {
    if (audioRef.current) { void audioRef.current.ctx.resume().catch(() => {}); return audioRef.current; }
    try {
      const ctx = new AudioContext();
      const rollGain = ctx.createGain();
      rollGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      rollGain.connect(filter).connect(ctx.destination);
      const src = ctx.createBufferSource();
      src.loop = true;
      src.connect(rollGain);
      // Rolling = a looped slice of the recorded soccer-ball kick,
      // low-passed into a rumble; rate follows the game speed.
      fetch('/sounds/ball-kick.mp3')
        .then(r => r.arrayBuffer())
        .then(buf => ctx.decodeAudioData(buf))
        .then(decoded => {
          src.buffer = decoded;
          src.loopStart = Math.min(0.15, decoded.duration / 4);
          src.loopEnd = Math.max(src.loopStart + 0.2, decoded.duration - 0.1);
          src.start();
        })
        .catch(() => { /* silent if the recording cannot load */ });
      audioRef.current = { ctx, rollGain, rollRate: src, fire: null };
      return audioRef.current;
    } catch { return null; }
  }, []);
  const setRolling = useCallback((on: boolean, scoreNow = 0) => {
    const a = audioRef.current;
    if (!a) return;
    a.rollGain.gain.setTargetAtTime(on ? 0.16 : 0, a.ctx.currentTime, 0.08);
    try { a.rollRate.playbackRate.setTargetAtTime(0.7 + speedFor(scoreNow, mode) / 900, a.ctx.currentTime, 0.1); } catch { /* not started yet */ }
  }, [mode]);
  const bounceSound = useCallback((vol = 0.5) => {
    const el = new Audio('/sounds/ball-kick.mp3');
    el.volume = vol;
    void el.play().catch(() => {});
  }, []);
  const fireSound = useCallback((on: boolean) => {
    const a = ensureAudio();
    if (!a) return;
    if (on && !a.fire) {
      a.fire = new Audio('/sounds/fireplace-1.mp3');
      a.fire.loop = true;
      a.fire.volume = 0.35;
      void a.fire.play().catch(() => {});
    } else if (!on && a.fire) {
      a.fire.pause();
      a.fire = null;
    }
  }, [ensureAudio]);

  const startCountdown = useCallback((fromScore: number) => {
    g.current.score = fromScore;
    g.current.pins = [];
    g.current.particles = [];
    g.current.ballY = GROUND - BALL_R;
    g.current.vy = 0;
    g.current.jumps = 0;
    g.current.spawnIn = 620;
    g.current.groundPins = 0;
    g.current.ballX = BALL_X;
    g.current.scroll = 0;
    // At checkpoint 0 the ball starts ON the left cliff edge, then
    // rolls onto the thread as the cliff slides away to the left.
    g.current.startCliff = fromScore === 0 ? BALL_X + 8 : null;
    g.current.endCliff = null;
    g.current.bridge = fromScore >= 100;
    setScore(fromScore);
    setCountdown(3);
    setPhase('countdown');
    fireSound(false);
  }, [fireSound]);

  const continueAfterCliff = useCallback(() => {
    const s = g.current;
    s.pins = [];
    s.particles = [];
    s.ballY = GROUND - BALL_R;
    s.vy = 0;
    s.jumps = 0;
    s.spawnIn = 1000;
    s.bridge = true; // endless brown bridge from here on
    setScore(s.score);
    setCountdown(3);
    setPhase('countdown');
    fireSound(false);
  }, [fireSound]);

  const restart = useCallback(() => {
    setSiratRun(0, 'idle');
    startCountdown(0);
  }, [startCountdown]);

  const pause = useCallback(() => {
    if (g.current.phase !== 'playing' && g.current.phase !== 'countdown') return;
    setSiratRun(g.current.score, 'paused');
    setRolling(false);
    setPhase('paused');
  }, [setRolling]);

  const unpause = useCallback(() => {
    if (g.current.phase !== 'paused') return;
    startCountdown(g.current.score);
  }, [startCountdown]);

  const jump = useCallback(() => {
    ensureAudio();
    if (g.current.phase === 'ready') { startCountdown(g.current.score); return; }
    if (g.current.phase !== 'playing') return;
    if (g.current.ballY >= GROUND - BALL_R - 1) {
      g.current.vy = -650;
      g.current.jumps = 1;
      bounceSound(0.35);
    } else if (mode === 'hard' && g.current.jumps < 2) {
      // Hard mode double jump: a second jump in mid-air, high enough
      // to clear a pin flying at the ball too.
      g.current.vy = -650;
      g.current.jumps = 2;
      bounceSound(0.45);
    }
  }, [bounceSound, ensureAudio, mode, startCountdown]);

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
      setSiratRun(s.score, 'paused');
    }
    setRolling(false);
    if (audioRef.current?.fire) { audioRef.current.fire.pause(); audioRef.current.fire = null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keys: Space jump, Ctrl pause/unpause, R restart at 0.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) jump();
      } else if (e.key === 'Control') {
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
  }, [jump, pause, unpause, restart]);

  const die = useCallback(() => {
    const s = g.current;
    s.dieAt = performance.now();
    s.particles = Array.from({ length: 26 }, (_, i) => ({
      x: s.ballX, y: s.ballY,
      vx: (Math.random() - 0.35) * 420,
      vy: -Math.random() * 420 - 60,
      r: 3 + Math.random() * 8,
      dark: i % 3 === 0,
    }));
    setRolling(false);
    bounceSound(0.7);
    fireSound(true);
    setSiratRun(s.score, 'dead');
    setPhase('dying');
  }, [bounceSound, fireSound, setRolling]);

  // Main loop + drawing.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = g.current;
    s.last = performance.now();

    const drawBall = (x: number, y: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();
      ctx.rotate(rot);
      // Black pentagons like the reference football.
      const pent = (cx: number, cy: number, r: number, a: number) => {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const ang = a + (i / 5) * Math.PI * 2;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#151515';
        ctx.fill();
      };
      pent(0, 0, 10, -Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + (i / 5) * Math.PI * 2 + Math.PI / 5;
        pent(Math.cos(ang) * BALL_R * 1.02, Math.sin(ang) * BALL_R * 1.02, 9, ang);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    const drawPin = (pin: Pin, dark: boolean) => {
      const groundColour = dark ? '#facc15' : '#16a34a';
      const airColour = dark ? '#2563eb' : '#dc2626';
      ctx.save();
      if (!pin.air) {
        // Pushpin standing on the thread, sharp end up.
        const x = pin.x;
        ctx.fillStyle = '#c0c6ce';
        ctx.beginPath();
        ctx.moveTo(x, GROUND - 48);
        ctx.lineTo(x - 3.5, GROUND - 18);
        ctx.lineTo(x + 3.5, GROUND - 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = groundColour;
        ctx.beginPath();
        ctx.moveTo(x - 9, GROUND - 20);
        ctx.lineTo(x + 9, GROUND - 20);
        ctx.lineTo(x + 13, GROUND);
        ctx.lineTo(x - 13, GROUND);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x - 9, GROUND - 20, 5, 20);
      } else {
        // Pushpin flying at the ball, sharp end facing left.
        const y = GROUND - 72;
        const x = pin.x;
        ctx.fillStyle = '#c0c6ce';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 30, y - 3.5);
        ctx.lineTo(x + 30, y + 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = airColour;
        ctx.beginPath();
        ctx.moveTo(x + 30, y - 9);
        ctx.lineTo(x + 50, y - 13);
        ctx.lineTo(x + 50, y + 13);
        ctx.lineTo(x + 30, y + 9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + 30, y - 9, 20, 5);
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - s.last) / 1000);
      s.last = now;
      const dark = s.score >= 50;
      const speed = speedFor(s.score, mode);
      const baseSpeed = speedFor(s.score);

      if (s.phase === 'playing') {
        // Ball physics.
        const wasAir = s.ballY < GROUND - BALL_R - 1;
        s.vy += 2700 * dt;
        s.ballY = Math.min(GROUND - BALL_R, s.ballY + s.vy * dt);
        if (s.ballY >= GROUND - BALL_R) {
          if (wasAir && s.vy > 300) bounceSound(0.3);
          s.vy = 0;
          s.jumps = 0;
        }
        s.rot += (speed * dt) / BALL_R;
        setRolling(s.ballY >= GROUND - BALL_R - 1, s.score);
        // The ground moves left as fast as the ball rolls: the start
        // cliff (and later the far cliff) slides away to the left.
        s.scroll += speed * dt;
        if (s.startCliff !== null) {
          s.startCliff -= speed * dt;
          if (s.startCliff < -280) s.startCliff = null;
        }
        if (s.endCliff !== null) {
          s.endCliff -= speed * dt;
          if (s.endCliff + 300 < -40) s.endCliff = null;
        }
        // After hopping onto the far cliff the ball is right of its
        // usual spot; once the cliff has slid past, ease back.
        if (s.bridge && s.ballX > BALL_X
          && (s.endCliff === null || s.endCliff + 300 < s.ballX)) {
          s.ballX = Math.max(BALL_X, s.ballX - speed * 0.55 * dt);
        }

        // Spawn pins with Chrome-dino-like random gaps.
        s.spawnIn -= speed * dt;
        const pinsAhead = s.pins.filter(pn => !pn.counted).length;
        if (s.spawnIn <= 0 && (s.score >= 100 || s.score + pinsAhead < 100)) {
          const air = s.score >= 3 && Math.random() < 0.28;
          s.pins.push({ x: W + 60, air, counted: false });
          s.spawnIn = (air ? 460 : 350) + Math.random() * 330 + speed * 0.22;
        }
        for (const pin of s.pins) pin.x -= speed * dt;
        s.pins = s.pins.filter(p => p.x > -80);

        // Collision (forgiving hitboxes): ground pin must be jumped,
        // air pin passes over a grounded ball but hits a jumping one.
        for (const pin of s.pins) {
          const hit = pin.air
            ? s.ballX + BALL_R * 0.8 > pin.x && s.ballX - BALL_R * 0.8 < pin.x + 50
              && s.ballY - BALL_R * 0.8 < GROUND - 58 && s.ballY + BALL_R * 0.8 > GROUND - 86
            : Math.abs(pin.x - s.ballX) < BALL_R * 0.8 + 7
              && s.ballY + BALL_R * 0.85 > GROUND - 46;
          if (hit) { die(); break; }
          if (!pin.counted && pin.x + (pin.air ? 50 : 13) < s.ballX - BALL_R) {
            pin.counted = true;
            s.score += 1;
            setScore(s.score);
            recordSiratCheckpoint(s.score);
            if (s.score === 100) {
              // Pins stop; the far cliff comes in from the right and
              // the ball hops onto it, then the video plays (once).
              s.cliffAt = now;
              s.arriveAt = now;
              s.endCliff = W + 60;
              setSiratRun(100, 'paused');
              setPhase('arriving');
            }
          }
        }
      } else if (s.phase === 'arriving') {
        const t01 = Math.min(1, (now - s.arriveAt) / 1700);
        const ease = 1 - Math.pow(1 - t01, 3);
        s.scroll += baseSpeed * dt;
        s.rot += (baseSpeed * dt) / BALL_R;
        setRolling(t01 < 0.35, s.score);
        for (const pin of s.pins) pin.x -= baseSpeed * dt;
        s.pins = s.pins.filter(pn => pn.x > -80);
        s.endCliff = (W + 60) + ((W - 300) - (W + 60)) * ease;
        s.ballX = BALL_X + ((W - 190) - BALL_X) * ease;
        const hop = Math.max(0, Math.min(1, (t01 - 0.35) / 0.65));
        s.ballY = GROUND - BALL_R - Math.sin(hop * Math.PI) * 72;
        if (t01 >= 1) {
          s.ballY = GROUND - BALL_R;
          setRolling(false);
          if (!loadGameShop().sirat.video100Seen) setPhase('video');
          else continueAfterCliff();
        }
      } else if (s.phase === 'dying') {
        for (const p of s.particles) {
          p.vy += 1500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        if (now - s.dieAt > 1700) setPhase('dead');
      } else {
        setRolling(false);
      }

      // --- draw ---
      ctx.fillStyle = dark ? '#101828' : '#f7f7f2';
      ctx.fillRect(0, 0, W, H);
      // Clouds (day) / stars (dark).
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.8)' : 'rgba(120,130,140,0.35)';
      for (let i = 0; i < 7; i++) {
        const cx = ((i * 173 + 60 - s.scroll * 0.25) % (W + 120) + W + 120) % (W + 120) - 60;
        const cy = 34 + (i % 3) * 30;
        if (dark) ctx.fillRect(cx, cy, 3, 3);
        else {
          ctx.beginPath();
          ctx.ellipse(cx, cy, 34, 10, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + 22, cy + 3, 24, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Surface: thin thread until 100, then an endless brown bridge.
      if (s.bridge) {
        ctx.fillStyle = '#7c4a21';
        ctx.fillRect(0, GROUND, W, 18);
        ctx.fillStyle = '#96602e';
        ctx.fillRect(0, GROUND, W, 7);
        ctx.strokeStyle = 'rgba(46,26,10,0.85)';
        ctx.lineWidth = 3;
        for (let x = -(s.scroll % 48); x < W; x += 48) {
          ctx.beginPath(); ctx.moveTo(x, GROUND); ctx.lineTo(x, GROUND + 18); ctx.stroke();
        }
        ctx.fillStyle = '#5d3717';
        ctx.fillRect(0, GROUND + 26, W, 9);
        for (let x = -(s.scroll % 144); x < W; x += 144) {
          ctx.fillRect(x, GROUND + 18, 12, H - GROUND - 18);
          ctx.strokeStyle = '#5d3717';
          ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(x + 6, GROUND + 35); ctx.lineTo(x + 78, H - 6); ctx.stroke();
        }
      } else {
        // One long thread line only — nothing under it.
        ctx.strokeStyle = dark ? '#e5e7eb' : '#333333';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.startCliff ?? 0, GROUND);
        ctx.lineTo(s.endCliff ?? W, GROUND);
        ctx.stroke();
      }
      // Start cliff: ball begins on its right edge; it slides left away.
      ctx.fillStyle = dark ? '#1f2937' : '#2b2b2b';
      if (s.startCliff !== null) {
        const x = s.startCliff;
        ctx.beginPath();
        ctx.moveTo(x - 300, GROUND);
        ctx.lineTo(x, GROUND);
        ctx.lineTo(x - 34, H);
        ctx.lineTo(x - 300, H);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dark ? '#374151' : '#454545';
        ctx.fillRect(x - 300, GROUND, 300, 7);
      }
      // Far cliff at 100: arrives from the right, later slides left away.
      if (s.endCliff !== null) {
        const x = s.endCliff;
        ctx.fillStyle = dark ? '#1f2937' : '#2b2b2b';
        ctx.beginPath();
        ctx.moveTo(x, GROUND);
        ctx.lineTo(x + 300, GROUND);
        ctx.lineTo(x + 300, H);
        ctx.lineTo(x + 34, H);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = dark ? '#374151' : '#454545';
        ctx.fillRect(x, GROUND, 300, 7);
      }

      for (const pin of s.pins) drawPin(pin, dark);

      if (s.phase === 'dying' || s.phase === 'dead') {
        // Bottom turns to fire; ball pieces fall into it and burn.
        for (let x = 0; x < W; x += 18) {
          const fh = 34 + Math.sin(now / 90 + x * 0.7) * 14 + Math.random() * 12;
          const grad = ctx.createLinearGradient(0, H, 0, H - fh - 30);
          grad.addColorStop(0, '#dc2626');
          grad.addColorStop(0.55, '#f97316');
          grad.addColorStop(1, 'rgba(250,204,21,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x, H);
          ctx.lineTo(x + 9, H - fh - 26);
          ctx.lineTo(x + 18, H);
          ctx.closePath();
          ctx.fill();
        }
        for (const p of s.particles) {
          if (p.y > H - 26) continue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.dark ? '#151515' : '#ffffff';
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.4)';
          ctx.stroke();
        }
      } else {
        // Includes 'video': ball rests on the far cliff (ballX there).
        drawBall(s.ballX, s.ballY, s.rot);
      }

      // "Checkpoint N" in the middle top, big on a pill so it is
      // clearly visible while playing.
      ctx.font = 'bold 30px ui-monospace, monospace';
      const cpLabel = `${t('game.sirat.checkpoint')} ${s.score}`;
      const cpW = ctx.measureText(cpLabel).width + 36;
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.92)' : 'rgba(20,20,20,0.88)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - cpW / 2, 10, cpW, 44, 22);
      ctx.fill();
      ctx.fillStyle = dark ? '#111827' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(cpLabel, W / 2, 42);
      ctx.font = 'bold 24px ui-monospace, monospace';
      ctx.fillStyle = dark ? '#e5e7eb' : '#444444';
      ctx.textAlign = 'left';
      ctx.fillText(t('game.sirat.name'), 18, 40);

      s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounceSound, continueAfterCliff, die, mode, setRolling, t]);

  const useCheckpoint = () => {
    // Not enough dhikr points: nothing happens.
    if (!spendDhikrPoints(score)) return;
    fireSound(false);
    startCountdown(score);
  };

  return (
    <div className="relative select-none">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        aria-label={t('game.sirat.name')}
        className="block h-auto w-full cursor-pointer rounded-lg border border-black/30"
        style={{ touchAction: 'manipulation' }}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); jump(); }}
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
        // Every game (Iman, 2026-12-31): one short explanation, then
        // the Play button. Nothing more.
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
          <p className="text-2xl font-black text-neutral-800 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)] sm:text-3xl">
            {t('game.sirat.name')}
          </p>
          <p className="max-w-md px-4 text-sm font-semibold text-neutral-700 sm:text-base">
            {t('game.sirat.how')}
          </p>
          <button type="button"
            onClick={(e) => { e.stopPropagation(); ensureAudio(); startCountdown(score); }}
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
            src="/video/sirat-100.mp4"
            autoPlay
            controls
            playsInline
            aria-label={t('game.sirat.video')}
            className="max-h-full w-full max-w-2xl rounded-lg"
            onEnded={() => { markSiratVideo100Seen(); continueAfterCliff(); }}
          />
          <button type="button" aria-label={t('common.close')} title={t('common.close')}
            onClick={(e) => {
              e.stopPropagation();
              markSiratVideo100Seen();
              continueAfterCliff();
            }}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      {phase === 'dead' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-3">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 p-4 text-center text-white shadow-xl">
            <p className="text-xl font-black">{t('game.sirat.dead')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.sirat.best, score))}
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
              <button type="button" onClick={(e) => { e.stopPropagation(); fireSound(false); restart(); }}
                className="min-h-12 rounded-lg bg-red-700 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.restart')}
              </button>
            </div>
          </div>
        </div>
      )}
      <p className="mt-2 text-center text-xs font-semibold text-white/85 sm:text-sm">
        {t('game.sirat.keys')}
      </p>
    </div>
  );
};
