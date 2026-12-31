import { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Gamepad2, Headphones, Layers, Lock, MonitorPlay, Palette, Play, Store, Trophy } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/contexts/TranslationContext';
import { GAME_TEST_MODE, SHOP_ITEMS, buyShopItem, setGameMode, setRepresentedCountry, useGameShop, type GameMode, type ShopCategory } from '@/lib/gameShop';
import { SiratGame } from './SiratGame';
import { ScalesGame } from './ScalesGame';
import { GraveGame } from './GraveGame';

// Gaming Room overlay (Iman, 2026-12-31): no room icons in here, only
// the top settings toolbar. Title in the green-marked area, 8 equal
// game windows (4 + 4) between the two trees, store bottom-left,
// trophy/records bottom-right, points in a white rectangle between
// the clouds.
const CATEGORY_ICON: Record<ShopCategory, typeof BookOpen> = {
  books: BookOpen, clocks: Clock3, mats: Layers,
  headphones: Headphones, dhikr: Gamepad2, calendars: CalendarDays,
};

const countryCodes = (): string[] => {
  let codes: string[] = [];
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] })
      .supportedValuesOf?.('region') ?? [];
    codes = supported.filter(c => /^[A-Z]{2}$/.test(c));
  } catch { /* fall through */ }
  if (codes.length <= 50) {
    codes = ['BE', 'FR', 'ES', 'NL', 'DE', 'GB', 'US', 'TR', 'MA', 'DZ', 'TN', 'EG', 'SA', 'AE', 'PK', 'IN', 'ID', 'MY', 'RU', 'UA', 'PL', 'IT', 'PT', 'SE', 'NO', 'DK', 'FI', 'AT', 'CH', 'CA', 'AU', 'JP', 'KR', 'CN', 'BR', 'MX', 'AR', 'ZA', 'NG', 'KE', 'IQ', 'IR', 'AF', 'BD', 'UZ', 'KZ', 'AZ', 'GE', 'AM', 'AL', 'BA', 'XK', 'ME', 'MK', 'RS', 'HR', 'SI', 'SK', 'CZ', 'HU', 'RO', 'BG', 'GR', 'IE', 'IS', 'LU', 'MT', 'CY', 'EE', 'LV', 'LT'];
  }
  // Georgia must always be representable in records (Iman, 2026-12-31),
  // even if a browser's region list omits it.
  return codes.includes('GE') ? codes : [...codes, 'GE'];
};
// Ingushetia, Chechnya and Dagestan have no ISO country code, so they
// are added as extra representable entries (ISO 3166-2 subdivision
// codes) with names through t() like every other records text.
const EXTRA_COUNTRIES = [
  { code: 'RU-IN', nameKey: 'game.records.country.ingushetia' },
  { code: 'RU-CE', nameKey: 'game.records.country.chechnya' },
  { code: 'RU-DA', nameKey: 'game.records.country.dagestan' },
];

