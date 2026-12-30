// Ambient sound playback from real CC0 recordings in public/sounds
// (see public/sounds/CREDITS.md). No synthesized sounds: loops are
// pre-crossfaded MP3s, and page turns / thunder / ball kicks are real
// one-shot recordings triggered at random intervals.

import { perceptualGain } from './volumeCurve';

export const SOUND_LABELS: Record<string, string> = {
  rain: 'Rain', thunder: 'Thunder', wind: 'Wind', 'wind-rain': 'Wind & rain', fireplace: 'Fireplace',
  birds: 'Birds outside', crickets: 'Crickets', waves: 'Waves',
  crowd: 'Crowd murmur', ball: 'Ball sounds', train: 'Train',
  city: 'City murmur', pages: 'Page turns', kitchen: 'Kitchen sounds',
  forest: 'Forest', pool: 'Pool water',
  cooking: 'Cooking', dishes: 'Dishes', match: 'Match',
  people: 'People mumbling', mumbling: 'Family Voices', traffic: 'Traffic', cats: 'Cats',
  bees: 'Bees', 'big-cat': 'Big cat', budgies: 'Budgies', chickens: 'Chickens',
  cockatiels: 'Cockatiels', cows: 'Cows', crows: 'Crows', dogs: 'Dogs',
  dolphins: 'Dolphins', fish: 'Fish', goats: 'Goats', hen: 'Hen',
  horses: 'Horses', hyenas: 'Hyenas', monkey: 'Monkey',
  mosquitoes: 'Mosquitoes', owl: 'Owl', sheep: 'Sheep', snakes: 'Snakes',
  toad: 'Toad', whales: 'Whales', wolves: 'Wolves',
  basketball: 'Basketball game', tennis: 'Tennis match',
  badminton: 'Badminton hall', lake: 'Lake water',
  'american-football': 'American football', archery: 'Archery',
  bowling: 'Bowling', boxing: 'Boxing', chess: 'Chess pieces',
  cycling: 'Cycling', fishing: 'Fishing reel', golf: 'Golf hits',
  weights: 'Weights', 'ice-hockey': 'Ice hockey',
  skateboard: 'Skateboard', skiing: 'Skiing', surf: 'Surf waves',
  swimming: 'Swimming pool', 'table-tennis': 'Table tennis',
  volleyball: 'Volleyball',
  'bus-cozy': 'Cozy bus', 'bus-noisy': 'Noisy bus',
  'plane-cabin': 'Plane cabin', 'plane-flying': 'Flying plane', 'plane-quiet': 'Quiet plane',
  'tram-cozy': 'Cozy tram', 'tram-full': 'Full tram', 'tram-silent': 'Silent tram',
  'train-empty': 'Empty train', 'train-cozy': 'Cozy train',
  'boat-cozy': 'Cozy boat', 'boat-sailing': 'Sailing boat', 'boat-pirate': 'Pirate ship',
  'boat-cruise': 'Cruise lounge', 'car-driving': 'Driving car', 'car-redlight': 'Red Light', 'car-riding': 'Car Ride',
};

export interface RoomSoundContext {
  roomId: string;
  category?: string;
  effects?: string[];
}

// Per-sound trim on top of the perceptual slider curve. Recordings are
// loudness-normalized to about -23 LUFS, so trims stay close to 1; the
// curve + calm defaults keep them a soft background bed.
const SOUND_TRIM: Record<string, number> = {
  rain: 0.9, thunder: 0.9, wind: 0.8, 'wind-rain': 0.85, fireplace: 0.9, birds: 1.0,
  crickets: 0.8, waves: 0.9, crowd: 0.75, ball: 0.85, train: 0.8,
  city: 0.75, pages: 0.9, kitchen: 0.8, forest: 0.8, pool: 0.75,
  cooking: 0.8, dishes: 0.8, match: 0.75, people: 0.9, mumbling: 0.95, traffic: 0.7, cats: 1.0,
  basketball: 0.75, tennis: 0.75, badminton: 0.75, lake: 0.8,
  'american-football': 0.75, archery: 0.75, bowling: 0.75, boxing: 0.75,
  chess: 0.8, cycling: 0.8, fishing: 0.8, golf: 0.8, weights: 0.8,
  'ice-hockey': 0.75, skateboard: 0.75, skiing: 0.75, surf: 0.8,
  swimming: 0.75, 'table-tennis': 0.75, volleyball: 0.75,
  'bus-cozy': 0.75, 'bus-noisy': 0.7, 'plane-cabin': 0.75, 'plane-flying': 0.7,
  'plane-quiet': 0.75, 'tram-cozy': 0.75, 'tram-full': 0.7, 'tram-silent': 0.75,
  'train-empty': 0.75, 'train-cozy': 0.75,
  'boat-cozy': 0.75, 'boat-sailing': 0.75, 'boat-pirate': 0.75, 'boat-cruise': 0.75, 'car-driving': 0.75, 'car-redlight': 0.75, 'car-riding': 0.75,
};
const trimFor = (id: string) => SOUND_TRIM[id] ?? 0.8;

