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
import { ALIVE_LABELS, ALIVE_OPTIONS, IMPLEMENTED_ALIVE, aliveIdForSound } from '@/lib/alive';
import { AliveChecklist, SpiderwebIcon, aliveTitle } from './AlivePanel';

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
    alive, aliveVolumes, setAliveVolume,

  } = useSound();
  const [showAlive, setShowAlive] = useState(false);
  const { volume: quranVolume, setVolume: setQuranVolume } = useQuranAudio();
  const volumes = volumesFor(roomId);

  if (!isVisible) return null;

  const row = (
    label: string, value: number, onChange: (v: number) => void, icon?: React.ReactNode,
    defaultValue = 50,
  ) => (
    <div className="sound-row space-y-1" key={label}>
      <div className="flex items-center justify-between">
        <span className="sound-row-label flex items-center gap-2 text-sm text-gray-900 dark:text-neutral-100">{icon}{label}</span>
        <span className="flex items-center gap-1">
          <span className="sound-row-value text-xs text-gray-500 dark:text-neutral-400 w-8 text-right">{value}%</span>
          <Button variant="ghost" size="sm" className="sound-mute-btn p-1 h-6 w-6"
            aria-label={value === 0 ? 'Unmute' : 'Mute'}
            onClick={() => onChange(value === 0 ? defaultValue : 0)}>
            {value === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
        </span>
      </div>
      <Slider value={[value]} onValueChange={([v]) => onChange(v)} max={100} step={1} className="sound-slider w-full" />
    </div>
  );

  return (
    <div className="sound-panel-overlay fixed inset-0 bg-black/50 flex items-center justify-center z-[80] p-4" onClick={onClose}>
      <Card className="sound-panel w-80 max-w-full max-h-[85vh] overflow-y-auto p-4 bg-white dark:bg-neutral-900 backdrop-blur-sm border border-gray-300 dark:border-neutral-700 shadow-xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="sound-panel-title text-lg font-semibold text-gray-900 dark:text-neutral-100">{t('sound.controls')}</h3>
          <Button variant="ghost" size="sm" onClick={onClose} className="sound-close-btn text-gray-500 hover:text-gray-700 dark:text-neutral-400 dark:hover:text-neutral-200">×</Button>
        </div>
        {room && <p className="sound-panel-room text-xs text-gray-500 dark:text-neutral-400 mb-3">{t(`room.${room.id}.name`)}</p>}

        <div className="sound-ambient-row flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-gray-900 dark:text-neutral-100">{t('sound.ambient.sounds')}</span>
          <span className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className={`p-1 h-7 w-7 ${showAlive ? 'bg-gray-200 dark:bg-neutral-700' : ''}`}
              aria-label={aliveTitle(t)}
              onClick={() => setShowAlive((v) => !v)}>
              <SpiderwebIcon className="w-4.5 h-4.5 w-[18px] h-[18px]" />
            </Button>
            <Switch checked={enabled} onCheckedChange={(v) => { setEnabled(v); if (v) setTimeout(() => startRoomSounds(roomId), 0); }} />
          </span>
        </div>

        {/* Ambience volume (Iman, 2026-12-30): CONNECTED to every
            individual slider below — dragging it slightly left/right
            drags every ambience and animal volume by the same amount,
            live, instead of dragging each one by one. Qur'an
            recitation keeps its own slider and is not dragged. */}
        <div className="sound-row sound-master-row space-y-1 mb-3">
          <div className="flex items-center justify-between">
            <span className="sound-row-label flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-neutral-100">
              <Volume2 className="w-4 h-4" />{t('sound.ambience.volume')}
            </span>
            <span className="flex items-center gap-1">
              <span className="sound-row-value text-xs text-gray-500 dark:text-neutral-400 w-8 text-right">
                {isMasterMuted ? 0 : masterVolume}%
              </span>
              <Button variant="ghost" size="sm" className="sound-mute-btn p-1 h-6 w-6"
                aria-label={isMasterMuted ? 'Unmute all ambience' : 'Mute all ambience'}
                onClick={() => setMasterMuted(!isMasterMuted)}>
                {isMasterMuted || masterVolume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </Button>
            </span>
          </div>
          <Slider value={[isMasterMuted ? 0 : masterVolume]}
            onValueChange={([v]) => { setMasterVolume(v); if (isMasterMuted) setMasterMuted(false); }}
            max={100} step={1} className="sound-slider w-full" />
        </div>

        {showAlive && (
          <div className="mb-3 rounded-md border border-gray-200 dark:border-neutral-700 p-2">
            <p className="text-sm font-medium text-gray-900 dark:text-neutral-100 mb-2">
              {aliveTitle(t)}
            </p>
            <AliveChecklist />
          </div>
        )}

        <div className="sound-rows space-y-3">
          {row(t('sound.quran'), quranVolume, setQuranVolume, <BookOpen className="w-4 h-4" />, 100)}
          <Separator />
          {/* All room sounds incl. humans (mumbling/people), birds and
              crickets have sliders here again (Iman: back as before);
              their Alive checkboxes sync with these bars. */}
          {(room?.sounds ?? []).map((s) =>
            row(t(`sound.${s}`) !== `sound.${s}` ? t(`sound.${s}`) : (SOUND_LABELS[s] ?? s),
              volumes[s] ?? 0,
              (v) => setRoomSoundVolume(roomId, s, v)))}
          {/* Selected Alive options without a room slider above (e.g.
              Cats) get their own volume bar here to drag. Placeholder
              animal sounds are added later; cats is prepared. */}
          {ALIVE_OPTIONS
            .filter((id) => alive[id] && !(room?.sounds ?? []).some((s) => aliveIdForSound(s) === id))
            .map((id) =>
              row(`${t(`alive.${id}`) !== `alive.${id}` ? t(`alive.${id}`) : ALIVE_LABELS[id]}${IMPLEMENTED_ALIVE.has(id) ? '' : ' (coming soon)'}`,
                aliveVolumes[id] ?? 50,
                (v) => setAliveVolume(id, v)))}
        </div>
      </Card>
    </div>
  );
};
