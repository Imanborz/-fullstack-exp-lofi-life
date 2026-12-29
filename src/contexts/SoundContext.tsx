import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine, RoomSoundContext } from '@/lib/ambientPlayer';
import { roomById } from '@/lib/rooms';
import { AliveId, AliveState, aliveAllows, isAliveSound, loadAlive, saveAlive } from '@/lib/alive';

// Calm-room defaults: ambient sound is a soft white-noise bed under the
// recitation, so sliders start low (15-35). Only storm rooms start higher.
export const DEFAULT_SOUND_VOLUMES: Record<string, number> = {
  rain: 35, thunder: 45, wind: 25, 'wind-rain': 35, fireplace: 35, birds: 20, crickets: 20,
  waves: 35, crowd: 25, ball: 25, train: 30, city: 25,
  pages: 25, kitchen: 25, forest: 30, pool: 30,
  cooking: 30, dishes: 25, match: 30, people: 25, mumbling: 0, traffic: 25,
  basketball: 30, tennis: 30, badminton: 30, lake: 30,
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
}

const SoundContext = createContext<SoundContextType | undefined>(undefined);

const load = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; }
  catch { return fallback; }
};

export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enabled, setEnabledState] = useState(() => load('ambient-enabled', true));
  const [masterVolume, setMasterVolumeState] = useState(() => load('masterVolume-v2', 75));
  const [isMasterMuted, setMasterMutedState] = useState(() => load('isMasterMuted', false));
  const [roomVolumes, setRoomVolumes] = useState<RoomVolumes>(() => load('room-sound-volumes-v2', {}));
  const [alive, setAliveState] = useState<AliveState>(loadAlive);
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

  // Apply a room's sounds under an Alive state. Alive sounds (outside
  // Transport) have no slider: checking the box turns the room's mapped
  // sound on at its saved volume, or 30 if none/0 (mumbling's old
  // default); unchecking stops it. Other sounds use their slider volume.
  const applyRoomSounds = useCallback((roomId: string, aliveState: AliveState) => {
    const room = roomById(roomId);
    if (!room) return;
    const vols = volumesFor(roomId);
    room.sounds.forEach((s) => {
      const aliveBound = isAliveSound(s) && room.category !== 'transport';
      if (aliveBound) {
        if (aliveAllows(aliveState, s, room.category)) {
          ambientEngine.start(s, (vols[s] > 0 ? vols[s] : 30) / 100, roomContext(roomId));
        } else ambientEngine.stop(s);
      } else if (vols[s] > 0) ambientEngine.start(s, vols[s] / 100, roomContext(roomId));
      else ambientEngine.stop(s);
    });
  }, [volumesFor]);

  const startRoomSounds = useCallback((roomId: string) => {
    currentRoomRef.current = roomId;
    if (!enabled) return;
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
    if (enabled) {
      if (volume > 0 && aliveAllows(alive, soundId, roomById(roomId)?.category)) ambientEngine.start(soundId, volume / 100, roomContext(roomId));
      else ambientEngine.stop(soundId);
    }
  }, [enabled, alive]);

  const setAlive = useCallback((id: AliveId, on: boolean) => {
    setAliveState((prev) => {
      const next = { ...prev, [id]: on };
      saveAlive(next);
      // Re-apply to the current room immediately: checking Humans /
      // Birds / Crickets starts that room's mapped sound (only where
      // the room has it); unchecking stops it.
      const roomId = currentRoomRef.current;
      if (enabled && roomId) applyRoomSounds(roomId, next);
      return next;
    });
  }, [enabled, applyRoomSounds]);

  const value = useMemo<SoundContextType>(() => ({
    enabled, setEnabled,
    masterVolume, setMasterVolume: setMasterVolumeState,
    isMasterMuted, setMasterMuted: setMasterMutedState,
    volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive,
  }), [enabled, setEnabled, masterVolume, isMasterMuted, volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds, alive, setAlive]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export const useSound = () => {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within a SoundProvider');
  return ctx;
};
