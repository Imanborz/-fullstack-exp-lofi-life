import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSound } from '@/contexts/SoundContext';
import { useTranslation } from '@/contexts/TranslationContext';
import { ALIVE_LABELS, ALIVE_OPTIONS } from '@/lib/alive';

// Spiderweb icon (lucide has no spiderweb): radial spokes + web arcs.
export const SpiderwebIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" />
    <path d="M12 6.5 15.9 8.1 17.5 12 15.9 15.9 12 17.5 8.1 15.9 6.5 12 8.1 8.1Z" />
    <path d="M12 9.6 13.7 10.3 14.4 12 13.7 13.7 12 14.4 10.3 13.7 9.6 12 10.3 10.3Z" />
  </svg>
);

export const aliveTitle = (t: (k: string) => string) =>
  t('alive.title') !== 'alive.title' ? t('alive.title') : 'Animals';

/** Alive checklist: humans/birds/crickets + future animal options. */
export const AliveChecklist = () => {
  const { t } = useTranslation();
  const { alive, setAlive } = useSound();
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
      {ALIVE_OPTIONS.map((id) => (
        <label key={id} className="flex items-center gap-2 text-sm text-gray-900 dark:text-neutral-100 cursor-pointer py-0.5">
          <input type="checkbox" checked={alive[id]}
            onChange={(e) => setAlive(id, e.target.checked)}
            className="h-4 w-4 accent-emerald-700" />
          {t(`alive.${id}`) !== `alive.${id}` ? t(`alive.${id}`) : ALIVE_LABELS[id]}
        </label>
      ))}
    </div>
  );
};

/** Standalone Alive overlay opened from the always-visible room toolbar. */
export const AlivePanel = ({ isVisible, onClose }: { isVisible: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  if (!isVisible) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[80] p-4" onClick={onClose}>
      <Card className="w-80 max-w-full max-h-[85vh] overflow-y-auto p-4 bg-white dark:bg-neutral-900 backdrop-blur-sm border border-gray-300 dark:border-neutral-700 shadow-xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-neutral-100 flex items-center gap-2">
            <SpiderwebIcon className="w-5 h-5" />{aliveTitle(t)}
          </h3>
          <Button variant="ghost" size="sm" onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-neutral-400 dark:hover:text-neutral-200">×</Button>
        </div>
        <AliveChecklist />
      </Card>
    </div>
  );
};
