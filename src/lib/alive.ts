// "Alive" options (Iman, 2026-12-29): spiderweb panel next to the
// volume options listing living things alphabetically. Humans / Birds /
// Crickets are bound to existing sounds (mumbling+people, birds,
// crickets); the rest are placeholders for future animal sounds —
// toggling saves the choice, no sound yet. Global, persisted.
export const ALIVE_OPTIONS = [
  'bees', 'big-cat', 'birds', 'cats', 'chickens', 'cockatiels', 'cows',
  'crickets', 'crows', 'dogs', 'dolphins', 'fish', 'goats', 'hen',
  'horses', 'humans', 'mosquitoes', 'owl', 'parrots', 'sheep',
  'snakes', 'whales', 'wolves',
] as const;
export type AliveId = (typeof ALIVE_OPTIONS)[number];

export const ALIVE_LABELS: Record<AliveId, string> = {
  bees: 'Bees', 'big-cat': 'Big cat', birds: 'Birds', cats: 'Cats',
  chickens: 'Chickens', cockatiels: 'Cockatiels', cows: 'Cows',
  crickets: 'Crickets', crows: 'Crows', dogs: 'Dogs', dolphins: 'Dolphins',
  fish: 'Fish', goats: 'Goats', hen: 'Hen', horses: 'Horses',
  humans: 'Humans', mosquitoes: 'Mosquitoes', owl: 'Owl', parrots: 'Parrots',
  sheep: 'Sheep', snakes: 'Snakes',
  whales: 'Whales', wolves: 'Wolves',
};

// Iman correction (2026-12-29): humans/birds/crickets are back in the
// ambience mixer and audible immediately on room entry, so they default
// ON; placeholder animals default OFF until selected. (Key bumped to v3.)
export const DEFAULT_ALIVE: Record<AliveId, boolean> = Object.fromEntries(
  ALIVE_OPTIONS.map((id) => [id, id === 'humans' || id === 'birds' || id === 'crickets']),
) as Record<AliveId, boolean>;

export type AliveState = Record<AliveId, boolean>;

const KEY = 'alive-options-v3';
export const loadAlive = (): AliveState => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...DEFAULT_ALIVE };
    const out = { ...DEFAULT_ALIVE };
    for (const id of ALIVE_OPTIONS) if (typeof v[id] === 'boolean') out[id] = v[id];
    return out;
  } catch { return { ...DEFAULT_ALIVE }; }
};
export const saveAlive = (state: AliveState) => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* noop */ }
};

/** Sounds bound to Alive options. They ALSO have normal mixer sliders
 *  (Iman: humans back as before); the Alive checkbox and slider sync.
 *  Humans = mumbling (per-room family variant) + people (café sound). */
export const ALIVE_SOUND_IDS = ['mumbling', 'people', 'birds', 'crickets', 'cats'] as const;
export const isAliveSound = (soundId: string): boolean =>
  (ALIVE_SOUND_IDS as readonly string[]).includes(soundId);

/** Whether a room sound may be audible under the Alive choices.
 *  Transport rooms are exempt: their sliders/noise stay untouched and
 *  the Humans toggle never removes transport moving noise. */
export const aliveAllows = (alive: AliveState, soundId: string, category?: string): boolean => {
  // Alive sounds are gated in EVERY category (incl. Transport);
  // transport moving-noise ids are not Alive sounds, so they are
  // never removed by these toggles.
  void category;
  if ((soundId === 'mumbling' || soundId === 'people') && !alive.humans) return false;
  if (soundId === 'birds' && !alive.birds) return false;
  if (soundId === 'crickets' && !alive.crickets) return false;
  if (soundId === 'cats' && !alive.cats) return false;
  return true;
};

/** Which Alive option a room sound belongs to (for slider sync). */
export const aliveIdForSound = (soundId: string): AliveId | null =>
  soundId === 'mumbling' || soundId === 'people' ? 'humans'
  : soundId === 'birds' ? 'birds'
  : soundId === 'crickets' ? 'crickets'
  : soundId === 'cats' ? 'cats'
  : null;

/** Placeholder animals with a prepared sound id (file added separately).
 *  Selecting the option shows its volume bar in the mixer; playback
 *  starts once public/sounds/<id>.mp3 exists. */
export const ALIVE_SOUND_FILE: Partial<Record<AliveId, string>> = { cats: 'cats' };

/** Options with a real implemented sound — never label these
 *  "(coming soon)"; only placeholder animals without sound get that. */
export const IMPLEMENTED_ALIVE: ReadonlySet<AliveId> = new Set([
  'humans', 'birds', 'crickets', 'cats',
]);

const VOL_KEY = 'alive-volumes-v1';
export type AliveVolumes = Partial<Record<AliveId, number>>;
export const loadAliveVolumes = (): AliveVolumes => {
  try {
    const v = JSON.parse(localStorage.getItem(VOL_KEY) || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: AliveVolumes = {};
    for (const id of ALIVE_OPTIONS) {
      const n = v[id];
      if (typeof n === 'number' && Number.isFinite(n)) out[id] = Math.min(100, Math.max(0, n));
    }
    return out;
  } catch { return {}; }
};
export const saveAliveVolumes = (v: AliveVolumes) => {
  try { localStorage.setItem(VOL_KEY, JSON.stringify(v)); } catch { /* noop */ }
};
