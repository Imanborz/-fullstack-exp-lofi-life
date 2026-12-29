import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine, RoomSoundContext } from '@/lib/ambientPlayer';
import { roomById } from '@/lib/rooms';
import { ALIVE_SOUND_FILE, AliveId, AliveState, AliveVolumes, aliveAllows, aliveIdForSound, isAliveSound, loadAlive, loadAliveVolumes, saveAlive, saveAliveVolumes } from '@/lib/alive';

// Calm-room defaults: ambient sound is a soft white-noise bed under the
// recitation, so sliders start low (15-35). Only storm rooms start higher.
export const DEFAULT_SOUND_VOLUMES: Record<string, number> = {
  rain: 35, thunder: 45, wind: 25, 'wind-rain': 35, fireplace: 35, birds: 45, crickets: 40,
  waves: 35, crowd: 25, ball: 25, train: 30, city: 25,
  pages: 25, kitchen: 25, forest: 30, pool: 30,
  cooking: 30, dishes: 25, match: 30, people: 45, mumbling: 50, traffic: 25,
  basketball: 30, tennis: 30, badminton: 30, lake: 30, cats: 50,
  'bus-cozy': 30, 'bus-noisy': 25, 'plane-cabin': 30, 'plane-flying': 25, 'plane-quiet': 30,
  'tram-cozy': 30, 'tram-full': 25, 'tram-silent': 30, 'train-empty': 30, 'train-cozy': 30,
  'boat-cozy': 30, 'boat-sailing': 30, 'boat-pirate': 30, 'boat-cruise': 30, 'car-driving': 30, 'car-redlight': 25, 'car-riding': 30,
};
// Thunderstorm/storm rooms are the one place harder noise is intended.
const STORM_SOUND_VOLUMES: Record<string, number> = {
  rain: 55, thunder: 50, wind: 45,
};
const isStormRoom = (roomId: string) => {
  const room = roomById(roomId);
  return !!room && (room.effects.includes('lightning') || room.sounds.includes('thunder'));
};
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
  const [masterVolume, setMasterVolumeState] = useState(() => loadVolume('masterVolume-v2', 75));
  const [isMasterMuted, setMasterMutedState] = useState(() => loadBool('isMasterMuted', false));
  const [roomVolumes, setRoomVolumes] = useState<RoomVolumes>(() => {
    const v = loadRoomVolumes();
    // One-time repair: mumbling/people/birds/crickets saved at old
    // inaudible defaults (<=30, incl. mumbling's old 0) reset to new
    // audible defaults; deliberate higher settings are kept.
    Object.values(v).forEach((room) => {
      ['mumbling', 'people', 'birds', 'crickets'].forEach((s) => {
        if (room[s] !== undefined && room[s] <= 30) delete room[s];
      });
    });
    return v;
  });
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
      out[s] = roomVolumes[roomId]?.[s] ?? (isStormRoom(roomId) ? STORM_SOUND_VOLUMES[s] : undefined) ?? DEFAULT_SOUND_VOLUMES[s] ?? 30;
    });
    return out;
  }, [roomVolumes]);

  // Apply a room's sounds under an Alive state. Every sound starts
  // immediately at its saved/default slider volume; Alive-bound sounds
  // (humans/birds/crickets, outside Transport) additionally need their
  // Alive box checked. Selected placeholder animals with a prepared
  // sound id (cats) play in any room at their Alive volume.
  const applyRoomSounds = useCallback((roomId: string, aliveState: AliveState, aliveVols: AliveVolumes = aliveVolumes) => {
    const room = roomById(roomId);
    if (!room) return;
    const vols = volumesFor(roomId);
    room.sounds.forEach((s) => {
      if (vols[s] > 0 && aliveAllows(aliveState, s, room.category)) {
        ambientEngine.start(s, vols[s] / 100, roomContext(roomId));
      } else ambientEngine.stop(s);
    });
    // Alive-only sounds not already in the room's sound list (cats is
    // in every room's list now, handled above; this covers future ones).
    (Object.entries(ALIVE_SOUND_FILE) as [AliveId, string][]).forEach(([id, soundId]) => {
      if (room.sounds.includes(soundId)) return;
      const v = Math.max(aliveVols[id] ?? 50, id === 'cats' ? 40 : 0);
      if (aliveState[id] && v > 0) ambientEngine.start(soundId, v / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    });
  }, [volumesFor, aliveVolumes]);

  const startRoomSounds = useCallback((roomId: string) => {
    currentRoomRef.current = roomId;
    // Clicking a room means "play its ambience": re-enable if a previous
    // session left ambient off, so sounds start immediately on entry.
    if (!enabled) setEnabledState(true);
    ambientEngine.setMaster(masterVolume / 100, isMasterMuted);
    applyRoomSounds(roomId, alive);
  }, [enabled, masterVolume, isMasterMuted, applyRoomSounds, alive]);

  const stopAllSounds = useCallback(() => ambientEngine.stopAll(), []);

  const setEnabled = useCallback((v: boolean) => {
    setEnabledState(v);
    if (!v) ambientEngine.stopAll();
  }, []);

  const setRoomSoundVolume = useCallback((roomId: string, soundId: string, volume: number) => {
    setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [soundId]: volume } }));
    // Dragging an Alive-bound slider up re-checks its Alive box (sync).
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
    const next = { ...alive, [id]: on };
    setAliveState(next);
    saveAlive(next);
    const roomId = currentRoomRef.current;
    if (on && !enabled) setEnabledState(true);
    if (roomId) applyRoomSounds(roomId, next);
    if (on && roomId) {
      // Checking Humans/Birds/Crickets: if this room's mapped slider
      // sits at 0, lift it to 30 so the bar shows and sound is heard.
      const room = roomById(roomId);
      const vols = volumesFor(roomId);
      (room?.sounds ?? []).forEach((s) => {
        if (aliveIdForSound(s) === id && !(vols[s] >= 40)) {
          setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [s]: 45 } }));
          ambientEngine.start(s, 0.45, roomContext(roomId));
        }
      });
    }
  }, [alive, enabled, applyRoomSounds, volumesFor]);

  const setAliveVolume = useCallback((id: AliveId, volume: number) => {
    const next = { ...aliveVolumes, [id]: volume };
    setAliveVolumesState(next);
    saveAliveVolumes(next);
    const roomId = currentRoomRef.current;
    const soundId = ALIVE_SOUND_FILE[id];
    if (roomId && soundId) {
      if (volume > 0 && !enabled) setEnabledState(true);
      if (alive[id] && volume > 0) ambientEngine.start(soundId, volume / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    }
  }, [alive, aliveVolumes, enabled]);

  const value = useMemo<SoundContextType>(() => ({
    enabled, setEnabled,
    masterVolume, setMasterVolume: setMasterVolumeState,
    isMasterMuted, setMasterMuted: setMasterMutedState,
    volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive, aliveVolumes, setAliveVolume,
  }), [enabled, setEnabled, masterVolume, isMasterMuted, volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive, aliveVolumes, setAliveVolume]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export const useSound = () => {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within a SoundProvider');
  return ctx;
};
