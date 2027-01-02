import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  loadGameShop, markKnowledgeVideo100Seen, recordKnowledgeCheckpoint, setKnowledgeRun,
  useGameShop, type GameMode, type KnowledgeLetter, type KnowledgeRunState,
} from '@/lib/gameShop';
import { spendDhikrPoints, useDhikrPoints } from '@/lib/dhikrPoints';

// Distraction (game 5, named by Iman 2027-01-01; book symbol),
// Pac-Man style (Iman, 2027-01-01): the yellow Pac-Man is
// replaced by a book that opens and closes like a mouth, the ghosts
// by a phone, a controller, headphones and a mouse (self-made icons,
// all the same size as the book). The maze follows the reference
// level: blue walls on black, side tunnel, ghost house in the
// middle, checkpoint above the middle like the HIGH SCORE banner,
// no bottom lives/fruit row and no score counters. Exactly 60 coins
// (+1 each) and the 4 objects at +10 each make the level's 100
// checkpoints. The power point is a random Arabic letter: eating it
// gives a 5-second superpower (Iman, 2027-01-01) — the book moves a
// little faster, the objects are highlighted in another colour and
// can be eaten; after the superpower ends, the missing letter
// respawns elsewhere in the maze as a new random letter, so the
// level can always still be finished. An object catching the book
// (before or after the superpower) gives the usual popup. Beating
// the level (checkpoint 100) plays the approved Distraction video
// once (Iman, 2027-01-02), then the win popup offers Continue
// (same map again, checkpoint score carrying on, different random
// letters) or Restart from 0; the video then unlocks in the
// gallery for replay. The book is white and the objects are red,
// not white (Iman, 2027-01-02). Death /
// Restart choice restarts at 0 checkpoints like the other games.
// Controls: W/Z up, A/Q left, S down, D right (arrows and swipe
// too); hitting a wall does nothing. 3-second countdown before the
// game starts again. Sounds are Iman's picks, kept separate:
// woosh 1 first half when eating a letter, rah = blop 3 first half
// when eating an object, break 3 first half looped during the
// 5-second superpower, blop 2 first half when an object eats the
// book. No music.
const COLS = 21;
const ROWS = 22;
const TILE = 28;
const HEADER = 64;
const W = 600;
const H = HEADER + ROWS * TILE + 16;
const OX = (W - COLS * TILE) / 2;
const SIZE = 26; // book and objects are the same size
const POWER_SECONDS = 5;
// Object speed vs the book (Iman, 2027-01-02): easy a little slower than
// the book's default speed, hard exactly the book's default speed.
const BOOK_SPEED = 5.6;
const BOOK_POWER_SPEED = 6.4;
const OBJECT_SPEED_EASY = BOOK_SPEED - 0.6;
const OBJECT_SPEED_HARD = BOOK_SPEED;

const MAP = [
  '#####################',
  '#.........#.........#',
  '#.###.###.#.###.###.#',
  '#P###.###.#.###.###P#',
  '#...................#',
  '#.###.#.#####.#.###.#',
  '#.....#...#...#.....#',
  '#####.###.#.###.#####',
  '    #.#.......#.#    ',
  '#####.#.##-##.#.#####',
  '.......#     #.......',
  '#####.#.#####.#.#####',
  '    #.#.......#.#    ',
  '#####.#.#####.#.#####',
  '#.........#.........#',
  '#.###.###.#.###.###.#',
  '#P..#.....B.....#..P#',
  '###.#.#.#####.#.#.###',
  '#.....#...#...#.....#',
  '#.#######.#.#######.#',
  '#...................#',
  '#####################',
];
// Exactly 60 coins (+1 checkpoint each), spread symmetrically over
// the maze; with the 4 objects at +10 the level is 100 checkpoints.
const COINS: [number, number][] = [
  [1, 1], [4, 1], [7, 1], [13, 1], [16, 1], [19, 1],
  [5, 2], [15, 2],
  [9, 3], [11, 3],
  [1, 4], [4, 4], [7, 4], [10, 4], [13, 4], [16, 4], [19, 4],
  [1, 5], [19, 5],
  [2, 6], [8, 6], [12, 6], [18, 6],
  [5, 7], [15, 7],
  [8, 8], [12, 8],
  [5, 9], [15, 9],
  [5, 11], [15, 11],
  [8, 12], [12, 12],
  [5, 13], [15, 13],
  [2, 14], [5, 14], [8, 14], [12, 14], [15, 14], [18, 14],
  [9, 15], [11, 15],
  [6, 16], [8, 16], [12, 16], [14, 16],
  [3, 17], [17, 17],
  [2, 18], [8, 18], [12, 18], [18, 18],
  [1, 19], [19, 19],
  [3, 20], [7, 20], [10, 20], [13, 20], [17, 20],
];
const LETTER_SPOTS: [number, number][] = [[1, 3], [19, 3], [1, 16], [19, 16]];
const ARABIC_LETTERS = ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const LETTER_COLOURS = ['#f97316', '#3b82f6', '#eab308', '#a855f7', '#14b8a6', '#ec4899', '#22c55e', '#ef4444'];

