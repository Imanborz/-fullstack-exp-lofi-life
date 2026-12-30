// "Animals" options (Iman, 2026-12-29/30): spiderweb panel next to the
// volume options listing living things alphabetically. Every option has
// a real sound Iman auditioned and chose (2026-12-30); Humans/Birds/
// Crickets/Cats are bound to the existing room sounds, the rest play
// from their own alive-*.mp3 files in any room. Choices are GLOBAL:
// unchecking an animal in one room unchecks it in every room, and the
// choice is persisted across refresh. Sliding its volume to 0% does
// NOT uncheck it (Iman, 2026-12-30). Default ON: only Humans and Cats.
export const ALIVE_OPTIONS = [
  'bees', 'big-cat', 'birds', 'budgies', 'cats', 'chickens', 'cockatiels',
  'cows', 'crickets', 'crows', 'dogs', 'dolphins', 'fish', 'goats', 'hen',
  'horses', 'humans', 'hyenas', 'monkey', 'mosquitoes', 'owl', 'sheep',
  'snakes', 'toad', 'whales', 'wolves',
] as const;
export type AliveId = (typeof ALIVE_OPTIONS)[number];

export const ALIVE_LABELS: Record<AliveId, string> = {
  bees: 'Bees', 'big-cat': 'Big cat', birds: 'Birds', budgies: 'Budgies',
  cats: 'Cats', chickens: 'Chickens', cockatiels: 'Cockatiels', cows: 'Cows',
  crickets: 'Crickets', crows: 'Crows', dogs: 'Dogs', dolphins: 'Dolphins',
  fish: 'Fish', goats: 'Goats', hen: 'Hen', horses: 'Horses',
  humans: 'Humans', hyenas: 'Hyenas', monkey: 'Monkey',
  mosquitoes: 'Mosquitoes', owl: 'Owl', sheep: 'Sheep', snakes: 'Snakes',
  toad: 'Toad', whales: 'Whales', wolves: 'Wolves',
};

// Iman (2026-12-30): only Humans and Cats are on by default; every other
// animal is off until the visitor selects it. Key bumped to v4 so the
// old birds/crickets-on defaults do not carry over.
export const DEFAULT_ALIVE: Record<AliveId, boolean> = Object.fromEntries(
  ALIVE_OPTIONS.map((id) => [id, id === 'humans' || id === 'cats']),
) as Record<AliveId, boolean>;

export type AliveState = Record<AliveId, boolean>;

const KEY = 'alive-options-v4';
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

/** Sound id each Alive option plays as. Humans/Birds/Crickets/Cats are
 *  the existing room-mixer sounds; every other animal is its own sound
 *  id (same as the option id) handled by ambientPlayer filesFor(). */
export const ALIVE_SOUND_FILE: Record<AliveId, string> = Object.fromEntries(
  ALIVE_OPTIONS.map((id) => [id, id === 'humans' ? 'mumbling' : id]),
) as Record<AliveId, string>;

/** Room-mixer sound ids bound to an Alive option (slider sync/gating).
 *  Humans = mumbling (per-room family variant) + people (café sound). */
export const ALIVE_SOUND_IDS = [
  'mumbling', 'people',
  ...ALIVE_OPTIONS.filter((id) => id !== 'humans'),
] as const;
export const isAliveSound = (soundId: string): boolean =>
  (ALIVE_SOUND_IDS as readonly string[]).includes(soundId);

/** Which Alive option a sound belongs to (for slider sync). */
export const aliveIdForSound = (soundId: string): AliveId | null =>
  soundId === 'mumbling' || soundId === 'people' ? 'humans'
  : (ALIVE_OPTIONS as readonly string[]).includes(soundId) ? (soundId as AliveId)
  : null;

/** Whether a sound may be audible under the Alive choices. Transport
 *  moving-noise ids are not Alive sounds, so the Humans toggle never
 *  removes transport noise. */
export const aliveAllows = (alive: AliveState, soundId: string, category?: string): boolean => {
  void category;
  const id = aliveIdForSound(soundId);
  return id === null || alive[id];
};

/** Every option has a real implemented sound now — none is
 *  "(coming soon)" any more. */
export const IMPLEMENTED_ALIVE: ReadonlySet<AliveId> = new Set(ALIVE_OPTIONS);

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