// Wind variants, auditioned and assigned by Iman (2026-12-28):
//  wind-pines  breeze through pines — forest/autumn/tree-window/balcony-nature
//  wind-cold   gentle breeze 1 — cold outside-looking rooms (snow/night)
//  wind-outside gentle breeze 2 — balcony/outside scenes, not inside rooms
//  wind-warm   gentle breeze 6 — warm-environment inside rooms, night
//  wind-trees  soft wind in trees — forest places
//  wind-rain-combo wind+heavy-rain — combo slot replacing separate rain
//  wind-leaves leaves rustling — outside among autumn/dry leaves
//  wind-heavy  earlier pick — beach/storm/desert exposed places
const HEAVY_WIND_ROOMS = new Set([
  'thunderstorm-room', 'beach-hut', 'surf', 'boat-deck', 'dubai-wind',
  'desert-camp', 'sahara-dunes', 'antarctica-aurora', 'iceland-northern-lights',
  'grand-canyon', 'sailing-boat', 'pirate-ship',
]);
// Heavy-rain rooms only: combo recording occupies the wind-rain slot
// instead of separate rain + wind sliders. Snowy rooms must NOT use it
// (Iman, 2026-12-28: rain sound while snowing outside is wrong) — they
// get the soft cold breeze + fireplace crackle instead. No room
// currently qualifies; keep the set for future heavy-rain rooms.
const WIND_RAIN_COMBO_ROOMS = new Set<string>([]);
const FOREST_WIND_ROOMS = new Set(['forest-cabin', 'treehouse', 'spring-garden-room']);
const OUTSIDE_WIND_ROOMS = new Set(['city-balcony', 'golf', 'tennis', 'archery-range', 'cycling']);
const LEAVES_WIND_ROOMS = new Set(['treehouse']);
// Rooms where a real match ambience fits the crowd slider.
const MATCH_CROWD_ROOMS = new Set(['soccer', 'american-football', 'basketball', 'volleyball', 'ice-hockey']);


// Family Voices variants (Iman picks, 2026-12-29), audited all 101 city
// images: food visible in 98, no food in 3 (dagestan, egypt, georgia —
// drinks only), fireplace/stove + food in 19.
//  mumbling-food   Hallway_2 (475650) — food, no furnace (79 rooms)
//  mumbling-nofood Hallway_1 (475647) — no food (3 rooms)
//  mumbling-dinner Dinner Atmo (325558) — furnace + food (19 rooms)
const MUMBLING_NOFOOD_ROOMS = new Set([
  'dagestan', 'egypt', 'georgia',
  // Non-city audit (2026-12-29): no food visible (drinks only / none)
  'bedroom', 'rainy-attic', 'thunderstorm-room', 'treehouse', 'library',
  'american-football', 'archery-range', 'badminton', 'basketball',
  'bowling-room', 'boxing-gym', 'chess-room', 'cycling', 'golf',
  'gym-weights-room', 'ice-hockey', 'martial-arts-dojo', 'skateboard-room',
  'soccer', 'surf', 'swimming-pool-room', 'table-tennis', 'tennis',
  'volleyball', 'airplane-hangar', 'car-garage', 'motorcycle-workshop',
  'antarctica-aurora', 'iceland-northern-lights',
  'driving-car', 'riding-car', 'noisy-train', 'empty-train', 'cozy-train',
  'cozy-bus', 'noisy-bus', 'cozy-tram', 'full-tram', 'silent-tram',
  'cozy-boat', 'sailing-boat', 'pirate-ship', 'cruise-lounge',
  'plane-cabin', 'flying-plane', 'quiet-plane',
]);
const MUMBLING_DINNER_ROOMS = new Set([
  'amsterdam', 'andorra-la-vella', 'belgrade', 'bern', 'bratislava',
  'dublin', 'kabul', 'ljubljana', 'london-rain', 'moscow-snow', 'oslo',
  'ottawa', 'paris', 'sarajevo', 'skopje', 'tallinn', 'thimphu',
  'ulaanbaatar', 'vilnius',
  // Non-city furnace/fireplace + food/drink (2026-12-29 audit)
  'living-room', 'snowy-cabin-window', 'winter-fireplace', 'ski-lodge',
  'forest-cabin', 'mountain-lodge', 'campfire-night',
]);

