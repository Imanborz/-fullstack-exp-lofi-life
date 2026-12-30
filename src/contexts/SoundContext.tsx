import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine, RoomSoundContext } from '@/lib/ambientPlayer';
import { ROOMS, roomById } from '@/lib/rooms';
import { ALIVE_OPTIONS, ALIVE_SOUND_FILE, AliveId, AliveState, AliveVolumes, aliveAllows, aliveIdForSound, isAliveSound, loadAlive, loadAliveVolumes, saveAlive, saveAliveVolumes } from '@/lib/alive';

// Default mixer levels on every device: Qur'an recitation starts at
// 100% (see QuranAudioContext); every other slider — room ambience,
// Animals and master volume — starts at 50%. A level the visitor has
// deliberately changed is still saved and restored as chosen.
export const DEFAULT_SOUND_VOLUME = 50;
// Recording variant selection (soft vs heavy wind, match vs cafe crowd,
// per-room rain/page variants) is driven by the room itself.
const roomContext = (roomId: string): RoomSoundContext => {
  const room = roomById(roomId);
  return { roomId, category: room?.category, effects: room?.effects };
};

type RoomVolumes = Record<string, Record<string, number>>;

interface SoundContextType {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  masterVolume: number;
  setMasterVolume: (v: number) => void;
  isMasterMuted: boolean;
  setMasterMuted: (v: boolean) => void;
  volumesFor: (roomId: string) => Record<string, number>;
  setRoomSoundVolume: (roomId: string, soundId: string, volume: number) => void;
  startRoomSounds: (roomId: string) => void;
  stopAllSounds: () => void;
  alive: AliveState;
  setAlive: (id: AliveId, on: boolean) => void;
  aliveVolumes: AliveVolumes;
  setAliveVolume: (id: AliveId, volume: number) => void;
}

const SoundContext = createContext<SoundContextType | undefined>(undefined);

const load = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; }
  catch { return fallback; }
};
const loadBool = (key: string, fallback: boolean): boolean => {
  const v = load<unknown>(key, fallback);
  return typeof v === 'boolean' ? v : fallback;
};
const loadVolume = (key: string, fallback: number): number => {
  const v = load<unknown>(key, fallback);
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback;
};
const loadMasterVolume = (): number => {
  // The old 75% master default was written to storage automatically,
  // even when the visitor never touched the slider. Migrate that exact
  // old default to the new 50% once; any other saved level was chosen
  // deliberately and is kept. The flag lets 75% be chosen again later.
  try {
    if (!localStorage.getItem('masterVolume-default-50-v1')) {
      if (load<unknown>('masterVolume-v2', null) === 75) {
        localStorage.setItem('masterVolume-v2', JSON.stringify(DEFAULT_SOUND_VOLUME));
      }
      localStorage.setItem('masterVolume-default-50-v1', '1');
    }
  } catch { /* storage unavailable — fall through to the default */ }
  return loadVolume('masterVolume-v2', DEFAULT_SOUND_VOLUME);
};
// Old/corrupt saved volumes must never white-screen the app: keep only
// plain {roomId: {soundId: finiteNumber}} entries.
const loadRoomVolumes = (): RoomVolumes => {
  const raw = load<unknown>('room-sound-volumes-v2', {});
  const out: RoomVolumes = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [roomId, room] of Object.entries(raw as Record<string, unknown>)) {
    if (!room || typeof room !== 'object' || Array.isArray(room)) continue;
    const clean: Record<string, number> = {};
    for (const [soundId, v] of Object.entries(room as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) clean[soundId] = Math.min(100, Math.max(0, v));
    }
    out[roomId] = clean;
  }
  return out;
};

