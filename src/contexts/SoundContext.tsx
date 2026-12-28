import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine } from '@/lib/ambientAudio';
import { roomById } from '@/lib/rooms';

export const DEFAULT_SOUND_VOLUMES: Record<string, number> = {
  rain: 45, thunder: 40, wind: 35, fireplace: 45, birds: 30, crickets: 25,
  waves: 40, crowd: 30, ball: 35, train: 40, city: 30, hum: 25,
  flicker: 30, pages: 30, kitchen: 35, forest: 35, pool: 40,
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
  const [masterVolume, setMasterVolumeState] = useState(() => load('masterVolume', 70));
  const [isMasterMuted, setMasterMutedState] = useState(() => load('isMasterMuted', false));
  const [roomVolumes, setRoomVolumes] = useState<RoomVolumes>(() => load('room-sound-volumes', {}));

  useEffect(() => { localStorage.setItem('ambient-enabled', JSON.stringify(enabled)); }, [enabled]);
  useEffect(() => { localStorage.setItem('masterVolume', JSON.stringify(masterVolume)); }, [masterVolume]);
  useEffect(() => { localStorage.setItem('isMasterMuted', JSON.stringify(isMasterMuted)); }, [isMasterMuted]);
  useEffect(() => { localStorage.setItem('room-sound-volumes', JSON.stringify(roomVolumes)); }, [roomVolumes]);
  useEffect(() => { ambientEngine.setMaster(masterVolume / 100, isMasterMuted); }, [masterVolume, isMasterMuted]);

  const volumesFor = useCallback((roomId: string) => {
    const room = roomById(roomId);
    const out: Record<string, number> = {};
    (room?.sounds ?? []).forEach((s) => {
      out[s] = roomVolumes[roomId]?.[s] ?? DEFAULT_SOUND_VOLUMES[s] ?? 35;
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
      if (vols[s] > 0) ambientEngine.start(s, vols[s] / 100);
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
      if (volume > 0) ambientEngine.start(soundId, volume / 100);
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