// Bird variants (Iman picks, 2026-12-29): the old 35s birds-1 loop cut
// abruptly, replaced by two long recordings audited per bird-mapped
// room (77 rooms):
//  birds-city   Dawn Chorus (512978) — city outside the window, no
//               forest (58 rooms: all bird-mapped Cities except below,
//               City Balcony, Prayer Corner rooftops, Makkah)
//  birds-forest Hallerbos forest (632745) — forest/nature/mountains
//               outside, no city (19 rooms listed here)
const BIRDS_FOREST_ROOMS = new Set([
  // Garden/trees outside, no city
  'foggy-morning-kitchen', 'kitchen', 'treehouse',
  // Lake/green/court surrounded by trees
  'fishing-dock-cabin', 'golf', 'tennis',
  // Sea deck, beach, desert, forest, mountains
  'boat-deck', 'beach-hut', 'desert-camp', 'forest-cabin', 'mountain-lodge',
  // Cities-category rooms whose view is nature, not a city:
  // Ingushetia green fields/towers, Egypt pyramids/Nile, Thimphu dzong/Himalaya
  'ingushetia', 'egypt', 'thimphu',
  // Worlds nature (Makkah is a city view -> birds-city)
  'antarctica-aurora', 'grand-canyon', 'iceland-northern-lights',
  'sahara-dunes', 'swiss-alps',
  // Non-city nature/mountain/sea views (2026-12-29 audit); all other
  // rooms (city window / indoor halls) use birds-city.
  'autumn-leaves-room', 'spring-garden-room', 'treehouse',
  'snowy-cabin-window', 'winter-fireplace', 'ramadan-nights',
  'archery-range', 'cycling', 'fishing-dock-cabin', 'golf',
  'martial-arts-dojo', 'ski-lodge', 'surf', 'volleyball',
  'airplane-hangar', 'boat-deck', 'train-cabin',
  'beach-hut', 'campfire-night', 'desert-camp', 'forest-cabin',
  'mountain-lodge', 'driving-car', 'riding-car', 'noisy-train',
  'empty-train', 'cozy-train', 'cozy-boat', 'sailing-boat',
  'pirate-ship', 'cruise-lounge',
]);

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
const pick = <T,>(options: T[], seed: string): T => options[hash(seed) % options.length];

interface SoundFile {
  file: string;
  kind: 'loop' | 'oneshot' | 'interval' | 'gated-loop';
  minGapMs?: number; maxGapMs?: number; firstGapMs?: [number, number];
  /** interval: exact repeat period / delay before the first play */
  intervalMs?: number; firstDelayMs?: number;
  /** interval: alternate recordings, rotated each play */
  altFiles?: string[];
  /** interval burst: play burstCount times burstGapMs apart, then
   *  pause burstPauseMs before the next burst */
  burstCount?: number; burstGapMs?: number; burstPauseMs?: number;
  /** gated-loop: play playMs, pause pauseMs, repeat */
  playMs?: number; pauseMs?: number;
}

/** Wind recording for a room, per Iman's audition verdicts above. */
const windFileFor = (ctx: RoomSoundContext): string => {
  const id = ctx.roomId;
  const fx = ctx.effects ?? [];
  if (WIND_RAIN_COMBO_ROOMS.has(id)) return 'wind-rain-combo';
  if (HEAVY_WIND_ROOMS.has(id)) return 'wind-heavy';
  if (LEAVES_WIND_ROOMS.has(id)) return 'wind-leaves';
  if (id === 'autumn-leaves-room') return 'wind-pines'; // trees outside the window
  if (FOREST_WIND_ROOMS.has(id)) return pick(['wind-pines', 'wind-trees'], `${id}:wind`);
  // Cold outside-looking rooms: snow, aurora, cold nights.
  if (fx.includes('snow') || fx.includes('aurora') || id.includes('night') && ctx.category === 'outside') return 'wind-cold';
  // Balcony / outside scenes (you are outside yourself), incl. windy city views.
  if (OUTSIDE_WIND_ROOMS.has(id) || ctx.category === 'outside' || ctx.category === 'worlds' || fx.includes('wind')) return 'wind-outside';
  // Warm-environment inside rooms (chilling, cities, indoor sports/mechanics).
  return 'wind-warm';
};