// Proper classic football for the Sirat thumbnail (Iman, 2026-12-31,
// reference ⚽): central black pentagon, five white hexagon panels
// around it separated by seam lines, five partial black pentagons
// clipped by the rim, glossy sphere shading like the reference ball.
const FootballIcon = () => (
  <svg viewBox="0 0 100 100" aria-hidden className="h-11 w-11 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)] sm:h-16 sm:w-16">
    <defs>
      <radialGradient id="sirat-ball-white" cx="35%" cy="28%" r="85%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="55%" stopColor="#f4f4f2" />
        <stop offset="85%" stopColor="#d9d9d6" />
        <stop offset="100%" stopColor="#b9bab6" />
      </radialGradient>
      <radialGradient id="sirat-ball-black" cx="38%" cy="30%" r="85%">
        <stop offset="0%" stopColor="#4a4a4e" />
        <stop offset="45%" stopColor="#17171a" />
        <stop offset="100%" stopColor="#000000" />
      </radialGradient>
      <radialGradient id="sirat-ball-shade" cx="32%" cy="24%" r="90%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
        <stop offset="38%" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="78%" stopColor="#000000" stopOpacity="0" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
      </radialGradient>
      <clipPath id="sirat-ball-clip"><circle cx="50" cy="50" r="48" /></clipPath>
    </defs>
    <circle cx="50" cy="50" r="48" fill="url(#sirat-ball-white)" />
    <g clipPath="url(#sirat-ball-clip)">
      {/* seam lines: central pentagon vertices out to the rim,
          splitting the five white hexagon panels */}
      <g stroke="#8f908c" strokeWidth="1.6">
        <path d="M50 33.5 L50 1" />
        <path d="M65.7 44.9 L96.6 34.9" />
        <path d="M59.7 63.3 L78.8 89.6" />
        <path d="M40.3 63.3 L21.2 89.6" />
        <path d="M34.3 44.9 L3.4 34.9" />
      </g>
      {/* partial black pentagons around the rim */}
      <g fill="url(#sirat-ball-black)" stroke="#55554f" strokeWidth="1.2" strokeLinejoin="round">
        <polygon points="68.2,24.9 62.8,8.1 77,-2.2 91.3,8.1 85.9,24.9" />
        <polygon points="79.5,59.6 93.7,49.2 108,59.6 102.6,76.4 84.9,76.4" />
        <polygon points="50,81 64.3,91.4 58.8,108.1 41.2,108.1 35.7,91.4" />
        <polygon points="20.5,59.6 15.1,76.4 -2.6,76.4 -8,59.6 6.3,49.2" />
        <polygon points="31.8,24.9 14.1,24.9 8.7,8.1 23,-2.2 37.2,8.1" />
        {/* central black pentagon */}
        <polygon points="50,33.5 65.7,44.9 59.7,63.3 40.3,63.3 34.3,44.9" />
      </g>
      <circle cx="50" cy="50" r="48" fill="url(#sirat-ball-shade)" />
      <ellipse cx="33" cy="21" rx="12" ry="6" fill="#ffffff" opacity="0.35" transform="rotate(-28 33 21)" />
    </g>
    <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="2" />
  </svg>
);

// Golden balance scales for the Scales thumbnail (game 2), like the
// reference scales in the video: ornate beam, chains, two pans.
const ScalesIcon = () => (
  <svg viewBox="0 0 100 100" aria-hidden className="h-11 w-11 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)] sm:h-16 sm:w-16">
    <defs>
      <linearGradient id="scales-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f6d47c" />
        <stop offset="55%" stopColor="#c9972f" />
        <stop offset="100%" stopColor="#8a6414" />
      </linearGradient>
    </defs>
    <g fill="url(#scales-gold)" stroke="#7a5510" strokeWidth="1.4">
      <path d="M50 6 L56 16 L50 24 L44 16 Z" />
      <path d="M8 22 Q29 12 50 18 Q71 12 92 22 L88 28 Q70 21 50 26 Q30 21 12 28 Z" />
      <rect x="46.5" y="24" width="7" height="48" rx="3" />
      <circle cx="50" cy="58" r="6" />
      <path d="M32 92 Q50 72 68 92 Z" />
      <rect x="26" y="90" width="48" height="6" rx="3" />
    </g>
    <g stroke="#8a6414" strokeWidth="1.6">
      <path d="M14 27 L4 56 M14 27 L14 58 M14 27 L24 56" fill="none" />
      <path d="M86 27 L76 56 M86 27 L86 58 M86 27 L96 56" fill="none" />
    </g>
    <g fill="url(#scales-gold)" stroke="#7a5510" strokeWidth="1.4">
      <path d="M0 56 L28 56 Q26 70 14 70 Q2 70 0 56 Z" />
      <path d="M72 56 L100 56 Q98 70 86 70 Q74 70 72 56 Z" />
    </g>
  </svg>
);

// Dark tombstone for the Grave thumbnail (game 3).
const GraveIcon = () => (
  <svg viewBox="0 0 100 100" aria-hidden className="h-11 w-11 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)] sm:h-16 sm:w-16">
    <defs>
      <linearGradient id="grave-stone" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#57534e" />
        <stop offset="55%" stopColor="#292524" />
        <stop offset="100%" stopColor="#0c0a09" />
      </linearGradient>
    </defs>
    <path d="M24 92 L24 42 Q24 10 50 10 Q76 10 76 42 L76 92 Z" fill="url(#grave-stone)" stroke="#a8a29e" strokeWidth="3" />
    <path d="M34 84 L34 44 Q34 20 50 20 Q66 20 66 44 L66 84" fill="none" stroke="#78716c" strokeWidth="2.5" />
    <path d="M50 34 L50 62 M39 46 L61 46" stroke="#d6d3d1" strokeWidth="5" strokeLinecap="round" />
    <path d="M12 94 Q28 86 42 93 Q58 85 74 93 Q84 88 90 94 L90 98 L12 98 Z" fill="#365314" />
  </svg>
);

