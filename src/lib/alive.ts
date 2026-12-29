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

// Iman correction (2026-12-29): alive sounds are hidden in this panel
// until turned on — everything starts OFF. (Key bumped to v2 so the old
// default-on choices don't carry over.)
export const DEFAULT_ALIVE: Record<AliveId, boolean> = Object.fromEntries(
  ALIVE_OPTIONS.map((id) => [id, false]),
) as Record<AliveId, boolean>;

export type AliveState = Record<AliveId, boolean>;

const KEY = 'alive-options-v2';
export const loadAlive = (): AliveState => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<AliveState>;
    return { ...DEFAULT_ALIVE, ...v };
  } catch { return { ...DEFAULT_ALIVE }; }
};
export const saveAlive = (state: AliveState) => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* noop */ }
};

/** Sounds that live only in the Alive panel (no mixer slider) outside
 *  Transport rooms. Humans = mumbling (per-room family variant) +
 *  people (chosen café/restaurant sound). */
export const ALIVE_SOUND_IDS = ['mumbling', 'people', 'birds', 'crickets'] as const;
export const isAliveSound = (soundId: string): boolean =>
  (ALIVE_SOUND_IDS as readonly string[]).includes(soundId);

/** Whether a room sound may be audible under the Alive choices.
 *  Transport rooms are exempt: their sliders/noise stay untouched and
 *  the Humans toggle never removes transport moving noise. */
export const aliveAllows = (alive: AliveState, soundId: string, category?: string): boolean => {
  if (category === 'transport') return true;
  if ((soundId === 'mumbling' || soundId === 'people') && !alive.humans) return false;
  if (soundId === 'birds' && !alive.birds) return false;
  if (soundId === 'crickets' && !alive.crickets) return false;
  return true;
};
