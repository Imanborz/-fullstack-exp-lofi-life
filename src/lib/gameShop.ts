import { useEffect, useState } from 'react';

// Gaming Room shop / points / records (Iman, 2026-12-31).
// TEST MODE (Iman, 2026-12-31): nothing that happens now counts.
// When Iman says "publish real version", set GAME_TEST_MODE to false
// and bump GAME_EPOCH (e.g. 'real-1') and deploy: every visitor's
// test state is then ignored, so points, checkpoints, records,
// bought items and finished games restart fresh for everyone.
// Purchases are permanent (no refund/undo), an item you cannot afford does
// nothing, and owned items get a green check. Points + purchases +
// represented country live in localStorage; games add points through
// addGamePoints().
export type ShopCategory = 'books' | 'clocks' | 'mats' | 'headphones' | 'dhikr' | 'calendars';
export type ShopItemId = `${ShopCategory}-styles` | `${ShopCategory}-patterns`;
export interface ShopItem { id: ShopItemId; category: ShopCategory; kind: 'styles' | 'patterns'; price: number }
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'books-styles', category: 'books', kind: 'styles', price: 300 },
  { id: 'clocks-styles', category: 'clocks', kind: 'styles', price: 300 },
  { id: 'mats-styles', category: 'mats', kind: 'styles', price: 300 },
  { id: 'headphones-styles', category: 'headphones', kind: 'styles', price: 300 },
  { id: 'dhikr-styles', category: 'dhikr', kind: 'styles', price: 300 },
  { id: 'calendars-styles', category: 'calendars', kind: 'styles', price: 0 },
  { id: 'books-patterns', category: 'books', kind: 'patterns', price: 100 },
  { id: 'headphones-patterns', category: 'headphones', kind: 'patterns', price: 100 },
  { id: 'dhikr-patterns', category: 'dhikr', kind: 'patterns', price: 100 },
  { id: 'mats-patterns', category: 'mats', kind: 'patterns', price: 100 },
  { id: 'clocks-patterns', category: 'clocks', kind: 'patterns', price: 100 },
  { id: 'calendars-patterns', category: 'calendars', kind: 'patterns', price: 100 },
];
export type GameMode = 'easy' | 'hard';
export const GAME_TEST_MODE = true;
export const GAME_EPOCH = 'test-1';
export type SiratRunState = 'idle' | 'paused' | 'dead';
export interface SiratState {
  // Highest checkpoint ever reached; each new checkpoint is earned
  // once per player (restarting never re-earns old checkpoints).
  best: number;
  // Records points from this game: 1 per new checkpoint, +300 once
  // for reaching checkpoint 100 (also paid as shop currency).
  recordPoints: number;
  bonus100: boolean;
  // Current run, so leaving/pausing/dying survives navigation.
  runScore: number;
  runState: SiratRunState;
  video100Seen: boolean;
}
export const SIRAT_DEFAULT: SiratState = {
  best: 0, recordPoints: 0, bonus100: false,
  runScore: 0, runState: 'idle', video100Seen: false,
};
// Scales (game 2): best/records/bonus are SHARED between easy and
// hard — the same game only pays each checkpoint once, whichever
// mode reached it first (Iman, 2026-12-31). The current run is per
// mode, because hard starts at 0 points (at easy checkpoint-50
// speed), not at the easy run's checkpoint.
export type ScalesRunState = 'idle' | 'paused' | 'dead' | 'won';
export interface ScalesRun { score: number; bad: number; state: ScalesRunState }
export interface ScalesState {
  best: number;
  recordPoints: number;
  bonus100: boolean;
  video100Seen: boolean;
  runEasy: ScalesRun;
  runHard: ScalesRun;
}
export const SCALES_DEFAULT: ScalesState = {
  best: 0, recordPoints: 0, bonus100: false, video100Seen: false,
  runEasy: { score: 0, bad: 0, state: 'idle' },
  runHard: { score: 0, bad: 0, state: 'idle' },
};
// Grave (game 3): trivia. Each of the 10 questions pays +10
// checkpoints only the FIRST time this player ever answers it
// correctly (Iman, 2026-12-31): answering an already-solved question
// again in a later run gives no new checkpoints, so the checkpoint
// score is solved.length * 10 (max 100) and +300 is paid once when
// all 10 are solved. The current run (question order + position)
// persists so death/pause/main-page return works like the other
// games; question 10 is always last in every run.
export type GraveRunState = 'idle' | 'paused' | 'dead' | 'won';
export interface GraveState {
  best: number;
  recordPoints: number;
  bonus100: boolean;
  // The grave-questions video plays once, after winning all 10
  // questions (checkpoint 100), like the other games' videos.
  video100Seen: boolean;
  solved: number[];
  runQueue: number[];
  runIndex: number;
  runState: GraveRunState;
  deadReason: 'wrong' | 'time' | '';
}
export const GRAVE_DEFAULT: GraveState = {
  best: 0, recordPoints: 0, bonus100: false, video100Seen: false, solved: [],
  runQueue: [], runIndex: 0, runState: 'idle', deadReason: '',
};
// Heart (game 4): Bubble-Trouble-style black spots. Best/records/
// bonus are SHARED between easy and hard (each checkpoint pays once
// per game across modes, like Scales); the current run (score +
// wave) is per mode. The approved checkpoint-100 video plays once
// (video100Seen), then unlocks in the gallery for replay.
export type HeartRunState = 'idle' | 'paused' | 'dead' | 'won';
export interface HeartRun { score: number; wave: number; state: HeartRunState }
export interface HeartState {
  best: number;
  recordPoints: number;
  bonus100: boolean;
  video100Seen: boolean;
  runEasy: HeartRun;
  runHard: HeartRun;
}
export const HEART_DEFAULT: HeartState = {
  best: 0, recordPoints: 0, bonus100: false, video100Seen: false,
  runEasy: { score: 0, wave: 1, state: 'idle' },
  runHard: { score: 0, wave: 1, state: 'idle' },
};
// Knowledge (game 5): Pac-Man-style book maze. Best/records/bonus
// are SHARED between easy and hard (each checkpoint pays once per
// game across modes); the current run is per mode and keeps the
// level progress (coins/objects/letters taken), so death, pause and
// main-page return resume the same level. A level is exactly 100
// checkpoints: 60 coins + 4 objects at +10. Continuing after a
// finished level restarts the same map with the checkpoint score
// carrying on (base 100, 200, ...) and new random Arabic letters.
// The checkpoint-100 video is made after the game (Iman,
// 2027-01-01), so video100Seen stays false until it is approved
// and added; the gallery square stays locked until then.
export type KnowledgeRunState = 'idle' | 'paused' | 'dead' | 'won';
// One Arabic-letter power point. After it is eaten and the
// 5-second superpower ends, the missing letter respawns elsewhere
// in the maze as a new random letter (Iman, 2027-01-01), so the
// level can always still be finished.
export interface KnowledgeLetter { letter: string; x: number; y: number; present: boolean }
export interface KnowledgeRun {
  score: number; base: number; level: number;
  coins: number[]; objects: number[];
  letters: KnowledgeLetter[];
  state: KnowledgeRunState;
}
export interface KnowledgeState {
  best: number;
  recordPoints: number;
  bonus100: boolean;
  video100Seen: boolean;
  runEasy: KnowledgeRun;
  runHard: KnowledgeRun;
}
const KNOWLEDGE_RUN_DEFAULT: KnowledgeRun = {
  score: 0, base: 0, level: 1, coins: [], objects: [],
  letters: [], state: 'idle',
};
export const KNOWLEDGE_DEFAULT: KnowledgeState = {
  best: 0, recordPoints: 0, bonus100: false, video100Seen: false,
  runEasy: { ...KNOWLEDGE_RUN_DEFAULT },
  runHard: { ...KNOWLEDGE_RUN_DEFAULT },
};
export interface GameShopState {
  points: number; earned: number; owned: ShopItemId[]; country: string;
  // Easy = the games as built; hard = same games, double speed and
  // double jump allowed. Progress (checkpoints/records) is shared.
  mode: GameMode;
  sirat: SiratState;
  scales: ScalesState;
  grave: GraveState;
  heart: HeartState;
  knowledge: KnowledgeState;
}
const freshGameShop = (): GameShopState => ({
  points: 0, earned: 0, owned: [], country: '', mode: 'easy',
  sirat: { ...SIRAT_DEFAULT },
  scales: { ...SCALES_DEFAULT, runEasy: { ...SCALES_DEFAULT.runEasy }, runHard: { ...SCALES_DEFAULT.runHard } },
  grave: { ...GRAVE_DEFAULT, solved: [], runQueue: [] },
  heart: { ...HEART_DEFAULT, runEasy: { ...HEART_DEFAULT.runEasy }, runHard: { ...HEART_DEFAULT.runHard } },
  knowledge: { ...KNOWLEDGE_DEFAULT, runEasy: { ...KNOWLEDGE_RUN_DEFAULT }, runHard: { ...KNOWLEDGE_RUN_DEFAULT } },
});
// State is stored per epoch. During the test epoch the previous
// v2 state is carried over so testing continues where it left off;
// a real epoch never reads any test key, which is what makes the
// publish reset work for everyone at once.
const KEY = `game-shop-${GAME_EPOCH}`;
export const GAME_SHOP_EVENT = 'game-shop-changed';
const parseGameShop = (raw: string | null): GameShopState | null => {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v.points !== 'number') return null;
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0;
    const sr = (v.sirat && typeof v.sirat === 'object') ? v.sirat : {};
    const sc = (v.scales && typeof v.scales === 'object') ? v.scales : {};
    const gr = (v.grave && typeof v.grave === 'object') ? v.grave : {};
    const ht = (v.heart && typeof v.heart === 'object') ? v.heart : {};
    const kn = (v.knowledge && typeof v.knowledge === 'object') ? v.knowledge : {};
    const qids = (x: unknown): number[] => Array.isArray(x)
      ? [...new Set(x.filter((n: unknown): n is number =>
        typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 10))]
      : [];
    const heartRun = (r: unknown): HeartRun => {
      const o = (r && typeof r === 'object') ? r as Record<string, unknown> : {};
      return { score: num(o.score), wave: Math.max(1, num(o.wave)),
        state: o.state === 'paused' || o.state === 'dead' || o.state === 'won' ? o.state : 'idle' };
    };
    const ids = (x: unknown, max: number): number[] => Array.isArray(x)
      ? [...new Set(x.filter((n: unknown): n is number =>
        typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max))]
      : [];
    const knowledgeRun = (r: unknown): KnowledgeRun => {
      const o = (r && typeof r === 'object') ? r as Record<string, unknown> : {};
      return {
        score: num(o.score), base: num(o.base), level: Math.max(1, num(o.level)),
        coins: ids(o.coins, 59), objects: ids(o.objects, 3),
        letters: Array.isArray(o.letters)
          ? o.letters.filter((l: unknown): l is KnowledgeLetter => {
              if (!l || typeof l !== 'object') return false;
              const o2 = l as Record<string, unknown>;
              return typeof o2.letter === 'string' && o2.letter.length > 0
                && typeof o2.x === 'number' && typeof o2.y === 'number';
            }).slice(0, 4).map(l => ({
              letter: l.letter, x: Math.floor(l.x), y: Math.floor(l.y),
              present: l.present !== false,
            }))
          : [],
        state: o.state === 'paused' || o.state === 'dead' || o.state === 'won' ? o.state : 'idle',
      };
    };
    const run = (r: unknown): ScalesRun => {
      const o = (r && typeof r === 'object') ? r as Record<string, unknown> : {};
      return { score: num(o.score), bad: Math.min(10, num(o.bad)),
        state: o.state === 'paused' || o.state === 'dead' || o.state === 'won' ? o.state : 'idle' };
    };
    return { points: Math.max(0, Math.floor(v.points)),
      earned: typeof v.earned === 'number' ? Math.max(0, Math.floor(v.earned)) : Math.max(0, Math.floor(v.points)),
      owned: Array.isArray(v.owned) ? v.owned.filter((id: string) => SHOP_ITEMS.some(i => i.id === id)) : [],
      country: typeof v.country === 'string' ? v.country : '',
      mode: v.mode === 'hard' ? 'hard' : 'easy',
      sirat: {
        best: num(sr.best), recordPoints: num(sr.recordPoints),
        bonus100: sr.bonus100 === true,
        runScore: num(sr.runScore),
        runState: sr.runState === 'paused' || sr.runState === 'dead' ? sr.runState : 'idle',
        video100Seen: sr.video100Seen === true,
      },
      scales: {
        best: num(sc.best), recordPoints: num(sc.recordPoints),
        bonus100: sc.bonus100 === true,
        video100Seen: sc.video100Seen === true,
        runEasy: run(sc.runEasy), runHard: run(sc.runHard),
      },
      grave: {
        best: num(gr.best), recordPoints: num(gr.recordPoints),
        bonus100: gr.bonus100 === true,
        video100Seen: gr.video100Seen === true,
        solved: qids(gr.solved),
        runQueue: qids(gr.runQueue),
        runIndex: Math.min(10, num(gr.runIndex)),
        runState: gr.runState === 'paused' || gr.runState === 'dead' || gr.runState === 'won'
          ? gr.runState : 'idle',
        deadReason: gr.deadReason === 'wrong' || gr.deadReason === 'time' ? gr.deadReason : '',
      },
      heart: {
        best: num(ht.best), recordPoints: num(ht.recordPoints),
        bonus100: ht.bonus100 === true,
        video100Seen: ht.video100Seen === true,
        runEasy: heartRun(ht.runEasy), runHard: heartRun(ht.runHard),
      },
      knowledge: {
        best: num(kn.best), recordPoints: num(kn.recordPoints),
        bonus100: kn.bonus100 === true,
        video100Seen: kn.video100Seen === true,
        runEasy: knowledgeRun(kn.runEasy), runHard: knowledgeRun(kn.runHard),
      } };
  } catch { return null; }
};
export const loadGameShop = (): GameShopState => {
  try {
    const current = parseGameShop(localStorage.getItem(KEY));
    if (current) return current;
    if (GAME_TEST_MODE) {
      const legacy = parseGameShop(localStorage.getItem('game-shop-v2'));
      if (legacy) return legacy;
    }
  } catch { /* ignore */ }
  return freshGameShop();
};
const saveGameShop = (s: GameShopState) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(GAME_SHOP_EVENT));
};
export const buyShopItem = (id: ShopItemId): boolean => {
  const s = loadGameShop();
  const item = SHOP_ITEMS.find(i => i.id === id);
  if (!item || s.owned.includes(id) || s.points < item.price) return false;
  saveGameShop({ ...s, points: s.points - item.price, owned: [...s.owned, id] });
  return true;
};
export const setRepresentedCountry = (country: string) => saveGameShop({ ...loadGameShop(), country });
export const setGameMode = (mode: GameMode) => saveGameShop({ ...loadGameShop(), mode });
export const addGamePoints = (n: number) => {
  const s = loadGameShop();
  saveGameShop({ ...s, points: Math.max(0, s.points + Math.floor(n)), earned: Math.max(0, s.earned + Math.floor(n)) });
};
export const useGameShop = (): GameShopState => {
  const [state, setState] = useState<GameShopState>(loadGameShop);
  useEffect(() => {
    const sync = () => setState(loadGameShop());
    window.addEventListener(GAME_SHOP_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(GAME_SHOP_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return state;
};
// Calendar styles are free for everyone even before claiming the free
// shop item; every other category needs its purchase.
export const stylesUnlocked = (s: GameShopState, c: ShopCategory) =>
  c === 'calendars' || s.owned.includes(`${c}-styles` as ShopItemId);
export const patternsUnlocked = (s: GameShopState, c: ShopCategory) =>
  s.owned.includes(`${c}-patterns` as ShopItemId);
// "All blue colours" / "all green colours" for the dhikr defaults:
// hue family checks, so any shade of that colour is allowed.
export const isBlue = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return b > 90 && b >= r + 25 && b >= g + 10;
};
export const isGreen = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return g > 70 && g >= r + 20 && g >= b + 10;
};
export const isBrown = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return r > g && g > b && r < 190;
};

// Sirat checkpoint reached: a checkpoint only pays the first time
// this player ever reaches it. 1 shop point + 1 records point per
// new checkpoint, plus a one-time +300 (both) at checkpoint 100.
export const recordSiratCheckpoint = (score: number): { gained: number; bonus: boolean } => {
  const s = loadGameShop();
  const sirat = { ...s.sirat, runScore: Math.max(s.sirat.runScore, Math.floor(score)) };
  let gained = 0;
  let bonus = false;
  if (score > sirat.best) {
    gained = Math.floor(score) - sirat.best;
    sirat.best = Math.floor(score);
    if (sirat.best >= 100 && !sirat.bonus100) {
      sirat.bonus100 = true;
      gained += 300;
      bonus = true;
    }
    sirat.recordPoints += gained;
  }
  saveGameShop({
    ...s,
    points: s.points + gained,
    earned: s.earned + gained,
    sirat,
  });
  return { gained, bonus };
};
export const setSiratRun = (runScore: number, runState: SiratRunState) => {
  const s = loadGameShop();
  saveGameShop({ ...s, sirat: { ...s.sirat, runScore: Math.max(0, Math.floor(runScore)), runState } });
};
export const markSiratVideo100Seen = () => {
  const s = loadGameShop();
  saveGameShop({ ...s, sirat: { ...s.sirat, video100Seen: true } });
};

// Scales checkpoint reached: pays only checkpoints never reached
// before in EITHER mode (shared best). Good items give +2, so the
// gain can be 2 at a time; +300 once for first reaching 100.
export const recordScalesCheckpoint = (score: number): { gained: number; bonus: boolean } => {
  const s = loadGameShop();
  const scales = { ...s.scales };
  let gained = 0;
  let bonus = false;
  if (score > scales.best) {
    gained = Math.floor(score) - scales.best;
    scales.best = Math.floor(score);
    if (scales.best >= 100 && !scales.bonus100) {
      scales.bonus100 = true;
      gained += 300;
      bonus = true;
    }
    scales.recordPoints += gained;
  }
  saveGameShop({ ...s, points: s.points + gained, earned: s.earned + gained, scales });
  return { gained, bonus };
};
export const setScalesRun = (mode: GameMode, score: number, bad: number, state: ScalesRunState) => {
  const s = loadGameShop();
  const run: ScalesRun = {
    score: Math.max(0, Math.floor(score)),
    bad: Math.min(10, Math.max(0, Math.floor(bad))),
    state,
  };
  saveGameShop({
    ...s,
    scales: mode === 'hard'
      ? { ...s.scales, runHard: run }
      : { ...s.scales, runEasy: run },
  });
};
export const markScalesVideo100Seen = () => {
  const s = loadGameShop();
  saveGameShop({ ...s, scales: { ...s.scales, video100Seen: true } });
};

// Grave question answered correctly: +10 checkpoints (shop +
// records) only if this question was never solved before, in either
// mode; +300 once when the 10th distinct question completes 100.
export const recordGraveCorrect = (questionId: number): { gained: number; bonus: boolean; score: number } => {
  const s = loadGameShop();
  const grave = { ...s.grave, solved: [...s.grave.solved] };
  let gained = 0;
  let bonus = false;
  if (!grave.solved.includes(questionId)) {
    grave.solved.push(questionId);
    gained = 10;
    if (grave.solved.length >= 10 && !grave.bonus100) {
      grave.bonus100 = true;
      gained += 300;
      bonus = true;
    }
    grave.recordPoints += gained;
  }
  const score = grave.solved.length * 10;
  grave.best = Math.max(grave.best, score);
  saveGameShop({ ...s, points: s.points + gained, earned: s.earned + gained, grave });
  return { gained, bonus, score };
};
export const setGraveRun = (
  runQueue: number[], runIndex: number, runState: GraveRunState,
  deadReason: GraveState['deadReason'] = '',
) => {
  const s = loadGameShop();
  saveGameShop({
    ...s,
    grave: {
      ...s.grave,
      runQueue: [...runQueue],
      runIndex: Math.max(0, Math.min(10, Math.floor(runIndex))),
      runState,
      deadReason,
    },
  });
};
export const markGraveVideo100Seen = () => {
  const s = loadGameShop();
  saveGameShop({ ...s, grave: { ...s.grave, video100Seen: true } });
};

// Heart checkpoint reached: pays only checkpoints never reached
// before in EITHER mode (shared best); +300 once for first
// reaching 100, then +1 per new checkpoint after that.
export const recordHeartCheckpoint = (score: number): { gained: number; bonus: boolean } => {
  const s = loadGameShop();
  const heart = { ...s.heart };
  let gained = 0;
  let bonus = false;
  if (score > heart.best) {
    gained = Math.floor(score) - heart.best;
    heart.best = Math.floor(score);
    if (heart.best >= 100 && !heart.bonus100) {
      heart.bonus100 = true;
      gained += 300;
      bonus = true;
    }
    heart.recordPoints += gained;
  }
  saveGameShop({ ...s, points: s.points + gained, earned: s.earned + gained, heart });
  return { gained, bonus };
};
export const setHeartRun = (mode: GameMode, score: number, wave: number, state: HeartRunState) => {
  const s = loadGameShop();
  const run: HeartRun = {
    score: Math.max(0, Math.floor(score)),
    wave: Math.max(1, Math.floor(wave)),
    state,
  };
  saveGameShop({
    ...s,
    heart: mode === 'hard'
      ? { ...s.heart, runHard: run }
      : { ...s.heart, runEasy: run },
  });
};
export const markHeartVideo100Seen = () => {
  const s = loadGameShop();
  saveGameShop({ ...s, heart: { ...s.heart, video100Seen: true } });
};

// Knowledge checkpoint reached: pays only checkpoints never reached
// before in EITHER mode (shared best); +300 once for first
// reaching 100, then +1 per new checkpoint after that.
export const recordKnowledgeCheckpoint = (score: number): { gained: number; bonus: boolean } => {
  const s = loadGameShop();
  const knowledge = { ...s.knowledge };
  let gained = 0;
  let bonus = false;
  if (score > knowledge.best) {
    gained = Math.floor(score) - knowledge.best;
    knowledge.best = Math.floor(score);
    if (knowledge.best >= 100 && !knowledge.bonus100) {
      knowledge.bonus100 = true;
      gained += 300;
      bonus = true;
    }
    knowledge.recordPoints += gained;
  }
  saveGameShop({ ...s, points: s.points + gained, earned: s.earned + gained, knowledge });
  return { gained, bonus };
};
export const setKnowledgeRun = (mode: GameMode, run: KnowledgeRun) => {
  const s = loadGameShop();
  const clean: KnowledgeRun = {
    score: Math.max(0, Math.floor(run.score)),
    base: Math.max(0, Math.floor(run.base)),
    level: Math.max(1, Math.floor(run.level)),
    coins: [...new Set(run.coins)],
    objects: [...new Set(run.objects)],
    letters: run.letters.slice(0, 4).map(l => ({ ...l })),
    state: run.state,
  };
  saveGameShop({
    ...s,
    knowledge: mode === 'hard'
      ? { ...s.knowledge, runHard: clean }
      : { ...s.knowledge, runEasy: clean },
  });
};
export const markKnowledgeVideo100Seen = () => {
  const s = loadGameShop();
  saveGameShop({ ...s, knowledge: { ...s.knowledge, video100Seen: true } });
};