/** Which recording(s) a sound slider plays in a given room. Variants are
 *  chosen deterministically from the room id, so each room keeps its own
 *  rain/page/fireplace/city recording across visits. */
const filesFor = (id: string, ctx: RoomSoundContext): SoundFile[] => {
  const seed = `${ctx.roomId}:${id}`;
  switch (id) {
    // Iman auditioned all three rain recordings: 1 and 3 preferred.
    case 'rain': return [{ file: pick(['rain-1', 'rain-3', 'rain-1', 'rain-3', 'rain-2'], seed), kind: 'loop' }];
    case 'wind-rain': return [{ file: 'wind-rain-combo', kind: 'loop' }];
    case 'wind': return [{ file: windFileFor(ctx), kind: 'loop' }];
    case 'pages': return [{ file: pick(['pages-1', 'pages-2', 'pages-3'], seed), kind: 'oneshot', minGapMs: 10000, maxGapMs: 10000, firstGapMs: [3000, 9000] }];
    case 'thunder': return [
      { file: 'thunder-1', kind: 'oneshot', minGapMs: 15000, maxGapMs: 35000, firstGapMs: [4000, 12000] },
      { file: 'thunder-2', kind: 'oneshot', minGapMs: 15000, maxGapMs: 35000, firstGapMs: [4000, 12000] },
    ];
    case 'ball': return [
      { file: 'ball-kick', kind: 'oneshot', minGapMs: 4000, maxGapMs: 9000, firstGapMs: [1500, 5000] },
    ];
    case 'fireplace': return [{ file: pick(['fireplace-1', 'fireplace-2'], seed), kind: 'loop' }];
    case 'city': return [{ file: pick(['city-long-1', 'city-long-2'], seed), kind: 'loop' }];
    case 'crowd': return [{
      // Soccer crowd = Iman's Brazil pick; other match rooms keep the
      // match ambience; elsewhere cafe/restaurant mumbling variants.
      file: ctx.roomId === 'soccer' ? 'crowd-brazil'
        : MATCH_CROWD_ROOMS.has(ctx.roomId) ? 'crowd-match'
        : pick(['cafe-1', 'cafe-2', 'cafe-3'], seed),
      kind: 'loop',
    }];
    case 'people': return [{ file: pick(['cafe-1', 'cafe-2', 'cafe-3'], seed), kind: 'loop' }];
    case 'mumbling': return [{
      file: MUMBLING_DINNER_ROOMS.has(ctx.roomId) ? 'mumbling-dinner'
        : MUMBLING_NOFOOD_ROOMS.has(ctx.roomId) ? 'mumbling-nofood'
        : 'mumbling-food',
      kind: 'loop',
    }];
    case 'traffic': return [{ file: pick(['traffic-1', 'traffic-2'], seed), kind: 'loop' }];
    case 'cooking': return [{ file: 'cooking', kind: 'loop' }];
    case 'dishes': return [{ file: 'dishes', kind: 'loop' }];
    case 'match': return [{ file: 'match', kind: 'loop' }];
    case 'basketball': return [{ file: 'basketball', kind: 'loop' }];
    case 'tennis': return [{ file: 'tennis', kind: 'loop' }];
    case 'badminton': return [{ file: 'badminton', kind: 'loop' }];
    // Sport rooms (Iman's auditioned picks, 2026-12-30). Loop files
    // are crossfade-seamed (fade out/in at the seam, never ping-pong),
    // so they loop for hours with no audible cut. Basketball = picks
    // #1+#3 mixed, surf = picks #2+#3 mixed, on one slider each.
    case 'american-football': return [{ file: 'sport-american-football', kind: 'loop' }];
    case 'archery': return [{ file: 'sport-archery', kind: 'loop' }];
    case 'bowling': return [{ file: 'sport-bowling', kind: 'loop' }];
    case 'boxing': return [{ file: 'sport-boxing', kind: 'loop' }];
    case 'chess': return [{ file: 'sport-chess', kind: 'loop' }];
    // Cycling: plays once, then repeats every 2 minutes.
    case 'cycling': return [{ file: 'sport-cycling', kind: 'interval', firstDelayMs: 1000, intervalMs: 120000 }];
    // Fishing reel: plays once, then repeats every 4 minutes.
    case 'fishing': return [{ file: 'sport-fishing', kind: 'interval', firstDelayMs: 1000, intervalMs: 240000 }];
    // Golf hits: 1s hit clip, then 10s of nothing, repeat
    // (11s start-to-start; the clip itself is exactly 1s long).
    case 'golf': return [{ file: 'sport-golf', kind: 'interval', firstDelayMs: 1000, intervalMs: 11000 }];
    // Weights: plays once, then repeats every 4 minutes.
    case 'weights': return [{ file: 'sport-weights', kind: 'interval', firstDelayMs: 1000, intervalMs: 240000 }];
    case 'ice-hockey': return [{ file: 'sport-ice-hockey', kind: 'loop' }];
    case 'skateboard': return [{ file: 'sport-skateboard', kind: 'loop' }];
    case 'skiing': return [{ file: 'sport-skiing', kind: 'loop' }];
    case 'surf': return [{ file: 'sport-surf', kind: 'loop' }];
    case 'swimming': return [{ file: 'sport-swimming', kind: 'loop' }];
    case 'table-tennis': return [{ file: 'sport-table-tennis', kind: 'loop' }];
    case 'volleyball': return [{ file: 'sport-volleyball', kind: 'loop' }];
    case 'lake': return [{ file: 'lake-1', kind: 'loop' }];
    case 'birds': return [{
      file: BIRDS_FOREST_ROOMS.has(ctx.roomId) ? 'birds-forest' : 'birds-city',
      kind: 'loop',
    }];
    case 'waves': return [{ file: 'waves-1', kind: 'loop' }];
    case 'train': return [{ file: 'train-long', kind: 'loop' }];
    case 'bus-cozy': return [{ file: 'bus-cozy', kind: 'loop' }];
    case 'bus-noisy': return [{ file: 'bus-noisy', kind: 'loop' }];
    case 'plane-cabin': return [{ file: 'plane-cabin', kind: 'loop' }];
    case 'plane-flying': return [{ file: 'plane-flying', kind: 'loop' }];
    case 'plane-quiet': return [{ file: 'plane-quiet', kind: 'loop' }];
    case 'tram-cozy': return [{ file: 'tram-cozy', kind: 'loop' }];
    case 'tram-full': return [{ file: 'tram-full', kind: 'loop' }];
    case 'tram-silent': return [{ file: 'tram-silent', kind: 'loop' }];
    case 'train-empty': return [{ file: 'train-empty', kind: 'loop' }];
    case 'train-cozy': return [{ file: 'train-cozy', kind: 'loop' }];
    case 'boat-cozy': return [{ file: 'boat-cozy', kind: 'loop' }];
    case 'boat-sailing': return [{ file: 'boat-sailing', kind: 'loop' }];
    case 'boat-pirate': return [{ file: 'boat-pirate', kind: 'loop' }];
    case 'boat-cruise': return [{ file: 'boat-cruise', kind: 'loop' }];
    case 'car-driving': return [{ file: 'car-driving', kind: 'loop' }];
    case 'car-redlight': return [{ file: 'car-redlight', kind: 'loop' }];
    case 'car-riding': return [{ file: 'car-riding', kind: 'loop' }];
    case 'kitchen': return [{ file: 'cooking', kind: 'loop' }]; // legacy id
    case 'crickets': return [{ file: 'crickets-1', kind: 'loop' }];
    // Cats (Iman pick): purring loop + occasional single meow every
    // 45-120s. Both live on this channel, so the meow only plays while
    // Cats is selected with volume > 0 and follows the Cats slider.
    case 'cats': return [
      { file: 'cats', kind: 'loop' },
      { file: 'cat-meow', kind: 'oneshot', minGapMs: 45000, maxGapMs: 120000, firstGapMs: [45000, 120000] },
    ];
    case 'forest': return [{ file: 'forest-1', kind: 'loop' }];
    case 'pool': return [{ file: 'pool-long', kind: 'loop' }];
    // Animals (Iman's auditioned picks + interval rules, 2026-12-30).
    // Loop files are crossfade-seamed excerpts; interval clips are the
    // exact segments he specified. See public/sounds/CREDITS.md.
    case 'bees': return [{ file: 'alive-bees', kind: 'loop' }];
    case 'big-cat': return [{ file: 'alive-big-cat', kind: 'loop' }];
    case 'budgies': return [{ file: 'alive-budgies', kind: 'loop' }];
    case 'chickens': return [{ file: 'alive-chickens', kind: 'loop' }];
    // Cockatiels: #1 loops; #2 plays 3 times 20s apart, then a
    // 3-minute pause before the next burst.
    case 'cockatiels': return [
      { file: 'alive-cockatiels', kind: 'loop' },
      { file: 'alive-cockatiels-call', kind: 'interval', firstDelayMs: 20000, burstCount: 3, burstGapMs: 20000, burstPauseMs: 180000 },
    ];
    case 'cows': return [{ file: 'alive-cows', kind: 'loop' }];
    case 'crows': return [{ file: 'alive-crows', kind: 'loop' }];
    // Dogs: #2 inside rooms, #3 outside / on a balcony.
    case 'dogs': return [{
      file: ctx.category === 'outside' || ctx.category === 'worlds' || ctx.roomId.includes('balcony')
        ? 'alive-dogs-outside' : 'alive-dogs-inside',
      kind: 'loop',
    }];
    case 'dolphins': return [{ file: 'alive-dolphins', kind: 'loop' }];
    case 'fish': return [{ file: 'alive-fish', kind: 'loop' }];
    case 'goats': return [{ file: 'alive-goats', kind: 'loop' }];
    case 'hen': return [{ file: 'alive-hen', kind: 'loop' }];
    // Horses: first 2s of #2 loops (walking); every 5 minutes the
    // rest of #2 plays, alternating with the first 3s of #3.
    case 'horses': return [
      { file: 'alive-horses', kind: 'loop' },
      { file: 'alive-horses-call', altFiles: ['alive-horses-call-alt'], kind: 'interval', firstDelayMs: 300000, intervalMs: 300000 },
    ];
    case 'hyenas': return [{ file: 'alive-hyenas', kind: 'interval', firstDelayMs: 1000, intervalMs: 300000 }];
    // Monkey: loops, but takes a 30s break after every 10s.
    case 'monkey': return [{ file: 'alive-monkey', kind: 'gated-loop', playMs: 10000, pauseMs: 30000 }];
    case 'mosquitoes': return [{ file: 'alive-mosquitoes', kind: 'loop' }];
    case 'owl': return [{ file: 'alive-owl', kind: 'loop' }];
    // Sheep: first 10s loops; the next 5s plays every 5 minutes;
    // the rest of the recording is skipped.
    case 'sheep': return [
      { file: 'alive-sheep', kind: 'loop' },
      { file: 'alive-sheep-call', kind: 'interval', firstDelayMs: 300000, intervalMs: 300000 },
    ];
    case 'snakes': return [{ file: 'alive-snakes', kind: 'loop' }];
    // Toad: first 12s + the rest (from 14s) loops; seconds 12-14
    // play every 30 seconds on top.
    case 'toad': return [
      { file: 'alive-toad', kind: 'loop' },
      { file: 'alive-toad-call', kind: 'interval', firstDelayMs: 30000, intervalMs: 30000 },
    ];
    // Whales: first 5s, once every 4 minutes.
    case 'whales': return [{ file: 'alive-whales', kind: 'interval', firstDelayMs: 1000, intervalMs: 240000 }];
    case 'wolves': return [{ file: 'alive-wolves', kind: 'interval', firstDelayMs: 1000, intervalMs: 300000 }];
    default: return [];
  }
};

