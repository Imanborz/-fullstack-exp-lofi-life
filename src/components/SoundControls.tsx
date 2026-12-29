import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useQuranAudio } from '@/contexts/QuranAudioContext';
import { useSound } from '@/contexts/SoundContext';
import { useTranslation } from '@/contexts/TranslationContext';
import { SOUND_LABELS } from '@/lib/ambientPlayer';
import { roomById } from '@/lib/rooms';
import { BookOpen, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { ALIVE_LABELS, ALIVE_OPTIONS, isAliveSound } from '@/lib/alive';

// Spiderweb icon (lucide has no spiderweb): radial spokes + web arcs.
const SpiderwebIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" />
    <path d="M12 6.5 15.9 8.1 17.5 12 15.9 15.9 12 17.5 8.1 15.9 6.5 12 8.1 8.1Z" />
    <path d="M12 9.6 13.7 10.3 14.4 12 13.7 13.7 12 14.4 10.3 13.7 9.6 12 10.3 10.3Z" />
  </svg>
);

interface SoundControlsProps {
  roomId: string;
  isVisible?: boolean;
  onClose?: () => void;
}

/** Per-room sound mixer: Qur'an recitation + this room's ambient sounds,
 *  each with its own volume slider and mute, persisted per room. */
export const SoundControls = ({ roomId, isVisible, onClose }: SoundControlsProps) => {
  const { t } = useTranslation();
  const room = roomById(roomId);
  const {
    enabled, setEnabled, masterVolume, setMasterVolume,
    isMasterMuted, setMasterMuted, volumesFor, setRoomSoundVolume, startRoomSounds,
    alive, setAlive,
  } = useSound();
  const [showAlive, setShowAlive] = useState(false);
  const { volume: quranVolume, setVolume: setQuranVolume } = useQuranAudio();
  const volumes = volumesFor(roomId);

  if (!isVisible) return null;

  const row = (
    label: string, value: number, onChange: (v: number) => void, icon?: React.ReactNode,
  ) => (
    <div className="space-y-1" key={label}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm text-gray-900">{icon}{label}</span>
        <span className="flex items-center gap-1">
          <span className="text-xs text-gray-500 w-8 text-right">{value}%</span>
          <Button variant="ghost" size="sm" className="p-1 h-6 w-6"
            aria-label={value === 0 ? 'Unmute' : 'Mute'}
            onClick={() => onChange(value === 0 ? 40 : 0)}>
            {value === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
        </span>
      </div>
      <Slider value={[value]} onValueChange={([v]) => onChange(v)} max={100} step={1} className="w-full" />
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <Card className="w-80 max-w-full max-h-[85vh] overflow-y-auto p-4 bg-white backdrop-blur-sm border border-gray-300 shadow-xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-lg font-semibold text-gray-900">{t('sound.controls')}</h3>
          <Button variant="ghost" size="sm" onClick={onClose} className="text-gray-500 hover:text-gray-700">×</Button>
        </div>
        {room && <p className="text-xs text-gray-500 mb-3">{t(`room.${room.id}.name`)}</p>}

        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-gray-900">{t('sound.ambient.sounds')}</span>
          <span className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className={`p-1 h-7 w-7 ${showAlive ? 'bg-gray-200' : ''}`}
              aria-label={t('alive.title') !== 'alive.title' ? t('alive.title') : 'Alive'}
              title={t('alive.title') !== 'alive.title' ? t('alive.title') : 'Alive'}
              onClick={() => setShowAlive((v) => !v)}>
              <SpiderwebIcon className="w-4.5 h-4.5 w-[18px] h-[18px]" />
            </Button>
            <Switch checked={enabled} onCheckedChange={(v) => { setEnabled(v); if (v) setTimeout(() => startRoomSounds(roomId), 0); }} />
          </span>
        </div>

        {showAlive && (
          <div className="mb-3 rounded-md border border-gray-200 p-2">
            <p className="text-sm font-medium text-gray-900 mb-2">
              {t('alive.title') !== 'alive.title' ? t('alive.title') : 'Alive'}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {ALIVE_OPTIONS.map((id) => (
                <label key={id} className="flex items-center gap-2 text-sm text-gray-900 cursor-pointer py-0.5">
                  <input type="checkbox" checked={alive[id]}
                    onChange={(e) => setAlive(id, e.target.checked)}
                    className="h-4 w-4 accent-emerald-700" />
                  {t(`alive.${id}`) !== `alive.${id}` ? t(`alive.${id}`) : ALIVE_LABELS[id]}
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {row(t('sound.quran'), quranVolume, setQuranVolume, <BookOpen className="w-4 h-4" />)}
          <Separator />
          {/* Alive sounds (mumbling/people/birds/crickets) have no slider
              here — they live in the Alive panel. Transport keeps all. */}
          {(room?.sounds ?? [])
            .filter((s) => room?.category === 'transport' || !isAliveSound(s))
            .map((s) =>
            row(t(`sound.${s}`) !== `sound.${s}` ? t(`sound.${s}`) : (SOUND_LABELS[s] ?? s),
              volumes[s] ?? 0,
              (v) => setRoomSoundVolume(roomId, s, v)))}
        </div>

        <Separator className="my-4" />
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-900">{t('sound.master.volume')}</span>
            <Button variant="ghost" size="sm" className="p-1 h-6 w-6"
              aria-label={isMasterMuted ? 'Unmute all' : 'Mute all'}
              onClick={() => setMasterMuted(!isMasterMuted)}>
              {isMasterMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
          </div>
          <Slider value={[masterVolume]} onValueChange={([v]) => setMasterVolume(v)}
            max={100} step={1} className="w-full" disabled={isMasterMuted} />
        </div>
      </Card>
    </div>
  );
};
