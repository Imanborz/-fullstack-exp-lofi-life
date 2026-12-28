import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useTranslation } from '@/contexts/TranslationContext';

interface PrayersListProps {
  isOpen: boolean;
  onClose: () => void;
}

const obligatoryPrayers = [
  { name: 'Fajr', rakats: 2, timeKey: 'prayers.time.dawn' },
  { name: 'Dhuhr', rakats: 4, timeKey: 'prayers.time.midday' },
  { name: 'Asr', rakats: 4, timeKey: 'prayers.time.afternoon' },
  { name: 'Maghrib', rakats: 3, timeKey: 'prayers.time.sunset' },
  { name: 'Isha', rakats: 4, timeKey: 'prayers.time.night' },
];

const optionalPrayers = [
  { name: 'Tahajjud', rakats: '2-12', timeKey: 'prayers.time.night' },
  { name: 'Duha', rakats: '2-12', timeKey: 'prayers.time.morning' },
  { name: 'Istikharah', rakats: 2, timeKey: 'prayers.time.anytime' },
  { name: 'Tarawih', rakats: 20, timeKey: 'prayers.time.ramadan.nights' },
  { name: 'Witr', rakats: '1-11', timeKey: 'prayers.time.after.isha' },
  { name: 'Sunnah before Fajr', rakats: 2, timeKey: 'prayers.time.before.fajr' },
  { name: 'Sunnah before Dhuhr', rakats: 4, timeKey: 'prayers.time.before.dhuhr' },
  { name: 'Sunnah after Dhuhr', rakats: 2, timeKey: 'prayers.time.after.dhuhr' },
  { name: 'Sunnah after Maghrib', rakats: 2, timeKey: 'prayers.time.after.maghrib' },
  { name: 'Sunnah after Isha', rakats: 2, timeKey: 'prayers.time.after.isha' },
];

export const PrayersList = ({ isOpen, onClose }: PrayersListProps) => {
  const { t } = useTranslation();
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-center text-lg font-bold">
            🕌 {t('prayers.list.title')}
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Obligatory Prayers */}
          <div>
            <h3 className="font-semibold text-primary mb-2 flex items-center gap-2">
              <Badge variant="destructive" className="text-xs">{t('prayers.required')}</Badge>
              {t('prayers.obligatory')}
            </h3>
            <div className="space-y-2">
              {obligatoryPrayers.map((prayer, index) => (
                <Card key={index} className="p-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-medium">{prayer.name}</h4>
                      <p className="text-sm text-muted-foreground">{t(prayer.timeKey)}</p>
                    </div>
                    <Badge variant="outline" className="text-sm">
                      {prayer.rakats} {t('prayers.rakats')}
                    </Badge>
                  </div>
                </Card>
              ))}
            </div>
          </div>

          <Separator />

          {/* Optional Prayers */}
          <div>
            <h3 className="font-semibold text-primary mb-2 flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">{t('prayers.optional')}</Badge>
              {t('prayers.sunnah')}
            </h3>
            <div className="space-y-2">
              {optionalPrayers.map((prayer, index) => (
                <Card key={index} className="p-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-medium">{prayer.name}</h4>
                      <p className="text-sm text-muted-foreground">{t(prayer.timeKey)}</p>
                    </div>
                    <Badge variant="outline" className="text-sm">
                      {prayer.rakats} {t('prayers.rakats')}
                    </Badge>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};