const FADE_MS = 1500;

interface Channel {
  key: string;
  volume01: number;
  fade: number; // 0..1 crossfade factor
  fadeTimer: number | null;
  loopAudio: HTMLAudioElement | null;
  /** All pending schedule timers (one-shots, intervals, gated loop) */
  timers: Set<number>;
  /** Per-spec rotation/burst counters, keyed by file */
  scheduleState: Map<string, { plays: number }>;
  oneShotAudios: Set<HTMLAudioElement>;
  stopping: boolean;
}

class AmbientPlayer {
  private channels = new Map<string, Channel>();
  private gestureRetryArmed = false;

  /** Browsers block audio.play() outside a user gesture (room entry via
   *  a React effect after navigation can lose the click's activation,
   *  which is why sounds only started after dragging a slider — the
   *  drag retried play() inside a gesture). If a play() is rejected,
   *  retry every paused channel on the next pointer/key gesture. */
  private armGestureRetry() {
    if (this.gestureRetryArmed || typeof window === 'undefined') return;
    this.gestureRetryArmed = true;
    const retry = () => {
      this.gestureRetryArmed = false;
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
      this.channels.forEach((ch) => {
        if (!ch.stopping && ch.loopAudio?.paused) {
          void ch.loopAudio.play().catch(() => this.armGestureRetry());
        }
      });
    };
    window.addEventListener('pointerdown', retry);
    window.addEventListener('keydown', retry);
  }

