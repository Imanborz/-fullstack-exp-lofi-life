import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from '@/contexts/TranslationContext';
import { Calendar, CircleDot, Clock, MapPin, Settings, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface InteractiveControlsMenuProps {
  roomId: string;
  infoLabel?: string;
}

export const InteractiveControlsMenu = ({ roomId, infoLabel }: InteractiveControlsMenuProps) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Where the panel's top pointer sits, so on a phone the centred
  // panel still visibly points up at this (gear) button.
  const [arrowLeft, setArrowLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const place = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const panelWidth = Math.min(window.innerWidth * 0.94, 640);
      const panelLeft = (window.innerWidth - panelWidth) / 2;
      const rect = btn.getBoundingClientRect();
      setArrowLeft(Math.min(Math.max(rect.left + rect.width / 2 - panelLeft, 32), panelWidth - 32));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [isOpen]);
  const [controls, setControls] = useState({
    clock: true,
    calendar: true,
    prayerMat: true,
    soundControls: true,
    dhikr: true,
  });

  // Load saved settings for this room
  useEffect(() => {
    const saved = localStorage.getItem(`controls-${roomId}`);
    if (saved) {
      let parsed: Record<string, unknown> = {};
      try { const v = JSON.parse(saved); if (v && typeof v === 'object' && !Array.isArray(v)) parsed = v; } catch { /* ignore corrupt saved controls */ }
      // Ensure backward compatibility by adding new controls
      setControls({
        clock: typeof parsed.clock === 'boolean' ? parsed.clock : true,
        calendar: typeof parsed.calendar === 'boolean' ? parsed.calendar : true,
        prayerMat: typeof parsed.prayerMat === 'boolean' ? parsed.prayerMat : true,
        soundControls: typeof parsed.soundControls === 'boolean' ? parsed.soundControls : true,
        dhikr: typeof parsed.dhikr === 'boolean' ? parsed.dhikr : true,
      });
    }
  }, [roomId]);

  // Save settings whenever they change
  useEffect(() => {
    localStorage.setItem(`controls-${roomId}`, JSON.stringify(controls));
  }, [controls, roomId]);

  const toggleComponent = (component: keyof typeof controls) => {
    const newControls = { ...controls, [component]: !controls[component] };
    setControls(newControls);

    // Trigger the toggle in the InteractiveComponents
    const toggleButton = document.getElementById(`toggle-${component}-${roomId}`);
    if (toggleButton) {
      toggleButton.click();
    }
  };

  return (
    <div className="relative z-40" data-info-label={infoLabel}>
      <Button
        ref={buttonRef}
        variant="secondary"
        size="sm"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`bg-card/80 hover:bg-card text-card-foreground ${isOpen ? 'controls-menu-btn-open' : ''}`}
      >
        <Settings className="w-4 h-4" />
      </Button>

      {isOpen && (
        <>
        <div className="phone-panel-backdrop" onClick={() => setIsOpen(false)} aria-hidden="true" />
        <Card
          className="controls-menu-panel absolute top-14 lg:top-12 right-0 w-64 max-h-[80vh] overflow-y-auto bg-black/80 backdrop-blur-sm border-white/20 text-white p-4"
          style={arrowLeft === null ? undefined : ({ '--controls-arrow-left': `${arrowLeft}px` } as React.CSSProperties)}>
          <h3 className="controls-menu-title text-sm font-semibold mb-3 flex items-center gap-2">
            <Settings className="w-4 h-4" />
            {t('controls.title')}
          </h3>

          <div className="controls-menu-rows space-y-3">
            <div className="controls-menu-row flex items-center justify-between">
              <div className="controls-menu-row-label flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span className="controls-menu-row-name text-sm">{t('controls.clock')}</span>
              </div>
              <Switch
                checked={controls.clock}
                onCheckedChange={() => toggleComponent('clock')}
              />
            </div>

            <div className="controls-menu-row flex items-center justify-between">
              <div className="controls-menu-row-label flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span className="controls-menu-row-name text-sm">{t('controls.calendar')}</span>
              </div>
              <Switch
                checked={controls.calendar}
                onCheckedChange={() => toggleComponent('calendar')}
              />
            </div>

            <div className="controls-menu-row flex items-center justify-between">
              <div className="controls-menu-row-label flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span className="controls-menu-row-name text-sm">{t('controls.prayer.times')}</span>
              </div>
              <Switch
                checked={controls.prayerMat}
                onCheckedChange={() => toggleComponent('prayerMat')}
              />
            </div>





            <div className="controls-menu-row flex items-center justify-between">
              <div className="controls-menu-row-label flex items-center gap-2">
                <CircleDot className="w-4 h-4" />
                <span className="controls-menu-row-name text-sm">{t('controls.dhikr')}</span>
              </div>
              <Switch
                checked={controls.dhikr}
                onCheckedChange={() => toggleComponent('dhikr')}
              />
            </div>

            <div className="controls-menu-row flex items-center justify-between">
              <div className="controls-menu-row-label flex items-center gap-2">
                <Volume2 className="w-4 h-4" />
                <span className="controls-menu-row-name text-sm">{t('controls.sound')}</span>
              </div>
              <Switch
                checked={controls.soundControls}
                onCheckedChange={() => toggleComponent('soundControls')}
              />
            </div>
          </div>

          <Separator className="my-3 bg-white/20" />

          <p className="controls-menu-hint text-xs text-white/70">
            {t('controls.drag.hint')}
          </p>
        </Card>
        </>
      )}
    </div>
  );
};