type DirName = 'up' | 'left' | 'down' | 'right';
const DIRS: Record<DirName, { x: number; y: number }> = {
  up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, down: { x: 0, y: 1 }, right: { x: 1, y: 0 },
};
const REVERSE: Record<DirName, DirName> = { up: 'down', down: 'up', left: 'right', right: 'left' };
// Classic ghost decision preference order.
const DIR_ORDER: DirName[] = ['up', 'left', 'down', 'right'];
type ObjectKind = 'phone' | 'controller' | 'headphones' | 'mouse';
const OBJECT_KINDS: ObjectKind[] = ['phone', 'controller', 'headphones', 'mouse'];
const SCATTER: Record<ObjectKind, { x: number; y: number }> = {
  phone: { x: 19, y: 1 }, controller: { x: 1, y: 1 },
  headphones: { x: 19, y: 20 }, mouse: { x: 1, y: 20 },
};
const RELEASE_AT = [0, 1.5, 4, 7];

type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'dead' | 'video' | 'won';
interface Entity { x: number; y: number; dir: DirName }
interface GameObject extends Entity {
  kind: ObjectKind;
  state: 'house' | 'leaving' | 'active' | 'eaten';
}
interface Flash { x: number; y: number; text: string; at: number }

const tileAt = (col: number, row: number): string => {
  if (row === 10 && (col < 0 || col >= COLS)) return '.';
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return '#';
  return MAP[row][col];
};
const walkable = (col: number, row: number) => '.PB'.includes(tileAt(col, row));
const randomLetters = (avoid: string[] = []): KnowledgeLetter[] => {
  const pool = [...ARABIC_LETTERS].sort(() => Math.random() - 0.5);
  const picked = pool.slice(0, 4);
  if (picked.join('') === avoid.join('')) picked.reverse();
  return LETTER_SPOTS.map(([x, y], i) => ({ letter: picked[i], x, y, present: true }));
};

