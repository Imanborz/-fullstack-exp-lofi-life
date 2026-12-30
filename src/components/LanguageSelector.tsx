import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  CONTINENTS,
  Continent,
  getLanguage,
  languagesForContinent,
} from '@/lib/languages';
import { Check, Globe } from 'lucide-react';
import { useBookNightMode } from './BookWindow';
import React, { useState } from 'react';

/**
 * Language picker grouped by continent tabs, languages alphabetical
 * inside each continent. Used on the main tab and inside the Qur'an
 * reader; changing it switches the Qur'an verse translation too.
 */
export const LanguageSelector: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { language, setLanguage, t } = useTranslation();
  // Inside a book reader the picker follows the book's own night
  // mode; elsewhere (homepage) it follows the room/site theme.
  const bookNight = useBookNightMode();
  const [open, setOpen] = useState(false);
  const current = getLanguage(language);
  const [tab, setTab] = useState<Continent>(current.continents[0]);

  const handleOpenChange = (next: boolean) => {
    if (next) setTab(getLanguage(language).continents[0]);
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={compact ? "h-9 px-3 gap-2" : "min-h-12 px-4 gap-2.5 sm:min-h-14 sm:px-5 lg:min-h-9 lg:px-3"}
          title={t('language.selector')}
        >
          <Globe className={compact ? "h-5 w-5" : "h-6 w-6 sm:h-7 sm:w-7 lg:h-5 lg:w-5"} />
          <span className={compact ? "text-sm font-medium" : "text-base sm:text-lg lg:text-sm font-medium"}>
            {compact ? current.nativeName : `${current.name} · ${current.nativeName}`}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className={`book-language-dialog max-w-lg max-h-[85vh] overflow-hidden flex flex-col ${bookNight ? (bookNight.night ? 'dark text-foreground' : 'book-day text-foreground') : ''}`}>
        <DialogHeader>
          <DialogTitle className="book-language-title">{t('language.selector')}</DialogTitle>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as Continent)}
          className="flex flex-col min-h-0"
        >
          <TabsList className="book-language-tabs flex flex-wrap h-auto justify-start">
            {CONTINENTS.map((continent) => (
              <TabsTrigger key={continent} value={continent} className="book-language-tab flex-1 min-w-[30%]">
                {continent}
              </TabsTrigger>
            ))}
          </TabsList>
          {CONTINENTS.map((continent) => (
            <TabsContent
              key={continent}
              value={continent}
              className="overflow-y-auto min-h-0 mt-3"
            >
              <div className="book-language-grid grid grid-cols-1 sm:grid-cols-2 gap-2">
                {languagesForContinent(continent).map((lang) => {
                  const selected = language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        setOpen(false);
                      }}
                      className={`book-language-option flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-accent ${
                        selected ? 'bg-accent ring-1 ring-accent-foreground/30' : ''
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="book-language-name block font-semibold">{lang.name}</span>
                        <span className="book-language-native block text-muted-foreground">
                          {lang.nativeName}
                        </span>
                      </span>
                      {selected && <Check className="book-language-check shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
