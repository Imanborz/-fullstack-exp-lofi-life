import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine, RoomSoundContext } from '@/lib/ambientPlayer';
import { roomById } from '@/lib/rooms';
import { ALIVE_SOUND_FILE, AliveId, AliveState, AliveVolumes, aliveAllows, aliveIdForSound, isAliveSound, loadAlive, loadAliveVolumes, saveAlive, saveAliveVolumes } from '@/lib/alive';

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
      const v = aliveVols[id] ?? DEFAULT_SOUND_VOLUME;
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
      // sits too low, lift it to the 50% default so it is heard.
      const room = roomById(roomId);
      const vols = volumesFor(roomId);
      (room?.sounds ?? []).forEach((s) => {
        if (aliveIdForSound(s) === id && !(vols[s] >= 40)) {
          setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [s]: DEFAULT_SOUND_VOLUME } }));
          ambientEngine.start(s, DEFAULT_SOUND_VOLUME / 100, roomContext(roomId));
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