export const KnowledgeGame = ({ mode, onClose, onMainPage }: {
  mode: GameMode;
  onClose: () => void;
  onMainPage: () => void;
}) => {
  const shop = useGameShop();
  const { t, language } = useTranslation();
  const dhikr = useDhikrPoints();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initial = useRef(
    mode === 'hard' ? loadGameShop().knowledge.runHard : loadGameShop().knowledge.runEasy,
  );
  const [phase, setPhase] = useState<Phase>(() =>
    initial.current.state === 'dead' ? 'dead'
      : initial.current.state === 'won'
        ? (loadGameShop().knowledge.video100Seen ? 'won' : 'video')
        : initial.current.state === 'paused' && initial.current.score > 0 ? 'paused'
          : 'ready');
  const [score, setScore] = useState(initial.current.score);
  const [countdown, setCountdown] = useState(3);
  const fmt = (() => {
    try { return new Intl.NumberFormat(language); } catch { return new Intl.NumberFormat('en'); }
  })();

  const g = useRef({
    phase: phase as Phase,
    score: initial.current.score,
    base: initial.current.base,
    level: initial.current.level,
    coinsTaken: new Set(initial.current.coins),
    objectsEaten: new Set(initial.current.objects),
    letters: initial.current.letters.length === 4
      ? initial.current.letters.map(l => ({ ...l }))
      : randomLetters(),
    book: { x: 10.5, y: 16.5, dir: 'left' as DirName } as Entity,
    desired: 'left' as DirName,
    objects: [] as GameObject[],
    elapsed: 0,
    powerLeft: 0,
    scatterMode: true,
    flashes: [] as Flash[],
    swipe: null as { x: number; y: number } | null,
    last: 0,
    raf: 0,
  });
  g.current.phase = phase;

  // Iman's chosen recordings, separate sounds: woosh 1 first half
  // (eat a letter), rah = blop 3 first half (eat an object),
  // break 3 first half looped during the superpower, blop 2 first
  // half (an object eats the book). No music, no other sounds.
  const sounds = useRef<Record<string, HTMLAudioElement>>({});
  const superLoop = useRef<HTMLAudioElement | null>(null);
  const playSound = useCallback((name: 'woosh' | 'eat-rah' | 'blop', volume = 0.85) => {
    try {
      const base = sounds.current[name] ?? new Audio(`/sounds/knowledge-${name}.mp3`);
      sounds.current[name] = base;
      const el = base.cloneNode() as HTMLAudioElement;
      el.volume = Math.min(1, volume);
      void el.play().catch(() => {});
    } catch { /* silent if audio is unavailable */ }
  }, []);
  const startSuperLoop = useCallback(() => {
    try {
      if (!superLoop.current) {
        superLoop.current = new Audio('/sounds/knowledge-super-loop.mp3');
        superLoop.current.loop = true;
        superLoop.current.volume = 0.8;
      }
      void superLoop.current.play().catch(() => {});
    } catch { /* silent if audio is unavailable */ }
  }, []);
  const stopSuperLoop = useCallback(() => {
    try { superLoop.current?.pause(); } catch { /* ignore */ }
  }, []);
  useEffect(() => () => stopSuperLoop(), [stopSuperLoop]);

  const persist = useCallback((state: KnowledgeRunState) => {
    const s = g.current;
    setKnowledgeRun(mode, {
      score: s.score, base: s.base, level: s.level,
      coins: [...s.coinsTaken], objects: [...s.objectsEaten],
      letters: s.letters.map(l => ({ ...l })),
      state,
    });
  }, [mode]);

  // After the superpower ends, each missing letter respawns
  // elsewhere in the maze as a new random letter.
  const respawnMissingLetters = useCallback(() => {
    const s = g.current;
    for (const letter of s.letters) {
      if (letter.present) continue;
      const candidates: [number, number][] = [];
      for (let row = 1; row < ROWS - 1; row++) {
        for (let col = 1; col < COLS - 1; col++) {
          if (!walkable(col, row) || row === 10) continue;
          if (col === 10 && (row === 8 || row === 16)) continue;
          if (Math.hypot(col + 0.5 - s.book.x, row + 0.5 - s.book.y) < 4) continue;
          if (s.objects.some(o => o.state === 'active'
            && Math.hypot(col + 0.5 - o.x, row + 0.5 - o.y) < 3)) continue;
          if (s.letters.some(l => l.present && l.x === col && l.y === row)) continue;
          if (COINS.some(([cx, cy], i) => cx === col && cy === row && !s.coinsTaken.has(i))) continue;
          candidates.push([col, row]);
        }
      }
      if (candidates.length === 0) continue;
      const [x, y] = candidates[Math.floor(Math.random() * candidates.length)];
      const pool = ARABIC_LETTERS.filter(l => !s.letters.some(o => o.present && o.letter === l));
      letter.letter = pool[Math.floor(Math.random() * pool.length)] ?? 'ا';
      letter.x = x;
      letter.y = y;
      letter.present = true;
    }
  }, []);

  const resetPositions = useCallback(() => {
    const s = g.current;
    s.book = { x: 10.5, y: 16.5, dir: 'left' };
    s.desired = 'left';
    s.elapsed = 0;
    s.powerLeft = 0;
    s.scatterMode = true;
    s.objects = OBJECT_KINDS.map((kind, i) => ({
      kind,
      x: i === 0 ? 10.5 : 8.5 + i,
      y: i === 0 ? 8.5 : 10.5,
      dir: 'left' as DirName,
      state: s.objectsEaten.has(i) ? 'eaten' as const
        : i === 0 ? 'active' as const : 'house' as const,
    }));
    stopSuperLoop();
    // The superpower is over, so any missing letter respawns
    // elsewhere instead of staying gone.
    if (s.letters.some(l => !l.present)) respawnMissingLetters();
  }, [respawnMissingLetters, stopSuperLoop]);
  if (g.current.objects.length === 0) resetPositions();

  const startCountdown = useCallback(() => {
    setCountdown(3);
    setPhase('countdown');
  }, []);

  const restart = useCallback(() => {
    const s = g.current;
    s.score = 0;
    s.base = 0;
    s.level = 1;
    s.coinsTaken = new Set();
    s.objectsEaten = new Set();
    s.letters = randomLetters(s.letters.map(l => l.letter));
    setScore(0);
    resetPositions();
    persist('paused');
    startCountdown();
  }, [persist, resetPositions, startCountdown]);

  const pause = useCallback(() => {
    if (g.current.phase !== 'playing' && g.current.phase !== 'countdown') return;
    stopSuperLoop();
    persist('paused');
    setPhase('paused');
  }, [persist, stopSuperLoop]);

  const unpause = useCallback(() => {
    if (g.current.phase !== 'paused') return;
    startCountdown();
  }, [startCountdown]);

  // 3-second countdown (3-2-1-0) before the game starts again.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown < 0) {
      setPhase('playing');
      if (g.current.powerLeft > 0) startSuperLoop();
      return;
    }
    const id = window.setTimeout(() => setCountdown(c => c - 1), 750);
    return () => window.clearTimeout(id);
  }, [phase, countdown, startSuperLoop]);

  // Leaving the game/room unpaused auto-pauses at the checkpoint.
  useEffect(() => () => {
    const s = g.current;
    if (s.phase === 'playing' || s.phase === 'countdown') persist('paused');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keys: W/Z up, A/Q left, S down, D right (arrows too), Ctrl
  // pause/unpause, R restart at 0 like the previous games.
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
      } else {
        const dir: DirName | null =
          k === 'w' || k === 'z' || k === 'arrowup' ? 'up'
            : k === 'a' || k === 'q' || k === 'arrowleft' ? 'left'
              : k === 's' || k === 'arrowdown' ? 'down'
                : k === 'd' || k === 'arrowright' ? 'right' : null;
        if (dir) {
          e.preventDefault();
          g.current.desired = dir;
        }
      }
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [pause, unpause, restart]);

  const die = useCallback(() => {
    playSound('blop', 0.9);
    stopSuperLoop();
    persist('dead');
    setPhase('dead');
  }, [persist, playSound, stopSuperLoop]);

  const winLevel = useCallback(() => {
    stopSuperLoop();
    persist('won');
    // Checkpoint-100 video plays once, then Continue/Restart.
    setPhase(loadGameShop().knowledge.video100Seen ? 'won' : 'video');
  }, [persist, stopSuperLoop]);

  // Main loop + drawing.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = g.current;
    s.last = performance.now();

    const atCenter = (e: Entity) =>
      Math.abs((e.x % 1) - 0.5) < 1e-6 && Math.abs((e.y % 1) - 0.5) < 1e-6;
    const canGo = (e: Entity, dir: DirName) => {
      const col = Math.floor(e.x) + DIRS[dir].x;
      const row = Math.floor(e.y) + DIRS[dir].y;
      return walkable(col, row);
    };
    // Move along the corridor, deciding direction at tile centres.
    // Hitting a wall does nothing: the book just stops there.
    const moveEntity = (e: Entity, dist: number, decide: () => void) => {
      let left = dist;
      while (left > 0) {
        if (atCenter(e)) {
          decide();
          if (!canGo(e, e.dir)) return;
        }
        const d = DIRS[e.dir];
        const along = d.x !== 0 ? e.x : e.y;
        const progress = ((along - 0.5) % 1 + 1) % 1;
        const toCenter = d.x + d.y > 0 ? (progress === 0 ? 1 : 1 - progress)
          : (progress === 0 ? 1 : progress);
        const step = Math.min(left, toCenter);
        e.x += d.x * step;
        e.y += d.y * step;
        if (step === toCenter) {
          if (d.x !== 0) e.x = Math.round(e.x - 0.5) + 0.5;
          else e.y = Math.round(e.y - 0.5) + 0.5;
        }
        left -= step;
        // Side tunnel wraps around.
        if (e.x < -0.5) e.x = COLS + 0.5;
        if (e.x > COLS + 0.5) e.x = -0.5;
      }
    };

    const chaseTarget = (o: GameObject): { x: number; y: number } => {
      const bookTile = { x: Math.floor(s.book.x), y: Math.floor(s.book.y) };
      const ahead = {
        x: bookTile.x + DIRS[s.book.dir].x * 4,
        y: bookTile.y + DIRS[s.book.dir].y * 4,
      };
      switch (o.kind) {
        case 'phone': return bookTile; // chases the book directly
        case 'controller': return ahead; // aims ahead of the book
        case 'headphones': { // flanks via the phone's position
          const phone = s.objects[0];
          const pivot = {
            x: bookTile.x + DIRS[s.book.dir].x * 2,
            y: bookTile.y + DIRS[s.book.dir].y * 2,
          };
          return { x: pivot.x * 2 - Math.floor(phone.x), y: pivot.y * 2 - Math.floor(phone.y) };
        }
        case 'mouse': // shy: chases until close, then retreats
          return Math.hypot(o.x - s.book.x, o.y - s.book.y) > 8 ? bookTile : SCATTER.mouse;
      }
    };

    const decideObject = (o: GameObject) => {
      const options = DIR_ORDER.filter(dir => dir !== REVERSE[o.dir] && canGo(o, dir));
      const choices = options.length > 0 ? options
        : DIR_ORDER.filter(dir => canGo(o, dir));
      if (choices.length === 0) return;
      if (s.powerLeft > 0) {
        // Frightened: run randomly, highlighted in another colour.
        o.dir = choices[Math.floor(Math.random() * choices.length)];
        return;
      }
      const target = s.scatterMode ? SCATTER[o.kind] : chaseTarget(o);
      let best = choices[0];
      let bestDist = Infinity;
      for (const dir of choices) {
        const nx = Math.floor(o.x) + DIRS[dir].x;
        const ny = Math.floor(o.y) + DIRS[dir].y;
        const dist = Math.hypot(nx - target.x, ny - target.y);
        if (dist < bestDist) { bestDist = dist; best = dir; }
      }
      o.dir = best;
    };

    const addScore = (points: number) => {
      s.score += points;
      setScore(s.score);
      recordKnowledgeCheckpoint(s.score);
    };

    const update = (dt: number) => {
      s.elapsed += dt;
      // Scatter/chase waves like the original ghosts.
      const cycle = s.elapsed % 54;
      const scatter = cycle < 7 || (cycle >= 27 && cycle < 34) || cycle >= 54 - 5;
      if (scatter !== s.scatterMode) {
        s.scatterMode = scatter;
        for (const o of s.objects) {
          if (o.state === 'active') o.dir = REVERSE[o.dir];
        }
      }
      if (s.powerLeft > 0) {
        s.powerLeft -= dt;
        if (s.powerLeft <= 0) {
          s.powerLeft = 0;
          stopSuperLoop();
          respawnMissingLetters();
          persist('paused');
        }
      }

      // Book: a little faster during the superpower.
      if (s.desired === REVERSE[s.book.dir]) s.book.dir = s.desired;
      const bookSpeed = s.powerLeft > 0 ? BOOK_POWER_SPEED : BOOK_SPEED;
      moveEntity(s.book, bookSpeed * dt, () => {
        if (canGo(s.book, s.desired)) s.book.dir = s.desired;
      });

      // Coins: exactly 60 in the maze, +1 checkpoint each.
      COINS.forEach(([cx, cy], i) => {
        if (s.coinsTaken.has(i)) return;
        if (Math.hypot(s.book.x - (cx + 0.5), s.book.y - (cy + 0.5)) < 0.5) {
          s.coinsTaken.add(i);
          addScore(1);
          persist('paused');
        }
      });
      // Arabic letter: 5-second superpower, woosh + looped break 3.
      for (const letter of s.letters) {
        if (!letter.present) continue;
        if (Math.hypot(s.book.x - (letter.x + 0.5), s.book.y - (letter.y + 0.5)) < 0.55) {
          letter.present = false;
          s.powerLeft = POWER_SECONDS;
          playSound('woosh');
          startSuperLoop();
          for (const o of s.objects) {
            if (o.state === 'active') o.dir = REVERSE[o.dir];
          }
          s.flashes.push({ x: letter.x + 0.5, y: letter.y, text: letter.letter, at: performance.now() });
          persist('paused');
        }
      }

      // Objects (the ghosts) follow the book: easy a little slower than
      // the book's default speed, hard the same speed as the book. No
      // per-level speed-up, so they never outrun that rule.
      for (let i = 0; i < s.objects.length; i++) {
        const o = s.objects[i];
        if (o.state === 'eaten') continue;
        if (o.state === 'house') {
          o.y = 10.5 + Math.sin(s.elapsed * 4 + i * 1.7) * 0.08;
          if (s.elapsed >= RELEASE_AT[i]) { o.state = 'leaving'; o.y = 10.5; }
          continue;
        }
        if (o.state === 'leaving') {
          const speed = 3 * dt;
          if (Math.abs(o.x - 10.5) > 0.01) {
            o.x += Math.sign(10.5 - o.x) * Math.min(speed, Math.abs(10.5 - o.x));
          } else if (o.y > 8.5) {
            o.y = Math.max(8.5, o.y - speed);
          } else {
            o.state = 'active';
            o.dir = Math.random() < 0.5 ? 'left' : 'right';
          }
          continue;
        }
        const inTunnel = Math.floor(o.y) === 10 && (o.x < 6 || o.x > COLS - 6);
        const speed = s.powerLeft > 0 ? 3.2
          : inTunnel ? 3.2
            : mode === 'hard' ? OBJECT_SPEED_HARD : OBJECT_SPEED_EASY;
        moveEntity(o, speed * dt, () => decideObject(o));
      }

      // Object catches the book, or the powered book eats the object.
      for (let i = 0; i < s.objects.length; i++) {
        const o = s.objects[i];
        if (o.state !== 'active') continue;
        if (Math.hypot(o.x - s.book.x, o.y - s.book.y) >= 0.55) continue;
        if (s.powerLeft > 0) {
          o.state = 'eaten';
          playSound('eat-rah', 0.9);
          s.objectsEaten.add(i);
          addScore(10);
          s.flashes.push({ x: o.x, y: o.y - 0.6, text: '+10', at: performance.now() });
          persist('paused');
        } else {
          die();
          return;
        }
      }

      // Level beaten: 60 coins + 4 objects = 100 checkpoints.
      if (s.score - s.base >= 100) winLevel();
    };

    const px = (x: number) => OX + x * TILE;
    const py = (y: number) => HEADER + y * TILE;

    const drawBook = (now: number) => {
      const angle = Math.atan2(DIRS[s.book.dir].y, DIRS[s.book.dir].x);
      // Opens and closes like a mouth.
      const open = 0.12 + (Math.sin(now / 90) * 0.5 + 0.5) * 0.5;
      ctx.save();
      ctx.translate(px(s.book.x), py(s.book.y));
      ctx.rotate(angle);
      const r = SIZE / 2;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.rotate(side * open);
        // White book (Iman, 2027-01-02).
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, -r * 0.28);
        ctx.lineTo(r, r * 0.28);
        ctx.closePath();
        ctx.fill();
        // Page inside the white cover, pale grey so the mouth reads.
        ctx.fillStyle = '#d1d5db';
        ctx.beginPath();
        ctx.moveTo(-r + 2, 0);
        ctx.lineTo(r - 2, -r * 0.16);
        ctx.lineTo(r - 2, r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Spine.
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(-r - 1, -r * 0.72, 4, r * 1.44);
      ctx.restore();
    };

    const drawObject = (o: GameObject, now: number) => {
      const r = SIZE / 2;
      ctx.save();
      ctx.translate(px(o.x), py(o.y));
      // Highlighted in another colour during the superpower,
      // flashing in the last 2 seconds.
      if (s.powerLeft > 0 && o.state === 'active') {
        const flash = s.powerLeft < 2 && Math.floor(now / 220) % 2 === 0;
        ctx.fillStyle = flash ? 'rgba(147,197,253,0.95)' : 'rgba(37,99,235,0.95)';
        ctx.beginPath();
        ctx.roundRect(-r - 2, -r - 2, SIZE + 4, SIZE + 4, 7);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (o.kind === 'phone') {
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.roundRect(-r * 0.52, -r, r * 1.04, SIZE, 4);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, -r * 0.86, r * 0.84, SIZE * 0.82, 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.roundRect(-r * 0.2, -r * 0.92, r * 0.4, 3, 1.5);
        ctx.fill();
      } else if (o.kind === 'controller') {
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.62);
        ctx.lineTo(r * 0.55, -r * 0.62);
        ctx.quadraticCurveTo(r * 1.05, -r * 0.5, r * 0.92, r * 0.72);
        ctx.quadraticCurveTo(r * 0.82, r * 1.02, r * 0.48, r * 0.72);
        ctx.lineTo(r * 0.3, r * 0.42);
        ctx.lineTo(-r * 0.3, r * 0.42);
        ctx.lineTo(-r * 0.48, r * 0.72);
        ctx.quadraticCurveTo(-r * 0.82, r * 1.02, -r * 0.92, r * 0.72);
        ctx.quadraticCurveTo(-r * 1.05, -r * 0.5, -r * 0.55, -r * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.roundRect(-r * 0.55, -r * 0.62, r * 1.1, r * 0.55, 3);
        ctx.fill();
        // D-pad, buttons and sticks.
        ctx.fillStyle = '#111827';
        ctx.fillRect(-r * 0.78, -r * 0.42, r * 0.42, r * 0.16);
        ctx.fillRect(-r * 0.65, -r * 0.55, r * 0.16, r * 0.42);
        for (const [bx, by] of [[0.58, -0.48], [0.78, -0.28], [0.58, -0.08], [0.38, -0.28]]) {
          ctx.beginPath();
          ctx.arc(r * bx, r * by, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const sx of [-0.34, 0.34]) {
          ctx.beginPath();
          ctx.arc(r * sx, r * 0.28, r * 0.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fecaca';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(r * sx, r * 0.28, r * 0.12, 0, Math.PI * 2);
          ctx.fillStyle = '#111827';
          ctx.fill();
        }
      } else if (o.kind === 'headphones') {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, r * 0.18, r * 0.78, Math.PI, 0);
        ctx.stroke();
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.ellipse(side * r * 0.78, r * 0.42, r * 0.3, r * 0.52, side * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.ellipse(side * r * 0.7, r * 0.42, r * 0.16, r * 0.38, side * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Mouse.
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.68, r * 0.95, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fecaca';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.95);
        ctx.lineTo(0, -r * 0.25);
        ctx.stroke();
        ctx.fillStyle = '#fca5a5';
        ctx.strokeStyle = '#991b1b';
        ctx.beginPath();
        ctx.roundRect(-2.2, -r * 0.78, 4.4, r * 0.42, 2.2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    const draw = (now: number) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      // Checkpoint above the middle, like the HIGH SCORE banner.
      ctx.font = 'bold 30px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${t('game.sirat.checkpoint')} ${s.score}`, W / 2, 42);

      // Blue maze walls: neon lines along wall/path boundaries.
      ctx.strokeStyle = '#2438ff';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#2438ff';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          if (!walkable(col, row) && tileAt(col, row) !== '-') continue;
          const x = px(col);
          const y = py(row);
          if (!walkable(col, row - 1) && tileAt(col, row - 1) !== '-') {
            ctx.moveTo(x, y + 2); ctx.lineTo(x + TILE, y + 2);
          }
          if (!walkable(col, row + 1) && tileAt(col, row + 1) !== '-') {
            ctx.moveTo(x, y + TILE - 2); ctx.lineTo(x + TILE, y + TILE - 2);
          }
          if (!walkable(col - 1, row)) {
            ctx.moveTo(x + 2, y); ctx.lineTo(x + 2, y + TILE);
          }
          if (!walkable(col + 1, row)) {
            ctx.moveTo(x + TILE - 2, y); ctx.lineTo(x + TILE - 2, y + TILE);
          }
        }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Ghost-house door.
      ctx.strokeStyle = '#f9a8d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px(10), py(9) + TILE / 2);
      ctx.lineTo(px(11), py(9) + TILE / 2);
      ctx.stroke();

      // Coins.
      COINS.forEach(([cx, cy], i) => {
        if (s.coinsTaken.has(i)) return;
        const x = px(cx + 0.5);
        const y = py(cy + 0.5);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(x - 1.6, y - 1.6, 2, 0, Math.PI * 2);
        ctx.fill();
      });
      // Arabic-letter power points, pulsing.
      s.letters.forEach((letter, i) => {
        if (!letter.present) return;
        const pulse = 1 + Math.sin(now / 240 + i) * 0.14;
        ctx.save();
        ctx.translate(px(letter.x + 0.5), py(letter.y + 0.5));
        ctx.scale(pulse, pulse);
        ctx.font = 'bold 25px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = LETTER_COLOURS[i % LETTER_COLOURS.length];
        ctx.shadowBlur = 10;
        ctx.fillStyle = LETTER_COLOURS[i % LETTER_COLOURS.length];
        ctx.fillText(letter.letter, 0, 1);
        ctx.restore();
      });

      for (const o of s.objects) {
        if (o.state !== 'eaten') drawObject(o, now);
      }
      drawBook(now);

      s.flashes = s.flashes.filter(f => now - f.at < 800);
      for (const f of s.flashes) {
        ctx.font = 'bold 22px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#4ade80';
        ctx.fillText(f.text, px(f.x), py(f.y) - (now - f.at) / 28);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - s.last) / 1000);
      s.last = now;
      if (s.phase === 'playing') update(dt);
      draw(now);
      s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [die, mode, persist, playSound, respawnMissingLetters, startSuperLoop, stopSuperLoop, t, winLevel]);

  const useCheckpoint = () => {
    // Not enough dhikr points: nothing happens.
    if (!spendDhikrPoints(score)) return;
    resetPositions();
    startCountdown();
  };
  const continueLevel = () => {
    const s = g.current;
    s.base = s.score;
    s.level += 1;
    s.coinsTaken = new Set();
    s.objectsEaten = new Set();
    s.letters = randomLetters(s.letters.map(l => l.letter));
    resetPositions();
    persist('paused');
    startCountdown();
  };

  return (
    <div className="relative mx-auto w-full max-w-[620px] select-none">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        aria-label={t('game.knowledge.name')}
        className="block h-auto w-full rounded-lg border border-blue-900"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => { g.current.swipe = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const start = g.current.swipe;
          g.current.swipe = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.hypot(dx, dy) < 24) return;
          g.current.desired = Math.abs(dx) > Math.abs(dy)
            ? (dx > 0 ? 'right' : 'left')
            : (dy > 0 ? 'down' : 'up');
        }}
      />
      <div className="absolute right-2 top-2 flex gap-2">
        {(phase === 'playing' || phase === 'countdown') && (
          <button type="button" aria-label={t('game.sirat.pause')} title={t('game.sirat.pause')}
            onClick={(e) => { e.stopPropagation(); pause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
            <Pause className="h-5 w-5" aria-hidden />
          </button>
        )}
        {phase === 'paused' && (
          <button type="button" aria-label={t('game.sirat.resume')} title={t('game.sirat.resume')}
            onClick={(e) => { e.stopPropagation(); unpause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
            <Play className="h-5 w-5" aria-hidden />
          </button>
        )}
        <button type="button" aria-label={t('game.sirat.restart')} title={t('game.sirat.restart')}
          onClick={(e) => { e.stopPropagation(); restart(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
          <RotateCcw className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" aria-label={t('common.close')} title={t('common.close')}
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {phase === 'ready' && (
        <div className="absolute inset-0 flex items-center justify-center p-3">
          <div className="flex max-w-md flex-col items-center gap-2 rounded-2xl bg-black/80 p-5 text-center">
            <p className="text-2xl font-black text-white sm:text-3xl">
              {t('game.knowledge.name')}
            </p>
            <p className="text-sm font-semibold text-white/90 sm:text-base">
              {t('game.knowledge.how')}
            </p>
            <button type="button"
              onClick={(e) => { e.stopPropagation(); startCountdown(); }}
              className="mt-1 min-h-11 rounded-lg bg-emerald-600 px-6 py-2 text-base font-black text-white cursor-pointer">
              {t('game.play')}
            </button>
          </div>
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
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 text-center">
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
            src="/video/distraction-100.mp4"
            autoPlay
            controls
            playsInline
            aria-label={t('game.knowledge.video')}
            className="max-h-full w-full max-w-2xl rounded-lg"
            onEnded={() => { markKnowledgeVideo100Seen(); setPhase('won'); }}
          />
          <button type="button" aria-label={t('common.close')} title={t('common.close')}
            onClick={(e) => {
              e.stopPropagation();
              markKnowledgeVideo100Seen();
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
            <p className="text-xl font-black">{t('game.knowledge.win')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.knowledge.best, score))}
            </p>
            <p className="mt-1 text-base font-semibold">
              {t('game.sirat.checkpoint')}: {fmt.format(score)}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); continueLevel(); }}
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
            <p className="text-xl font-black">{t('game.knowledge.dead')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.knowledge.best, score))}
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
        {t('game.knowledge.keys')}
      </p>
    </div>
  );
};