export const GameRoomOverlay = ({ onMainPage }: { onMainPage: () => void }) => {
  const { t, language } = useTranslation();
  const shop = useGameShop();
  const [showShop, setShowShop] = useState(false);
  const [shopPage, setShopPage] = useState(0);
  const [showRecords, setShowRecords] = useState(false);
  const [changingCountry, setChangingCountry] = useState(false);
  const [showSirat, setShowSirat] = useState(false);
  const [showScales, setShowScales] = useState(false);
  const [showGrave, setShowGrave] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [galleryVideo, setGalleryVideo] = useState<number | null>(null);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  // Numbers follow the chosen language too (digits/grouping).
  const fmt = useMemo(() => {
    try { return new Intl.NumberFormat(language); }
    catch { return new Intl.NumberFormat('en'); }
  }, [language]);
  const countries = useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([language], { type: 'region' });
      // If the browser has no region names in this language it silently
      // falls back to the browser's own locale — use English instead of
      // a random third language. Related locales (nb for no, fa for
      // Dari, fil for Tagalog) count as the chosen language.
      const resolved = names.resolvedOptions().locale.toLowerCase().split('-')[0];
      const accepted: Record<string, string[]> = { no: ['no', 'nb', 'nn'], prs: ['prs', 'fa'], tl: ['tl', 'fil'] };
      if (!(accepted[language] ?? [language]).includes(resolved)) {
        names = new Intl.DisplayNames(['en'], { type: 'region' });
      }
    } catch { names = null; }
    return [
      ...countryCodes().map(code => ({ code, name: names?.of(code) ?? code })),
      ...EXTRA_COUNTRIES.map(c => ({ code: c.code, name: t(c.nameKey) })),
    ].sort((a, b) => a.name.localeCompare(b.name, language));
  }, [language, t]);
  const countryName = (code: string) => countries.find(c => c.code === code)?.name ?? code;
  // Ranking: most players first (501 France vs 502 Spain -> Spain on
  // top), then points. Until the games + shared backend exist this is
  // this player's own entry; the sort is the real rule.
  // Records are per game: Sirat points are its own recordPoints
  // (1 per new checkpoint, +300 once at 100), players = people who
  // played it for this country (local player until a backend exists).
  const rankingFor = (best: number, recordPoints: number) => shop.country
    ? [{ code: shop.country, players: best > 0 ? 1 : 0, points: recordPoints }]
      .sort((a, b) => b.players - a.players || b.points - a.points).slice(0, 50)
    : [];
  const ranking = rankingFor(shop.sirat.best, shop.sirat.recordPoints);
  const scalesRanking = rankingFor(shop.scales.best, shop.scales.recordPoints);
  const graveRanking = rankingFor(shop.grave.best, shop.grave.recordPoints);
  const pageItems = SHOP_ITEMS.slice(shopPage * 6, shopPage * 6 + 6);
  // Gallery (Iman, 2026-12-31): one square per game window. A
  // game's end video unlocks forever once that game is finished
  // (checkpoint 100 reached); unfinished/future games stay a
  // blurry grey square with a clear lock. Clicking an unlocked
  // square replays that game's checkpoint-100 video.
  const galleryGames = [
    {
      nameKey: 'game.sirat.name', videoKey: 'game.sirat.video',
      video: '/video/sirat-100.mp4',
      unlocked: shop.sirat.best >= 100 || shop.sirat.bonus100 || shop.sirat.video100Seen,
      icon: <FootballIcon />,
      className: 'bg-gradient-to-b from-sky-200 to-amber-100 text-neutral-900',
    },
    {
      nameKey: 'game.scales.name', videoKey: 'game.scales.video',
      video: '/video/scales-100.mp4',
      unlocked: shop.scales.best >= 100 || shop.scales.bonus100 || shop.scales.video100Seen,
      icon: <ScalesIcon />,
      className: 'bg-gradient-to-b from-sky-200 to-amber-100 text-neutral-900',
    },
    {
      nameKey: 'game.grave.name', videoKey: 'game.grave.video',
      video: '/video/grave-100.mp4',
      unlocked: shop.grave.best >= 100 || shop.grave.bonus100 || shop.grave.video100Seen,
      icon: <GraveIcon />,
      className: 'bg-gradient-to-b from-neutral-700 to-neutral-950 text-white',
    },
  ];
  const galleryPlaying = galleryVideo !== null ? galleryGames[galleryVideo] : null;

  return (
    <div className="absolute inset-0 z-40 pointer-events-none select-none">
      {/* Points, white rectangle between the clouds */}
      <div className="absolute left-1/2 top-[max(8.75rem,7.5%)] lg:top-[7.5%] -translate-x-1/2 rounded-md border-2 border-black/70 bg-white px-4 py-1 text-base font-black text-black shadow sm:text-xl">
        {fmt.format(shop.points)} {t('game.pts')}
      </div>
      {/* Title (green-marked area), easy/hard mode under it. Hard is
          the same games at double speed with double jump allowed. */}
      <div className="absolute left-1/2 top-[max(11.5rem,15%)] lg:top-[15%] flex w-[min(92vw,44rem)] -translate-x-1/2 flex-col items-center gap-1.5 sm:gap-2">
        <h1 className="text-center text-3xl font-black uppercase tracking-wide text-yellow-300 drop-shadow-[0_3px_0_rgba(0,0,0,0.65)] sm:text-5xl lg:text-6xl"
          style={{ fontFamily: 'ui-monospace, monospace' }}>
          {t('game.title')}
        </h1>
        <div className="relative">
          {/* Gallery: video-player icon left of easy/hard with space
              between them; absolute, so the mode toggle does not move. */}
          <button type="button" aria-label={t('game.gallery')}
            onClick={() => { setGalleryVideo(null); setShowGallery(true); }}
            className="pointer-events-auto absolute right-[calc(100%+0.75rem)] top-0 flex w-14 flex-col items-center gap-0.5 text-white cursor-pointer sm:right-[calc(100%+1.25rem)] sm:w-16">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 bg-black/55 shadow sm:h-11 sm:w-11">
              <MonitorPlay className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
            </span>
            <span className="text-xs font-black lowercase leading-none drop-shadow-[0_2px_0_rgba(0,0,0,0.7)] sm:text-sm">{t('game.gallery')}</span>
          </button>
        <div className="pointer-events-auto flex overflow-hidden rounded-full border-2 border-white/80 bg-black/45 shadow" role="group" aria-label={t('game.mode.easy')}>
          {(['easy', 'hard'] as GameMode[]).map(m => (
            <button key={m} type="button" aria-pressed={shop.mode === m}
              onClick={() => setGameMode(m)}
              className={`min-h-10 px-4 py-1.5 text-sm font-black lowercase cursor-pointer sm:min-h-11 sm:px-6 sm:text-lg ${shop.mode === m
                ? m === 'hard' ? 'bg-red-600 text-white' : 'bg-emerald-500 text-white'
                : 'text-white/85 hover:bg-white/15'}`}>
              {t(`game.mode.${m}`)}
            </button>
          ))}
        </div>
        </div>
        {GAME_TEST_MODE && (
          <span className="rounded-full bg-black/55 px-3 py-0.5 text-xs font-bold text-amber-200 sm:text-sm">
            {t('game.test.mode')}
          </span>
        )}
      </div>
      {/* 8 equal game windows: 4 on top, 4 under, same size/height and
          the same distances between them and to the trees. */}
      <div className="absolute bottom-[15%] left-[16%] right-[16%] top-[max(18.5rem,31%)] sm:left-[13%] sm:right-[13%] lg:top-[31%] grid grid-cols-4 grid-rows-2 gap-[2.2%]">
        {Array.from({ length: 8 }, (_, i) => i === 2 ? (
          <button key={i} type="button" aria-label={t('game.grave.name')}
            onClick={() => setShowGrave(true)}
            className="pointer-events-auto relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-4 border-white/80 bg-gradient-to-b from-neutral-700 to-neutral-950 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)] cursor-pointer">
            <GraveIcon />
            <span aria-hidden className="block h-0.5 w-4/5 bg-neutral-300" />
            <span className="text-sm font-black text-white sm:text-lg">{t('game.grave.name')}</span>
            {shop.grave.best > 0 && (
              <span className="text-xs font-bold text-neutral-300">
                {t('game.sirat.best')}: {fmt.format(shop.grave.best)}
              </span>
            )}
          </button>
        ) : i === 1 ? (
          <button key={i} type="button" aria-label={t('game.scales.name')}
            onClick={() => setShowScales(true)}
            className="pointer-events-auto relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-4 border-white/80 bg-gradient-to-b from-sky-200 to-amber-100 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)] cursor-pointer">
            <ScalesIcon />
            <span aria-hidden className="block h-0.5 w-4/5 bg-neutral-800" />
            <span className="text-sm font-black text-neutral-900 sm:text-lg">{t('game.scales.name')}</span>
            {shop.scales.best > 0 && (
              <span className="text-xs font-bold text-neutral-700">
                {t('game.sirat.best')}: {fmt.format(shop.scales.best)}
              </span>
            )}
          </button>
        ) : i === 0 ? (
          <button key={i} type="button" aria-label={t('game.sirat.name')}
            onClick={() => setShowSirat(true)}
            className="pointer-events-auto relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-4 border-white/80 bg-gradient-to-b from-sky-200 to-amber-100 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)] cursor-pointer">
            <FootballIcon />
            <span aria-hidden className="block h-0.5 w-4/5 bg-neutral-800" />
            <span className="text-sm font-black text-neutral-900 sm:text-lg">{t('game.sirat.name')}</span>
            {shop.sirat.best > 0 && (
              <span className="text-xs font-bold text-neutral-700">
                {t('game.sirat.best')}: {fmt.format(shop.sirat.best)}
              </span>
            )}
          </button>
        ) : (
          <div key={i} aria-label={`${t('game.window')} ${fmt.format(i + 1)}`}
            className="pointer-events-auto flex items-center justify-center rounded-xl border-4 border-white/80 bg-black/30 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)]">
            <Gamepad2 className="h-8 w-8 text-white/50 sm:h-12 sm:w-12" aria-hidden />
          </div>
        ))}
      </div>
      {/* Store (orange, bottom-left) */}
      <button type="button" onClick={() => { setShopPage(0); setShowShop(true); }}
        className="pointer-events-auto absolute bottom-[20%] left-[2.5%] flex w-[10%] min-w-11 sm:w-[9%] flex-col items-center gap-1 text-white cursor-pointer">
        <span className="flex aspect-square w-full items-center justify-center rounded-xl border-4 border-white/80 bg-amber-600/90 shadow">
          <Store className="h-1/2 w-1/2" aria-hidden />
        </span>
        <span className="text-sm font-black lowercase drop-shadow-[0_2px_0_rgba(0,0,0,0.7)] sm:text-lg">{t('game.store')}</span>
      </button>
      {/* Trophy / records (yellow, bottom-right) */}
      <button type="button" onClick={() => setShowRecords(true)}
        className="pointer-events-auto absolute bottom-[20%] right-[2.5%] flex w-[10%] min-w-11 sm:w-[9%] flex-col items-center gap-1 text-white cursor-pointer">
        <span className="flex aspect-square w-full items-center justify-center rounded-xl border-4 border-white/80 bg-yellow-500/90 shadow">
          <Trophy className="h-1/2 w-1/2" aria-hidden />
        </span>
        <span className="text-sm font-black lowercase drop-shadow-[0_2px_0_rgba(0,0,0,0.7)] sm:text-lg">{t('game.records')}</span>
      </button>

      {/* Gallery: 8 squares, 4 on top and 4 under. Locked squares
          are blurry grey with a clear lock; finishing a game puts
          its symbol on its square and clicking it replays the
          video that played at the end of that game. */}
      <Dialog open={showGallery} onOpenChange={(open) => { setShowGallery(open); if (!open) setGalleryVideo(null); }}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl max-h-[92dvh] overflow-y-auto bg-neutral-900 p-4 gap-3 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black capitalize">
              {galleryPlaying ? t(galleryPlaying.nameKey) : t('game.gallery')}
            </DialogTitle>
          </DialogHeader>
          {galleryPlaying ? (
            <div className="flex flex-col items-center gap-3">
              <video
                key={galleryPlaying.video}
                src={galleryPlaying.video}
                autoPlay
                controls
                playsInline
                aria-label={t(galleryPlaying.videoKey)}
                className="max-h-[70dvh] w-full rounded-lg bg-black"
              />
              <button type="button" onClick={() => setGalleryVideo(null)}
                className="flex min-h-11 items-center gap-1 rounded-lg border border-white/30 bg-white/5 px-4 py-2 text-base font-bold capitalize cursor-pointer hover:bg-white/15">
                <ChevronLeft className="h-5 w-5" aria-hidden />
                {t('game.gallery')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 grid-rows-2 gap-2 sm:gap-3">
              {Array.from({ length: 8 }, (_, i) => {
                const game = galleryGames[i];
                return game?.unlocked ? (
                  <button key={i} type="button" aria-label={t(game.nameKey)}
                    onClick={() => setGalleryVideo(i)}
                    className={`relative flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-4 border-white/80 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)] cursor-pointer ${game.className}`}>
                    {game.icon}
                    <span className="text-xs font-black sm:text-base">{t(game.nameKey)}</span>
                    <span className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
                      <Play className="h-4 w-4" aria-hidden />
                    </span>
                  </button>
                ) : (
                  <button key={i} type="button" disabled aria-label={t('game.gallery.locked')}
                    className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl border-4 border-white/50 bg-neutral-500 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.35)] cursor-not-allowed disabled:opacity-100">
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-neutral-300 via-neutral-500 to-neutral-700 blur-[3px]" />
                    <Gamepad2 aria-hidden className="absolute h-14 w-14 text-neutral-200/70 blur-[3px] sm:h-20 sm:w-20" />
                    <Lock aria-hidden className="relative h-10 w-10 text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.8)] sm:h-14 sm:w-14" />
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Shop: page 1 styles, page 2 patterns+colours, 3 items on
          top and 3 under on both pages, equal size. */}
      <Dialog open={showShop} onOpenChange={setShowShop}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl max-h-[92dvh] overflow-y-auto bg-neutral-900 p-4 gap-3 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black">
              {t('game.store')} · {fmt.format(shop.points)} {t('game.pts')}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 grid-rows-2 gap-3">
            {pageItems.map(item => {
              const Icon = CATEGORY_ICON[item.category];
              const owned = shop.owned.includes(item.id);
              const afford = shop.points >= item.price;
              return (
                <button key={item.id} type="button" disabled={owned}
                  aria-label={t(`game.shop.${item.id}`)}
                  onClick={() => { if (afford) buyShopItem(item.id); }}
                  className={`relative flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border-2 px-2 py-3 text-center ${owned
                    ? 'border-emerald-400 bg-emerald-400/15 cursor-default'
                    : afford ? 'border-white/40 bg-white/5 hover:bg-white/15 cursor-pointer'
                    : 'border-white/20 bg-white/5 opacity-60 cursor-not-allowed'}`}>
                  {owned && (
                    <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <Check className="h-5 w-5" aria-hidden />
                    </span>
                  )}
                  <span className="relative">
                    <Icon className="h-12 w-12 sm:h-16 sm:w-16" aria-hidden />
                    {item.kind === 'patterns' && <Palette className="absolute -bottom-2 -right-3 h-6 w-6 text-amber-300" aria-hidden />}
                  </span>
                  <span className="text-sm font-bold leading-tight sm:text-base">
                    {t(`game.shop.${item.id}`)}: {item.price === 0 ? t('game.shop.free') : `${fmt.format(item.price)} ${t('game.pts')}`}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-4">
            <button type="button" aria-label={t('game.shop.prev')} disabled={shopPage === 0}
              onClick={() => setShopPage(0)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-white/5 disabled:opacity-30 cursor-pointer">
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
            <span className="text-base font-bold">{t('game.shop.page')} {fmt.format(shopPage + 1)}/{fmt.format(2)}</span>
            <button type="button" aria-label={t('game.shop.next')} disabled={shopPage === 1}
              onClick={() => setShopPage(1)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-white/5 disabled:opacity-30 cursor-pointer">
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Records: choose your country first, then top 50 countries. */}
      <Dialog open={showRecords} onOpenChange={setShowRecords}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-lg max-h-[92dvh] overflow-y-auto bg-neutral-900 p-4 gap-3 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black">🏆 {t('game.records')}</DialogTitle>
          </DialogHeader>
          {!shop.country || changingCountry ? (
            <div className="space-y-3">
              <p className="text-center text-base font-semibold">{t('game.records.choose')}</p>
              <div className="grid max-h-[55dvh] grid-cols-2 gap-2 overflow-y-auto pr-1">
                {countries.map(c => (
                  <button key={c.code} type="button"
                    onClick={() => { setRepresentedCountry(c.code); setChangingCountry(false); }}
                    className={`min-h-11 rounded-lg border px-2 py-2 text-left text-sm font-medium cursor-pointer ${shop.country === c.code
                      ? 'border-emerald-300 bg-emerald-300/15' : 'border-white/30 bg-white/5 hover:bg-white/15'}`}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-center text-base font-black">{t('game.sirat.name')}</p>
              <div className="overflow-hidden rounded-xl border border-white/25">
                {ranking.map((r, i) => (
                  <div key={r.code} className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-3 py-2.5 text-base last:border-b-0">
                    <span className="w-10 font-black">{fmt.format(i + 1)}.</span>
                    <span className="min-w-0 flex-1 truncate font-bold">{countryName(r.code)}</span>
                    <span className="font-semibold">| {fmt.format(r.points)} {t('game.pts')} |</span>
                    <span>{fmt.format(r.players)} {t('game.records.players')}</span>
                  </div>
                ))}
              </div>
              <p className="text-center text-base font-black">{t('game.scales.name')}</p>
              <div className="overflow-hidden rounded-xl border border-white/25">
                {scalesRanking.map((r, i) => (
                  <div key={r.code} className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-3 py-2.5 text-base last:border-b-0">
                    <span className="w-10 font-black">{fmt.format(i + 1)}.</span>
                    <span className="min-w-0 flex-1 truncate font-bold">{countryName(r.code)}</span>
                    <span className="font-semibold">| {fmt.format(r.points)} {t('game.pts')} |</span>
                    <span>{fmt.format(r.players)} {t('game.records.players')}</span>
                  </div>
                ))}
              </div>

              <p className="text-center text-base font-black">{t('game.grave.name')}</p>
              <div className="overflow-hidden rounded-xl border border-white/25">
                {graveRanking.map((r, i) => (
                  <div key={r.code} className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-3 py-2.5 text-base last:border-b-0">
                    <span className="w-10 font-black">{fmt.format(i + 1)}.</span>
                    <span className="min-w-0 flex-1 truncate font-bold">{countryName(r.code)}</span>
                    <span className="font-semibold">| {fmt.format(r.points)} {t('game.pts')} |</span>
                    <span>{fmt.format(r.players)} {t('game.records.players')}</span>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setChangingCountry(true)}
                className="min-h-11 w-full rounded-lg border border-white/30 bg-white/5 px-3 py-2 text-sm font-medium cursor-pointer hover:bg-white/15">
                {t('game.records.change')}: {countryName(shop.country)}
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sirat, game 1. Closing it auto-pauses; a death popup is
          still there when you come back. */}
      <Dialog open={showSirat} onOpenChange={setShowSirat}>
        <DialogContent className="w-[calc(100vw-0.5rem)] max-w-[110rem] max-h-[97dvh] overflow-y-auto bg-neutral-900 p-2 sm:p-3 gap-2 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black">{t('game.sirat.name')} · {t(`game.mode.${shop.mode}`)}</DialogTitle>
          </DialogHeader>
          {showSirat && (
            <SiratGame
              mode={shop.mode}
              onClose={() => setShowSirat(false)}
              onMainPage={() => { setShowSirat(false); onMainPage(); }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Scales, game 2. Same window size as Sirat. Closing it
          auto-pauses; a death popup is still there when you return. */}
      <Dialog open={showScales} onOpenChange={setShowScales}>
        <DialogContent className="w-[calc(100vw-0.5rem)] max-w-[110rem] max-h-[97dvh] overflow-y-auto bg-neutral-900 p-2 sm:p-3 gap-2 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black">{t('game.scales.name')} · {t(`game.mode.${shop.mode}`)}</DialogTitle>
          </DialogHeader>
          {showScales && (
            <ScalesGame
              mode={shop.mode}
              onClose={() => setShowScales(false)}
              onMainPage={() => { setShowScales(false); onMainPage(); }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Grave, game 3. Same window size as Sirat/Scales. Closing it
          auto-pauses; a death popup is still there when you return. */}
      <Dialog open={showGrave} onOpenChange={setShowGrave}>
        <DialogContent className="w-[calc(100vw-0.5rem)] max-w-[110rem] max-h-[97dvh] overflow-y-auto bg-neutral-900 p-2 sm:p-3 gap-2 text-white border-white/20"
          onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-black">{t('game.grave.name')} · {t(`game.mode.${shop.mode}`)}</DialogTitle>
          </DialogHeader>
          {showGrave && (
            <GraveGame
              mode={shop.mode}
              onClose={() => setShowGrave(false)}
              onMainPage={() => { setShowGrave(false); onMainPage(); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
