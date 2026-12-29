// "Alive" options (Iman, 2026-12-29): spiderweb panel next to the
// volume options listing living things alphabetically. Humans / Birds /
// Crickets are bound to existing sounds (mumbling+people, birds,
// crickets); the rest are placeholders for future animal sounds —
// toggling saves the choice, no sound yet. Global, persisted.
export const ALIVE_OPTIONS = [
  'bees', 'big-cat', 'birds', 'cats', 'chickens', 'cockatiels', 'cows',
  'crickets', 'crows', 'dogs', 'dolphins', 'fish', 'goats', 'hen',
  'horses', 'humans', 'mosquitoes', 'owl', 'parrots', 'sheep',
  'small-humans', 'snakes', 'whales', 'wolves',
] as const;
export type AliveId = (typeof ALIVE_OPTIONS)[number];

export const ALIVE_LABELS: Record<AliveId, string> = {
  bees: 'Bees', 'big-cat': 'Big cat', birds: 'Birds', cats: 'Cats',
  chickens: 'Chickens', cockatiels: 'Cockatiels', cows: 'Cows',
  crickets: 'Crickets', crows: 'Crows', dogs: 'Dogs', dolphins: 'Dolphins',
  fish: 'Fish', goats: 'Goats', hen: 'Hen', horses: 'Horses',
  humans: 'Humans', mosquitoes: 'Mosquitoes', owl: 'Owl', parrots: 'Parrots',
  sheep: 'Sheep', 'small-humans': 'Small humans', snakes: 'Snakes',
  whales: 'Whales', wolves: 'Wolves',
};

// Bound options start ON so current sound behaviour is unchanged;
// placeholders start off until their sounds exist.
export const DEFAULT_ALIVE: Record<AliveId, boolean> = Object.fromEntries(
  ALIVE_OPTIONS.map((id) => [id, id === 'humans' || id === 'birds' || id === 'crickets']),
) as Record<AliveId, boolean>;

export type AliveState = Record<AliveId, boolean>;

const KEY = 'alive-options-v1';
export const loadAlive = (): AliveState => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<AliveState>;
    return { ...DEFAULT_ALIVE, ...v };
  } catch { return { ...DEFAULT_ALIVE }; }
};
export const saveAlive = (state: AliveState) => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* noop */ }
};

/** Whether a room sound may be audible under the Alive choices.
 *  Humans binds mumbling + people only — transport moving noise
 *  (bus/tram/train/car/plane/boat) is never removed by it. */
export const aliveAllows = (alive: AliveState, soundId: string): boolean => {
  if ((soundId === 'mumbling' || soundId === 'people') && !alive.humans) return false;
  if (soundId === 'birds' && !alive.birds) return false;
  if (soundId === 'crickets' && !alive.crickets) return false;
  return true;
};
