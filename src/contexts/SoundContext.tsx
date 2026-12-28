import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine } from '@/lib/ambientAudio';
import { roomById } from '@/lib/rooms';

// Calm-room defaults: ambient sound is a soft white-noise bed under the
// recitation, so sliders start low (15-35). Only storm rooms start higher.
export const DEFAULT_SOUND_VOLUMES: Record<string, number> = {
  rain: 35, thunder: 45, wind: 25, fireplace: 35, birds: 20, crickets: 20,
  waves: 35, crowd: 25, ball: 25, train: 30, city: 25, hum: 15,
  flicker: 20, pages: 25, kitchen: 25, forest: 30, pool: 30,
};
// Thunderstorm/storm rooms are the one place harder noise is intended.
const STORM_SOUND_VOLUMES: Record<string, number> = {
  rain: 55, thunder: 50, wind: 45, flicker: 30,
};
const isStormRoom = (roomId: string) => {
  const room = roomById(roomId);
  return !!room && (room.effects.includes('lightning') || room.sounds.includes('thunder'));
};
// Synthesis intensity: calm 0.25, sports/mechanics 0.45, storm 1.
const roomIntensity = (roomId: string): number => {
  const room = roomById(roomId);
  if (!room) return 0.25;
  if (isStormRoom(roomId)) return 1;
  return room.category === 'sports' || room.category === 'mechanics' ? 0.45 : 0.25;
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

  const startRoomSounds = useCallback((roomId: string) => {
    if (!enabled) return;
    const room = roomById(roomId);
    if (!room) return;
    ambientEngine.setMaster(masterVolume / 100, isMasterMuted);
    const vols = volumesFor(roomId);
    room.sounds.forEach((s) => {
      if (vols[s] > 0) ambientEngine.start(s, vols[s] / 100, roomIntensity(roomId));
      else ambientEngine.stop(s);
    });
  }, [enabled, masterVolume, isMasterMuted, volumesFor]);

  const stopAllSounds = useCallback(() => ambientEngine.stopAll(), []);

  const setEnabled = useCallback((v: boolean) => {
    setEnabledState(v);
    if (!v) ambientEngine.stopAll();
  }, []);

  const setRoomSoundVolume = useCallback((roomId: string, soundId: string, volume: number) => {
    setRoomVolumes((prev) => ({ ...prev, [roomId]: { ...prev[roomId], [soundId]: volume } }));
    if (enabled) {
      if (volume > 0) ambientEngine.start(soundId, volume / 100, roomIntensity(roomId));
      else ambientEngine.stop(soundId);
    }
  }, [enabled]);

  const value = useMemo<SoundContextType>(() => ({
    enabled, setEnabled,
    masterVolume, setMasterVolume: setMasterVolumeState,
    isMasterMuted, setMasterMuted: setMasterMutedState,
    volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds,
  }), [enabled, setEnabled, masterVolume, isMasterMuted, volumesFor, setRoomSoundVolume, startRoomSounds, stopAllSounds]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export const useSound = () => {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within a SoundProvider');
  return ctx;
};