  private tryPlay(audio: HTMLAudioElement) {
    void audio.play().catch(() => this.armGestureRetry());
  }

  private effectiveVolume(ch: Channel): number {
    const id = ch.key.split(':')[0];
    // No master gain stage: the "Ambience volume" slider is only a
    // connected handle that drags every individual slider with it
    // (Iman, 2026-12-30). Its position must never silence a sound
    // whose own slider is above 0% — e.g. ambience at 0% with Rain
    // raised separately to 20% still plays rain. Only the brown
    // Ambient Sounds on/off switch silences ambience (SoundContext
    // stops every channel when it is off).
    return Math.min(1, perceptualGain(ch.volume01) * trimFor(id) * ch.fade);
  }

  private applyVolume(ch: Channel) {
    const v = this.effectiveVolume(ch);
    if (ch.loopAudio) ch.loopAudio.volume = v;
    ch.oneShotAudios.forEach((a) => { a.volume = v; });
  }

  isPlaying(id: string) { return [...this.channels.keys()].some((k) => k.startsWith(`${id}:`)); }

  private fadeTo(ch: Channel, target: number, onDone?: () => void) {
    if (ch.fadeTimer) window.clearInterval(ch.fadeTimer);
    const start = ch.fade;
    const startTime = performance.now();
    ch.fadeTimer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - startTime) / FADE_MS);
      ch.fade = start + (target - start) * t;
      this.applyVolume(ch);
      if (t >= 1) {
        if (ch.fadeTimer) window.clearInterval(ch.fadeTimer);
        ch.fadeTimer = null;
        onDone?.();
      }
    }, 50);
  }

  start(id: string, volume01: number, ctx: RoomSoundContext) {
    const files = filesFor(id, ctx);
    if (files.length === 0) return;
    const key = `${id}:${ctx.roomId}:${files.map((f) => f.file).join('+')}`;
    const existing = this.channels.get(key);
    if (existing) {
      existing.volume01 = volume01;
      if (existing.stopping) {
        // Revive a channel that was fading out (slider back up / re-enter).
        existing.stopping = false;
        if (existing.loopAudio?.paused) this.tryPlay(existing.loopAudio);
        this.fadeTo(existing, 1);
        // Reschedule one-shots/intervals/gated loop too (stopChannel
        // cleared their timers); channels like cats/cockatiels have
        // both a loop and scheduled clips.
        if (existing.timers.size === 0) this.startSchedules(existing, files);
      } else {
        // A gated loop (monkey) pauses itself on purpose during its
        // break; a volume/apply call must not restart it early.
        const gatedBreak = files.some((f) => f.kind === 'gated-loop') && existing.timers.size > 0;
        if (!gatedBreak && existing.loopAudio?.paused) this.tryPlay(existing.loopAudio);
        this.applyVolume(existing);
      }
      return;
    }
    // Same slider in a different room/variant: fade the old one out.
    [...this.channels.values()]
      .filter((ch) => ch.key.startsWith(`${id}:`) && ch.key !== key)
      .forEach((ch) => this.stopChannel(ch));

    const ch: Channel = {
      key, volume01, fade: 0, fadeTimer: null,
      loopAudio: null, timers: new Set(), scheduleState: new Map(),
      oneShotAudios: new Set(), stopping: false,
    };
    this.channels.set(key, ch);

    const loop = files.find((f) => f.kind === 'loop' || f.kind === 'gated-loop');
    if (loop) {
      const audio = new Audio(`/sounds/${loop.file}.mp3`);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      ch.loopAudio = audio;
      this.tryPlay(audio);
      // Also retry once the file can play, in case the first attempt
      // raced loading/activation.
      audio.addEventListener('canplay', () => { if (!ch.stopping && audio.paused) this.tryPlay(audio); }, { once: true });
    }
    this.startSchedules(ch, files);
    this.fadeTo(ch, 1);
  }

  private later(ch: Channel, ms: number, fn: () => void) {
    const timer = window.setTimeout(() => {
      ch.timers.delete(timer);
      if (!ch.stopping) fn();
    }, ms);
    ch.timers.add(timer);
  }

  private playClip(ch: Channel, file: string) {
    const audio = new Audio(`/sounds/${file}.mp3`);
    audio.preload = 'auto';
    audio.volume = this.effectiveVolume(ch);
    ch.oneShotAudios.add(audio);
    audio.onended = () => ch.oneShotAudios.delete(audio);
    void audio.play().catch(() => { /* ignore */ });
  }

  /** Start every scheduled part of a channel: random one-shots (pages,
   *  thunder, cat meow), exact-interval clips (wolves/hyenas/whales
   *  every few minutes, sheep/horse/toad/cockatiel calls), and the
   *  gated loop (monkey: 10s on, 30s break). */
  private startSchedules(ch: Channel, files: SoundFile[]) {
    if (files.some((f) => f.kind === 'oneshot')) this.scheduleOneShots(ch, files, true);
    files.filter((f) => f.kind === 'interval').forEach((spec) => {
      ch.scheduleState.set(spec.file, { plays: 0 });
      this.scheduleInterval(ch, spec, spec.firstDelayMs ?? spec.intervalMs ?? 60000);
    });
    const gated = files.find((f) => f.kind === 'gated-loop');
    if (gated && ch.loopAudio) {
      const cycle = () => {
        if (ch.loopAudio?.paused) this.tryPlay(ch.loopAudio);
        this.later(ch, gated.playMs ?? 10000, () => {
          ch.loopAudio?.pause();
          this.later(ch, gated.pauseMs ?? 30000, cycle);
        });
      };
      // The loop is already playing from start(); first break comes
      // after playMs.
      this.later(ch, gated.playMs ?? 10000, () => {
        ch.loopAudio?.pause();
        this.later(ch, gated.pauseMs ?? 30000, cycle);
      });
    }
  }

  private scheduleInterval(ch: Channel, spec: SoundFile, delayMs: number) {
    this.later(ch, delayMs, () => {
      const state = ch.scheduleState.get(spec.file) ?? { plays: 0 };
      const variants = [spec.file, ...(spec.altFiles ?? [])];
      this.playClip(ch, variants[state.plays % variants.length]);
      state.plays += 1;
      ch.scheduleState.set(spec.file, state);
      let next: number;
      if (spec.burstCount) {
        // e.g. cockatiels: 3 plays 20s apart, then a 3-minute pause.
        next = state.plays % spec.burstCount === 0
          ? (spec.burstPauseMs ?? 180000)
          : (spec.burstGapMs ?? 20000);
      } else {
        next = spec.intervalMs ?? 60000;
      }
      this.scheduleInterval(ch, spec, next);
    });
  }

  private scheduleOneShots(ch: Channel, files: SoundFile[], first: boolean) {
    const oneShots = files.filter((f) => f.kind === 'oneshot');
    if (oneShots.length === 0) return;
    const spec = oneShots[Math.floor(Math.random() * oneShots.length)];
    const [min, max] = first && spec.firstGapMs ? spec.firstGapMs : [spec.minGapMs ?? 10000, spec.maxGapMs ?? 20000];
    this.later(ch, min + Math.random() * (max - min), () => {
      this.playClip(ch, spec.file);
      this.scheduleOneShots(ch, files, false);
    });
  }

  setVolume(id: string, volume01: number, ctx: RoomSoundContext) {
    this.start(id, volume01, ctx);
  }

  private stopChannel(ch: Channel) {
    if (ch.stopping) return;
    ch.stopping = true;
    ch.timers.forEach((t) => window.clearTimeout(t));
    ch.timers.clear();
    this.fadeTo(ch, 0, () => {
      ch.loopAudio?.pause();
      ch.oneShotAudios.forEach((a) => a.pause());
      if (this.channels.get(ch.key) === ch) this.channels.delete(ch.key);
    });
  }

  stop(id: string) {
    [...this.channels.values()]
      .filter((ch) => ch.key.startsWith(`${id}:`))
      .forEach((ch) => this.stopChannel(ch));
  }

  stopAll() { [...this.channels.values()].forEach((ch) => this.stopChannel(ch)); }
}

export const ambientEngine = new AmbientPlayer();