export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enabled, setEnabledState] = useState(() => loadBool('ambient-enabled', true));
  const [masterVolume, setMasterVolumeState] = useState(loadMasterVolume);
  const [isMasterMuted, setMasterMutedState] = useState(() => loadBool('isMasterMuted', false));
  // Saved per-room volumes load exactly as saved (a previous
  // "repair" deleted mumbling/people/birds/crickets <=30 on EVERY
  // load, so deliberate low volumes reset on refresh).
  const [roomVolumes, setRoomVolumes] = useState<RoomVolumes>(loadRoomVolumes);
  const [alive, setAliveState] = useState<AliveState>(loadAlive);
  const [aliveVolumes, setAliveVolumesState] = useState<AliveVolumes>(loadAliveVolumes);
  const currentRoomRef = React.useRef<string | null>(null);

  useEffect(() => { localStorage.setItem('ambient-enabled', JSON.stringify(enabled)); }, [enabled]);
  useEffect(() => { localStorage.setItem('masterVolume-v2', JSON.stringify(masterVolume)); }, [masterVolume]);
  useEffect(() => { localStorage.setItem('isMasterMuted', JSON.stringify(isMasterMuted)); }, [isMasterMuted]);
  useEffect(() => { localStorage.setItem('room-sound-volumes-v2', JSON.stringify(roomVolumes)); }, [roomVolumes]);
  useEffect(() => { ambientEngine.setMaster(masterVolume / 100, isMasterMuted); }, [masterVolume, isMasterMuted]);

  const volumesFor = useCallback((roomId: string) => {
    const room = roomById(roomId);
    const out: Record<string, number> = {};
    (room?.sounds ?? []).forEach((s) => {
      out[s] = roomVolumes[roomId]?.[s] ?? DEFAULT_SOUND_VOLUME;
    });
    return out;
  }, [roomVolumes]);

  // Apply a room's sounds under an Alive state. Every sound starts
  // immediately at its saved/default slider volume; Alive-bound sounds
  // (humans/birds/crickets, outside Transport) additionally need their
  // Alive box checked. Selected placeholder animals with a prepared
  // sound id (cats) play in any room at their Alive volume.
  const applyRoomSounds = useCallback((roomId: string, aliveState: AliveState, aliveVols: AliveVolumes = aliveVolumes, volsOverride?: Record<string, number>) => {
    const room = roomById(roomId);
    if (!room) return;
    const vols = volsOverride ?? volumesFor(roomId);
    room.sounds.forEach((s) => {
      if (vols[s] > 0 && aliveAllows(aliveState, s, room.category)) {
        ambientEngine.start(s, vols[s] / 100, roomContext(roomId));
      } else ambientEngine.stop(s);
    });
    // Alive-only sounds not already in the room's sound list (cats is
    // in every room's list now, handled above; this covers future ones).
    (Object.entries(ALIVE_SOUND_FILE) as [AliveId, string][]).forEach(([id, soundId]) => {
      // Humans is already covered by the room's mumbling/people slider;
      // every other selected animal plays in any room.
      if (id === 'humans' || room.sounds.includes(soundId)) return;
      const v = aliveVols[id] ?? DEFAULT_SOUND_VOLUME;
      if (aliveState[id] && v > 0) ambientEngine.start(soundId, v / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    });
  }, [volumesFor, aliveVolumes]);

  const startRoomSounds = useCallback((roomId: string) => {
    currentRoomRef.current = roomId;
    // A muted/off room stays muted across refresh, going back and
    // entering a different room, until the visitor turns it back on
    // (Iman, 2026-12-30) — entering a room never overrides the mute.
    ambientEngine.setMaster(masterVolume / 100, isMasterMuted);
    if (!enabled) { ambientEngine.stopAll(); return; }
    applyRoomSounds(roomId, alive);
  }, [enabled, masterVolume, isMasterMuted, applyRoomSounds, alive]);

  const stopAllSounds = useCallback(() => ambientEngine.stopAll(), []);

  const setEnabled = useCallback((v: boolean) => {
    setEnabledState(v);
    if (!v) ambientEngine.stopAll();
  }, []);

  // Ambience volume is CONNECTED to every individual slider (Iman,
  // 2026-12-30): dragging it slightly left/right moves every ambience
  // and animal volume by that same amount, live — a group drag, not
  // just a hidden gain stage. The delta applies to all rooms' sounds
  // (not only the room on screen, so the ambience position stays
  // consistent when entering another room) and to every Animals
  // volume, preserving the differences between sliders and clamping
  // each at 0-100. Qur'an recitation has its own slider and is not
  // dragged. Checked animals dragged to 0% stay checked (only the
  // Animals panel unchecks them), and unchecked animals are never
  // switched on by the group drag — their stored level just follows.
  const setMasterVolume = useCallback((v: number) => {
    const nextMaster = Math.min(100, Math.max(0, v));
    const delta = nextMaster - masterVolume;
    setMasterVolumeState(nextMaster);
    if (delta === 0) return;
    const clamp = (n: number) => Math.min(100, Math.max(0, n));
    const nextRoomVolumes: RoomVolumes = { ...roomVolumes };
    ROOMS.forEach((room) => {
      const prevRoom = roomVolumes[room.id] ?? {};
      const nextRoom: Record<string, number> = { ...prevRoom };
      room.sounds.forEach((s) => {
        nextRoom[s] = clamp((prevRoom[s] ?? DEFAULT_SOUND_VOLUME) + delta);
      });
      nextRoomVolumes[room.id] = nextRoom;
    });
    setRoomVolumes(nextRoomVolumes);
    const nextAliveVolumes: AliveVolumes = { ...aliveVolumes };
    ALIVE_OPTIONS.forEach((id) => {
      nextAliveVolumes[id] = clamp((aliveVolumes[id] ?? DEFAULT_SOUND_VOLUME) + delta);
    });
    setAliveVolumesState(nextAliveVolumes);
    saveAliveVolumes(nextAliveVolumes);
    // Live-update what is audible in the current room at the new
    // levels (start() on a playing channel only updates its volume).
    const roomId = currentRoomRef.current;
    if (roomId && enabled) {
      const room = roomById(roomId);
      const vols: Record<string, number> = {};
      (room?.sounds ?? []).forEach((s) => {
        vols[s] = nextRoomVolumes[roomId]?.[s] ?? DEFAULT_SOUND_VOLUME;
      });
      applyRoomSounds(roomId, alive, nextAliveVolumes, vols);
    }
  }, [masterVolume, roomVolumes, aliveVolumes, alive, enabled, applyRoomSounds]);

  const setRoomSoundVolume = useCallback((roomId: string, soundId: string, volume: number) => {
    setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [soundId]: volume } }));
    // Animal slider sync is global, but one-way (Iman, 2026-12-30):
    // dragging it up re-checks the animal's box everywhere, while
    // sliding to 0% only silences it — a checked animal stays checked
    // and keeps its slider in the list at 0% until unchecked by hand.
    const aliveId = aliveIdForSound(soundId);
    let aliveState = alive;
    if (aliveId && volume > 0 && !alive[aliveId]) {
      aliveState = { ...alive, [aliveId]: true };
      setAliveState(aliveState);
      saveAlive(aliveState);
    }
    if (enabled) {
      if (volume > 0 && aliveAllows(aliveState, soundId, roomById(roomId)?.category)) ambientEngine.start(soundId, volume / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    }
  }, [enabled, alive]);

  const setAlive = useCallback((id: AliveId, on: boolean) => {
    // Global choice: off here = off in every room, persisted.
    const next = { ...alive, [id]: on };
    setAliveState(next);
    saveAlive(next);
    const roomId = currentRoomRef.current;
    // Checking an animal never un-mutes a muted room.
    if (roomId && enabled) applyRoomSounds(roomId, next);
    else if (roomId && !on) ambientEngine.stop(ALIVE_SOUND_FILE[id]);
    if (on && roomId) {
      // Checking an animal: if its slider sits too low (e.g. muted to
      // 0 earlier), lift it to the 50% default so it is heard.
      const room = roomById(roomId);
      const vols = volumesFor(roomId);
      let liftedRoomSlider = false;
      (room?.sounds ?? []).forEach((s) => {
        if (aliveIdForSound(s) === id && !(vols[s] >= 40)) {
          liftedRoomSlider = true;
          setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [s]: DEFAULT_SOUND_VOLUME } }));
          if (enabled) ambientEngine.start(s, DEFAULT_SOUND_VOLUME / 100, roomContext(roomId));
        }
      });
      if (!liftedRoomSlider && !((aliveVolumes[id] ?? DEFAULT_SOUND_VOLUME) >= 40)) {
        const nextVols = { ...aliveVolumes, [id]: DEFAULT_SOUND_VOLUME };
        setAliveVolumesState(nextVols);
        saveAliveVolumes(nextVols);
        if (enabled) ambientEngine.start(ALIVE_SOUND_FILE[id], DEFAULT_SOUND_VOLUME / 100, roomContext(roomId));
      }
    }
  }, [alive, aliveVolumes, enabled, applyRoomSounds, volumesFor]);

  const setAliveVolume = useCallback((id: AliveId, volume: number) => {
    const next = { ...aliveVolumes, [id]: volume };
    setAliveVolumesState(next);
    saveAliveVolumes(next);
    // Same one-way global sync as the room sliders: above 0 checks the
    // animal everywhere, but 0% never unchecks it — a checked animal
    // stays in the sound-controls list at 0% (Iman, 2026-12-30).
    // Never un-mutes the room.
    if (volume > 0 && !alive[id]) {
      const nextAlive = { ...alive, [id]: true };
      setAliveState(nextAlive);
      saveAlive(nextAlive);
    }
    const roomId = currentRoomRef.current;
    const soundId = ALIVE_SOUND_FILE[id];
    if (roomId && soundId) {
      if (enabled && volume > 0) ambientEngine.start(soundId, volume / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    }
  }, [alive, aliveVolumes, enabled]);

  const value = useMemo<SoundContextType>(() => ({
    enabled, setEnabled,
    masterVolume, setMasterVolume,
    isMasterMuted, setMasterMuted: setMasterMutedState,
    volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive, aliveVolumes, setAliveVolume,
  }), [enabled, setEnabled, masterVolume, setMasterVolume, isMasterMuted, volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive, aliveVolumes, setAliveVolume]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export const useSound = () => {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within a SoundProvider');
  return ctx;
};
