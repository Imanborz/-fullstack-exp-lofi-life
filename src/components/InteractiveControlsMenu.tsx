import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from '@/contexts/TranslationContext';
import { Book, BookOpen, Calendar, CircleDot, Clock, MapPin, Settings, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface InteractiveControlsMenuProps {
  roomId: string;
}

export const InteractiveControlsMenu = ({ roomId }: InteractiveControlsMenuProps) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [controls, setControls] = useState({
    clock: true,
    calendar: true,
    prayerMat: true,
    quran: true,
    bukhariBook: true,
    muslimBook: true,
    soundControls: true,
    dhikr: true,
    nasaiBook: false,
    abudawudBook: false,
    tirmidhiBook: false,
    ibnmajahBook: false,
    malikBook: false,
    ahmedBook: false,
    darimiBook: false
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
        quran: typeof parsed.quran === 'boolean' ? parsed.quran : true,
        bukhariBook: typeof parsed.bukhariBook === 'boolean' ? parsed.bukhariBook : true,
        muslimBook: typeof parsed.muslimBook === 'boolean' ? parsed.muslimBook : true,
        soundControls: typeof parsed.soundControls === 'boolean' ? parsed.soundControls : true,
        dhikr: typeof parsed.dhikr === 'boolean' ? parsed.dhikr : true,
        nasaiBook: typeof parsed.nasaiBook === 'boolean' ? parsed.nasaiBook : false,
        abudawudBook: typeof parsed.abudawudBook === 'boolean' ? parsed.abudawudBook : false,
        tirmidhiBook: typeof parsed.tirmidhiBook === 'boolean' ? parsed.tirmidhiBook : false,
        ibnmajahBook: typeof parsed.ibnmajahBook === 'boolean' ? parsed.ibnmajahBook : false,
        malikBook: typeof parsed.malikBook === 'boolean' ? parsed.malikBook : false,
        ahmedBook: typeof parsed.ahmedBook === 'boolean' ? parsed.ahmedBook : false,
        darimiBook: typeof parsed.darimiBook === 'boolean' ? parsed.darimiBook : false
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
    <div className="relative z-40">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="bg-card/80 hover:bg-card text-card-foreground"
      >
        <Settings className="w-4 h-4" />
      </Button>

      {isOpen && (
        <Card className="absolute top-12 right-0 w-64 max-h-[80vh] overflow-y-auto bg-black/80 backdrop-blur-sm border-white/20 text-white p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Settings className="w-4 h-4" />
            {t('controls.title')}
          </h3>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span className="text-sm">{t('controls.clock')}</span>
              </div>
              <Switch
                checked={controls.clock}
                onCheckedChange={() => toggleComponent('clock')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span className="text-sm">{t('controls.calendar')}</span>
              </div>
              <Switch
                checked={controls.calendar}
                onCheckedChange={() => toggleComponent('calendar')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span className="text-sm">{t('controls.prayer.times')}</span>
              </div>
              <Switch
                checked={controls.prayerMat}
                onCheckedChange={() => toggleComponent('prayerMat')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span className="text-sm">{t('controls.quran')}</span>
              </div>
              <Switch
                checked={controls.quran}
                onCheckedChange={() => toggleComponent('quran')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Book className="w-4 h-4" />
                <span className="text-sm">{t('controls.bukhari')}</span>
              </div>
              <Switch
                checked={controls.bukhariBook}
                onCheckedChange={() => toggleComponent('bukhariBook')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Book className="w-4 h-4" />
                <span className="text-sm">{t('controls.muslim')}</span>
              </div>
              <Switch
                checked={controls.muslimBook}
                onCheckedChange={() => toggleComponent('muslimBook')}
              />
            </div>

            {(['nasaiBook', 'abudawudBook', 'tirmidhiBook', 'ibnmajahBook', 'malikBook', 'ahmedBook', 'darimiBook'] as const).map(id => (
              <div key={id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Book className="w-4 h-4" />
                  <span className="text-sm">{t(`controls.${id.replace('Book', '')}`)}</span>
                </div>
                <Switch checked={controls[id]} onCheckedChange={() => toggleComponent(id)} />
              </div>
            ))}

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CircleDot className="w-4 h-4" />
                <span className="text-sm">{t('controls.dhikr')}</span>
              </div>
              <Switch
                checked={controls.dhikr}
                onCheckedChange={() => toggleComponent('dhikr')}
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4" />
                <span className="text-sm">{t('controls.sound')}</span>
              </div>
              <Switch
                checked={controls.soundControls}
                onCheckedChange={() => toggleComponent('soundControls')}
              />
            </div>
          </div>

          <Separator className="my-3 bg-white/20" />

          <p className="text-xs text-white/70">
            {t('controls.drag.hint')}
          </p>
        </Card>
      )}
    </div>
  );
};