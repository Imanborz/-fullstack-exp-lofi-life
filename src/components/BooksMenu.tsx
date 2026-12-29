import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from '@/contexts/TranslationContext';
import { AUTHENTICITY_LABEL, HADITH_BOOKS, HADITH_DISCLAIMER, type BookCategory } from '@/lib/hadithBooks';
import { Book } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const DEFAULT_ON = new Set(['quran', 'bukhariBook', 'muslimBook']);
const readVisible = (widgetId: string, roomId: string) => {
  try {
    const v = JSON.parse(localStorage.getItem(`${widgetId}-${roomId}`) || 'null');
    if (v && typeof v.visible === 'boolean') return v.visible;
  } catch { /* ignore */ }
  return DEFAULT_ON.has(widgetId);
};

const GROUPS: { id: BookCategory | 'quran'; label: string }[] = [
  { id: 'quran', label: "Qur'an" },
  { id: 'nine', label: 'The Nine Books' },
  { id: 'primary', label: 'Other Primary Collections' },
  { id: 'selections', label: 'Selections' },
];

/** Book icon left of the volume button: toggle any book icon on/off in
 *  the room. Only Qur'an/Bukhari/Muslim are visible by default. */
export const BooksMenu = ({ roomId }: { roomId: string }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const all = ['quran', ...HADITH_BOOKS.map(b => b.widgetId)];
    setVisible(Object.fromEntries(all.map(id => [id, readVisible(id, roomId)])));
  }, [roomId, open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const toggle = (widgetId: string) => {
    document.getElementById(`toggle-${widgetId}-${roomId}`)?.click();
    setVisible(v => ({ ...v, [widgetId]: !v[widgetId] }));
  };

  const row = (widgetId: string, name: string, arabic: string, label?: string, note?: string) => (
    <div key={widgetId} className="flex items-center justify-between gap-2 py-1">
      <div className="min-w-0">
        <span className="block text-sm truncate">{name} <span className="font-arabic text-white/70" dir="rtl">{arabic}</span></span>
        {label && <span className="block text-[11px] text-amber-300/90">{label}{note ? ` · ${note}` : ''}</span>}
      </div>
      <Switch checked={!!visible[widgetId]} onCheckedChange={() => toggle(widgetId)} aria-label={name} />
    </div>
  );

  return (
    <div className="relative z-40" ref={ref}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(v => !v)}
        className="bg-card/80 hover:bg-card text-card-foreground" aria-label={t('hadith.books.menu')}>
        <Book className="w-4 h-4" />
      </Button>
      {open && (
        <Card className="absolute top-12 right-0 w-80 max-w-[90vw] max-h-[80vh] overflow-y-auto bg-black/85 backdrop-blur-sm border-white/20 text-white p-4">
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><Book className="w-4 h-4" />{t('hadith.books.menu')}</h3>
          <p className="text-xs leading-relaxed bg-amber-400/10 border border-amber-300/30 rounded-md p-2.5 mb-3">{HADITH_DISCLAIMER}</p>
          {GROUPS.map(g => (
            <div key={g.id} className="mb-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-white/60 mb-1">{g.label}</p>
              {g.id === 'quran'
                ? row('quran', "Qur'an", 'القرآن')
                : HADITH_BOOKS.filter(b => b.category === g.id).map(b =>
                    row(b.widgetId, b.name, b.arabicName, AUTHENTICITY_LABEL[b.authenticity],
                      b.note === 'unavailable' ? t('hadith.unavailable.short') : b.note === 'partial' ? t('hadith.partial.short') : b.note === 'arabicOnly' ? t('hadith.arabic.only.short') : undefined))}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};
