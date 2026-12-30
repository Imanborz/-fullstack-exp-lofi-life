import { ThemeSelector } from '@/components/ThemeSelector';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTranslation } from '@/contexts/TranslationContext';
import { ROOMS, ROOM_CATEGORIES, type RoomCategory } from '@/lib/rooms';
import { ChevronLeft, ChevronRight, Search, Star, Shuffle, X } from "lucide-react";
import { useFavourites } from '@/lib/favourites';
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

interface RoomSelectorProps { onSelectRoom: (roomId: string) => void; }

type Filter = 'all' | 'favourites' | RoomCategory;
const REGIONS = [
  { value: 'All regions', key: 'region.all' },
  { value: 'Europe', key: 'region.europe' },
  { value: 'Asia', key: 'region.asia' },
  { value: 'Africa', key: 'region.africa' },
  { value: 'Americas & Oceania', key: 'region.americas.oceania' },
];
const regionKey = (region: string) =>
  REGIONS.find((r) => r.value === region)?.key ?? 'region.all';
const PER_PAGE = 24;

export const RoomSelector = ({ onSelectRoom }: RoomSelectorProps) => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  // Restore where the user left the selector (filter/region/search/page/
  // scroll) when coming back from a room or refreshing.
  const [saved] = useState(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem('room-selector-state-v1') || 'null');
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      const filters = ['all', 'favourites', ...ROOM_CATEGORIES.map((c) => c.id)];
      return {
        filter: filters.includes(v.filter) ? v.filter : undefined,
        region: REGIONS.some((r) => r.value === v.region) ? v.region : undefined,
        query: typeof v.query === 'string' ? v.query : '',
        page: Number.isInteger(v.page) && v.page >= 0 ? v.page : 0,
        scrollY: typeof v.scrollY === 'number' && Number.isFinite(v.scrollY) ? v.scrollY : 0,
      };
    } catch { return null; }
  });
  const { favourites, isFavourite, toggle } = useFavourites();
  const [filter, setFilter] = useState<Filter>(
    saved?.filter || (['all', 'favourites', ...ROOM_CATEGORIES.map((c) => c.id)].includes(searchParams.get('filter') || '') ? (searchParams.get('filter') as Filter) : 'all'));
  const [region, setRegion] = useState<string>(saved?.region || 'All regions');
  const [query, setQuery] = useState<string>(saved?.query || '');
  const [page, setPage] = useState<number>(saved?.page || 0);
  const [searchOpen, setSearchOpen] = useState<boolean>(Boolean(saved?.query));
  const searchRef = useRef<HTMLInputElement>(null);

  const openRandomRoom = () => {
    const room = ROOMS[Math.floor(Math.random() * ROOMS.length)];
    if (room) onSelectRoom(room.id);
  };

  const toggleSearch = () => {
    setSearchOpen((open) => {
      if (!open) requestAnimationFrame(() => searchRef.current?.focus());
      return !open;
    });
  };

  const filtered = useMemo(() => ROOMS.filter((r) =>
    (filter === 'all' || (filter === 'favourites' ? favourites.includes(r.id) : r.category === filter)) &&
    (filter !== 'cities' || region === 'All regions' || r.region === region) &&
    (query.trim() === '' ||
      r.name.toLowerCase().includes(query.trim().toLowerCase()) ||
      t(`room.${r.id}.name`).toLowerCase().includes(query.trim().toLowerCase()))
  ), [filter, region, query, t, favourites]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const current = filtered.slice(safePage * PER_PAGE, (safePage + 1) * PER_PAGE);

  useEffect(() => {
    // Start from the real address-bar params so ?lang= (the shareable
    // language, synced via replaceState outside the router) and any
    // other params survive a filter change.
    const params = new URLSearchParams(window.location.search);
    if (filter !== 'all') params.set('filter', filter);
    else params.delete('filter');
    setSearchParams(params, { replace: true });
  }, [filter, setSearchParams]);

  const pick = (f: Filter) => { setFilter(f); setPage(0); };

  useEffect(() => {
    const save = () => {
      try {
        sessionStorage.setItem('room-selector-state-v1', JSON.stringify(
          { filter, region, query, page, scrollY: window.scrollY }));
      } catch { /* noop */ }
    };
    save();
    let ticking = false;
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(() => { save(); ticking = false; }); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [filter, region, query, page]);

  useEffect(() => {
    if (saved?.scrollY) {
      const y = saved.scrollY;
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="main-page min-h-screen bg-gradient-cozy p-2.5 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-6 sm:mb-12">
          <h1 className="text-[2.75rem] leading-[1.1] sm:text-6xl lg:text-5xl font-bold text-foreground mb-3 sm:mb-4">
            {t('app.title')}
          </h1>
          <p className="text-xl leading-relaxed sm:text-2xl lg:text-xl text-muted-foreground max-w-2xl mx-auto px-1 sm:px-4">
            {t('main.subtitle')}
          </p>
          <div className="flex justify-center mt-5 sm:mt-6"><ThemeSelector /></div>
          <div className="mt-5 sm:mt-6 mx-auto max-w-3xl space-y-3 text-base sm:text-lg lg:text-base leading-relaxed bg-amber-400/10 border border-amber-300/40 rounded-lg p-4 sm:p-5 text-foreground">
            <p>{t('hadith.disclaimer')}</p>
            <p>{t('hadith.disclaimer.languageApology')}</p>
          </div>
        </div>

        <div className="flex flex-wrap justify-center items-center gap-2 sm:gap-2.5 mb-4 sm:mb-5">
          <Button onClick={() => pick('all')} variant={filter === 'all' ? 'default' : 'outline'}
            className="min-h-12 px-4 py-2.5 text-base sm:min-h-14 sm:px-5 sm:text-lg lg:min-h-10 lg:px-4 lg:py-2 lg:text-sm">
            {t('filter.all')} ({ROOMS.length})
          </Button>
          <Button onClick={() => pick('favourites')} variant={filter === 'favourites' ? 'default' : 'outline'}
            className="min-h-12 px-4 py-2.5 text-base sm:min-h-14 sm:px-5 sm:text-lg lg:min-h-10 lg:px-4 lg:py-2 lg:text-sm">
            <Star className={`w-5 h-5 sm:w-6 sm:h-6 lg:w-4 lg:h-4 mr-1.5 ${favourites.length ? 'fill-amber-400 text-amber-400' : ''}`} />
            {t('filter.favourites')} ({favourites.length})
          </Button>
          <Button onClick={openRandomRoom} variant="outline"
            className="min-h-12 px-4 py-2.5 text-base sm:min-h-14 sm:px-5 sm:text-lg lg:min-h-10 lg:px-4 lg:py-2 lg:text-sm">
            <Shuffle className="w-5 h-5 sm:w-6 sm:h-6 lg:w-4 lg:h-4 mr-1.5" />
            {t('filter.cantchoose')}
          </Button>
          <Button onClick={toggleSearch} variant={searchOpen || query ? 'default' : 'outline'}
            aria-label={t('filter.search.rooms')} title={t('filter.search.rooms')}
            className="min-h-12 px-4 py-2.5 sm:min-h-14 sm:px-5 lg:min-h-10 lg:px-3 lg:py-2">
            <Search className="w-6 h-6 sm:w-7 sm:h-7 lg:w-4 lg:h-4" />
          </Button>
          {ROOM_CATEGORIES.map((c) => (
            <Button key={c.id} onClick={() => pick(c.id)}
              variant={filter === c.id ? 'default' : 'outline'} size="sm"
              className="px-2 py-1 text-xs sm:px-4 sm:py-2 sm:text-sm">
              {t(`filter.${c.id}`)} ({ROOMS.filter((r) => r.category === c.id).length})
            </Button>
          ))}
        </div>

        {filter === 'cities' && (
          <div className="flex flex-wrap justify-center gap-2 sm:gap-2.5 mb-4">
            {REGIONS.map((r) => (
              <Button key={r.value} onClick={() => { setRegion(r.value); setPage(0); }}
                variant={region === r.value ? 'default' : 'outline'}
                className="min-h-12 px-4 py-2.5 text-base sm:min-h-14 sm:px-5 sm:text-lg lg:min-h-10 lg:px-3 lg:py-2 lg:text-sm">{t(r.key)}</Button>
            ))}
          </div>
        )}

        {searchOpen && (
          <div className="relative max-w-xl mx-auto mb-5 sm:mb-8">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-muted-foreground" />
            <Input ref={searchRef} value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(0); }}
              placeholder={t('filter.search.rooms')} className="h-14 pl-12 pr-12 text-lg sm:h-16 sm:text-xl lg:h-11 lg:text-base" />
            {query && (
              <button aria-label="Clear" title="Clear"
                onClick={() => { setQuery(''); setPage(0); searchRef.current?.focus(); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-muted-foreground hover:text-foreground">
                <X className="w-6 h-6" />
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
          {current.map((room) => (
            <Card key={room.id}
              className="overflow-hidden shadow-soft hover:shadow-glow transition-all duration-300 hover:scale-[1.02] bg-card border-border cursor-pointer"
              onClick={() => onSelectRoom(room.id)}>
              <div className="relative">
                <img src={room.thumb} alt={t(`room.${room.id}.name`)} loading="lazy"
                  className="aspect-video w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                <button
                  aria-label={t('filter.favourites')}
                  onClick={(e) => { e.stopPropagation(); toggle(room.id); }}
                  className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 rounded-full bg-black/45 hover:bg-black/65 p-2.5 sm:p-3 lg:p-2 transition-colors">
                  <Star className={`w-6 h-6 sm:w-7 sm:h-7 lg:w-5 lg:h-5 ${isFavourite(room.id) ? 'fill-amber-400 text-amber-400' : 'text-white/85'}`} />
                </button>
                <div className="absolute bottom-2 sm:bottom-3 left-2.5 sm:left-3 right-2.5 sm:right-3">
                  <h3 className="text-white font-semibold text-lg leading-snug sm:text-2xl lg:text-lg drop-shadow-lg">
                    {t(`room.${room.id}.name`)}
                  </h3>
                  <p className="text-white/85 text-sm sm:text-base lg:text-xs drop-shadow">
                    {room.region ? t(regionKey(room.region)) : t(`filter.${room.category}`)}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
        {current.length === 0 && (
          <p className="text-center text-lg sm:text-xl text-muted-foreground mt-8">
            {filter === 'fantasy' && !query ? t('filter.fantasy.empty') : filter === 'favourites' && !query ? t('filter.favourites.empty') : t('filter.search.rooms')}
          </p>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap justify-center items-center gap-2.5 sm:gap-4 mt-5 sm:mt-8">
            <Button onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
              variant="outline" className="flex items-center gap-1.5 min-h-12 px-5 py-2.5 text-base sm:min-h-14 sm:px-6 sm:text-lg lg:min-h-10 lg:px-4 lg:py-2 lg:text-sm">
              <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7 lg:w-4 lg:h-4" />
              <span>{t('nav.previous')}</span>
            </Button>
            <span className="text-base sm:text-lg lg:text-sm text-muted-foreground px-2">
              {safePage + 1}/{totalPages}
            </span>
            <Button onClick={() => setPage((p) => (p + 1) % totalPages)}
              variant="outline" className="flex items-center gap-1.5 min-h-12 px-5 py-2.5 text-base sm:min-h-14 sm:px-6 sm:text-lg lg:min-h-10 lg:px-4 lg:py-2 lg:text-sm">
              <span>{t('nav.next')}</span>
              <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7 lg:w-4 lg:h-4" />
            </Button>
          </div>
        )}

        <div className="text-center mt-8 sm:mt-12 px-2 sm:px-4">
          <p className="text-base sm:text-lg lg:text-sm leading-relaxed text-muted-foreground">
            {t('main.verse')}<br />
            <span className="text-accent font-medium">{t('main.verse.reference')}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
