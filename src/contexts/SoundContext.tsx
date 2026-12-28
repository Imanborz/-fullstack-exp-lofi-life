import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ambientEngine } from '@/lib/ambientAudio';
import { roomById } from '@/lib/rooms';

// Defaults are slider positions under the perceptual curve (v^2.2), so they
// sit higher than the old linear values for a similar perceived level.
export const DEFAULT_SOUND_VOLUMES: Record<string, number> = {
  rain: 60, thunder: 55, wind: 50, fireplace: 60, birds: 45, crickets: 40,
  waves: 55, crowd: 45, ball: 50, train: 55, city: 45, hum: 40,
  flicker: 45, pages: 45, kitchen: 50, forest: 50, pool: 55,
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
  const [masterVolume, setMasterVolumeState] = useState(() => load('masterVolume', 80));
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
      out[s] = roomVolumes[roomId]?.[s] ?? DEFAULT_SOUND_VOLUMES[s] ?? 50;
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
