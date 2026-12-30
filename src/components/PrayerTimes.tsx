import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from '@/contexts/TranslationContext';
import { Clock, MapPin } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface PrayerTimesProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AladhanTimings {
  Fajr: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

interface Place {
  lat: number;
  lon: number;
  label: string;
  countryCode: string; // ISO 3166-1 alpha-2, '' when unknown
  source: 'gps' | 'ip' | 'manual';
}

// Aladhan calculation methods (ids verified against api.aladhan.com/v1/methods).
// Auto choice follows the convention mosques in that country/region use, so
// times land as close as possible to the nearest mosque's timetable without
// a literal mosque-timetable source. Belgium = the EMB / shared Belgian
// mosques calendar, Fajr 18° / Isha 18° (custom method 99), NOT MWL 18°/17°:
// Belgian mosque timetables (e.g. Brussels, Antwerp, Ghent on Mawaqit) show
// Isha ~2h after Maghrib in winter, matching 18°, and the EMB calendar is
// published as 18°/18°. Individual mosques still set their own timetable —
// some delay Fajr well past the 18° time — so a mosque can differ, Fajr
// especially; there is no authorised free API for a mosque's own timetable
// (Mawaqit's API requires a token and forbids third-party use).
const METHODS: { id: number; name: string; settings?: string }[] = [
  { id: 99, name: 'EMB / Belgian mosques (18°/18°)', settings: '18,null,18' },
  { id: 3, name: 'Muslim World League' },
  { id: 13, name: 'Diyanet (Turkey)' },
  { id: 12, name: 'UOIF (France)' },
  { id: 2, name: 'ISNA (North America)' },
  { id: 4, name: 'Umm Al-Qura (Makkah)' },
  { id: 5, name: 'Egyptian Authority' },
  { id: 1, name: 'Karachi' },
  { id: 21, name: 'Morocco' },
  { id: 19, name: 'Algeria' },
  { id: 18, name: 'Tunisia' },
  { id: 14, name: 'Russia' },
  { id: 20, name: 'Indonesia (Kemenag)' },
  { id: 17, name: 'Malaysia (JAKIM)' },
  { id: 15, name: 'Moonsighting Committee' },
];
const METHOD_BY_COUNTRY: Record<string, number> = {
  FR: 12, TR: 13, MA: 21, DZ: 19, TN: 18, EG: 5, SA: 4, YE: 4,
  PK: 1, IN: 1, BD: 1, AF: 1, ID: 20, MY: 17, SG: 11, BN: 11,
  RU: 14, IR: 7, IQ: 7, QA: 10, KW: 9, AE: 8, OM: 8, BH: 8,
  PT: 22, JO: 23, US: 2, CA: 2, MX: 2, BE: 99,
  // NL/DE/GB and the rest of Europe, plus everywhere else: MWL (3)
};
// Countries where mosques conventionally use the later Hanafi Asr.
const HANAFI_COUNTRIES = new Set(['TR', 'PK', 'IN', 'BD', 'AF', 'UZ', 'KZ', 'KG', 'TJ', 'TM', 'AZ']);
const methodName = (id: number) => METHODS.find(m => m.id === id)?.name ?? `Method ${id}`;

const PREFS_KEY = 'prayer-prefs-v1';
interface Prefs { place: Place | null; offsetMinutes: number }
const loadPrefs = (): Prefs => {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      place: v.place && typeof v.place.lat === 'number' && typeof v.place.lon === 'number' ? v.place : null,
      offsetMinutes: typeof v.offsetMinutes === 'number' && Number.isFinite(v.offsetMinutes)
        ? Math.round(v.offsetMinutes / 10) * 10 : 0,
    };
  } catch { return { place: null, offsetMinutes: 0 }; }
};

export const PrayerTimes = ({ isOpen, onClose }: PrayerTimesProps) => {
  const { t, language } = useTranslation();
  const [place, setPlace] = useState<Place | null>(() => loadPrefs().place);
  // Personal adjustment in 10-minute steps, applied to every prayer in
  // every room and persisted across refreshes (localStorage).
  const [offsetMinutes, setOffsetMinutes] = useState<number>(() => loadPrefs().offsetMinutes);
  const adjustOffset = (delta: number) => {
    setOffsetMinutes(prev => {
      const next = prev + delta;
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), offsetMinutes: next }));
      } catch { /* ignore */ }
      return next;
    });
  };
  // Re-read on open so the saved offset shows even if another room changed it.
  useEffect(() => { if (isOpen) setOffsetMinutes(loadPrefs().offsetMinutes); }, [isOpen]);
  const [cityInput, setCityInput] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [prayerTimings, setPrayerTimings] = useState<AladhanTimings | null>(null);
  const [loadingPrayers, setLoadingPrayers] = useState(false);
  const [status, setStatus] = useState('');
  const locatedRef = useRef(false);

  // Always automatic: nearest-mosque-region convention for the place.
  const method = place ? METHOD_BY_COUNTRY[place.countryCode] ?? 3 : 3;
  const school = place && HANAFI_COUNTRIES.has(place.countryCode) ? 1 : 0;

  const fetchTimings = useCallback((p: Place, m: number, s: number) => {
    setLoadingPrayers(true);
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Precise coordinates + local timezone + angle-based high-latitude rule
    // (matters for Fajr/Isha in northern-European summers).
    const settings = METHODS.find(x => x.id === m)?.settings;
    const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${today.getFullYear()}`
      + `?latitude=${p.lat}&longitude=${p.lon}&method=${m}&school=${s}`
      + (settings ? `&methodSettings=${settings}` : '')
      + `&latitudeAdjustmentMethod=3&timezonestring=${encodeURIComponent(tz)}`;
    fetch(url)
      .then(res => res.json())
      .then(data => {
        if (data.code === 200 && data.data?.timings) setPrayerTimings(data.data.timings);
      })
      .catch(() => { /* keep previous timings */ })
      .finally(() => setLoadingPrayers(false));
  }, []);

  const applyPlace = useCallback((p: Place, persist: boolean) => {
    setPlace(p);
    if (persist) {
      try {
        const prefs = loadPrefs();
        localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, place: p.source === 'manual' ? p : prefs.place }));
      } catch { /* ignore */ }
    }
    fetchTimings(p, METHOD_BY_COUNTRY[p.countryCode] ?? 3,
      HANAFI_COUNTRIES.has(p.countryCode) ? 1 : 0);
  }, [fetchTimings]);

  // Locate once per open: precise GPS (with permission) -> IP approximation.
  useEffect(() => {
    if (!isOpen || locatedRef.current) return;
    locatedRef.current = true;
    if (place?.source === 'manual') { fetchTimings(place, method, school); return; }
    setStatus(t('prayers.getting.location'));
    const ipFallback = () => {
      fetch('https://ipapi.co/json/')
        .then(res => res.json())
        .then(d => {
          if (typeof d.latitude === 'number' && typeof d.longitude === 'number') {
            setStatus('');
            applyPlace({
              lat: d.latitude, lon: d.longitude,
              label: [d.city, d.country_name].filter(Boolean).join(', ') || `${d.latitude.toFixed(2)}°, ${d.longitude.toFixed(2)}°`,
              countryCode: (d.country_code || '').toUpperCase(), source: 'ip',
            }, false);
          } else setStatus(t('prayers.location.unavailable'));
        })
        .catch(() => setStatus(t('prayers.location.unavailable')));
    };
    if (!('geolocation' in navigator)) { ipFallback(); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude: lat, longitude: lon } = position.coords;
        fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=en`)
          .then(res => res.json())
          .then(data => {
            const a = data.address || {};
            const city = a.city || a.town || a.village || a.municipality || a.county || '';
            setStatus('');
            applyPlace({
              lat, lon,
              label: city ? `${city}, ${a.country || ''}`.replace(/, $/, '') : `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
              countryCode: (a.country_code || '').toUpperCase(), source: 'gps',
            }, false);
          })
          .catch(() => { setStatus(''); applyPlace({ lat, lon, label: `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`, countryCode: '', source: 'gps' }, false); });
      },
      () => ipFallback(),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  const searchCity = () => {
    const q = cityInput.trim();
    if (!q) return;
    setLoadingPrayers(true);
    fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&addressdetails=1`)
      .then(res => res.json())
      .then(data => {
        const hit = data?.[0];
        if (hit) {
          setStatus('');
          applyPlace({
            lat: Number(hit.lat), lon: Number(hit.lon),
            label: hit.display_name.split(',').slice(0, 2).join(','),
            countryCode: (hit.address?.country_code || '').toUpperCase(), source: 'manual',
          }, true);
        } else { setStatus(t('prayers.location.unavailable')); setLoadingPrayers(false); }
      })
      .catch(() => { setStatus(t('prayers.location.unavailable')); setLoadingPrayers(false); });
  };

  const parseTime = (timeStr: string): number => {
    const parts = timeStr.split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  };

  const formatMinutes = (mins: number) => {
    const wrapped = ((mins % 1440) + 1440) % 1440;
    return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
  };

  const prayers = prayerTimings
    ? (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map(name => {
        const timeMinutes = parseTime(prayerTimings[name]) + offsetMinutes;
        return { name, time: formatMinutes(timeMinutes), timeMinutes };
      })
    : ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(name => ({ name, time: '--:--', timeMinutes: 0 }));

  const nowMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();
  const prayersWithStatus = prayers.map((prayer, index) => {
    const passed = prayerTimings ? nowMinutes > prayer.timeMinutes : false;
    const nextIdx = prayers.findIndex(p => p.timeMinutes > nowMinutes);
    const isCurrent = prayerTimings ? (nextIdx === index) || (nextIdx === -1 && index === 0) : false;
    return { ...prayer, passed, current: !passed && isCurrent };
  });

  const getCurrentPrayer = () => prayersWithStatus.find(p => p.current)?.name ?? 'Isha';
  const getNextPrayer = () => {
    const currentIdx = prayersWithStatus.findIndex(p => p.current);
    return currentIdx + 1 < prayersWithStatus.length
      ? prayersWithStatus[currentIdx + 1]
      : { name: 'Fajr', time: prayerTimings ? formatMinutes(parseTime(prayerTimings.Fajr) + offsetMinutes) : '--:--' };
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-sm max-h-[95dvh] overflow-x-hidden overflow-y-auto p-4 gap-2">
        <DialogHeader>
          <DialogTitle className="text-center text-base font-bold leading-tight">
            🕐 {t('prayers.title')}
          </DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-2">
          <Card className="p-2.5 bg-primary/5">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-primary shrink-0" />
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {place ? `${place.label} · ${place.lat.toFixed(3)}°, ${place.lon.toFixed(3)}°` : status}
                {place && place.source !== 'gps' && ` (${t(place.source === 'ip' ? 'prayers.source.ip' : 'prayers.source.manual')})`}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-primary shrink-0" />
              <span className="font-mono text-base leading-tight">
                {currentTime.toLocaleTimeString(language)}
              </span>
            </div>
            {place && (
              <div className="truncate text-[11px] leading-tight text-muted-foreground">
                {t('prayers.method')}: {methodName(method)} · Asr: {school === 1 ? 'Hanafi' : t('prayers.asr.standard')}
              </div>
            )}
          </Card>

          {prayerTimings && (
            <Card className="px-3 py-2 border-primary/50">
              <div className="text-center">
                <h3 className="text-xs font-semibold leading-tight text-primary">{t('prayers.current.time')}</h3>
                <p className="text-xl font-bold leading-tight">{getCurrentPrayer()}</p>
                <p className="text-xs leading-tight text-muted-foreground">
                  {t('prayers.next')}: {getNextPrayer().name} {t('prayers.at')} {getNextPrayer().time}
                </p>
              </div>
            </Card>
          )}

          {loadingPrayers && (
            <div className="text-center text-xs text-muted-foreground">{t('prayers.loading')}</div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold leading-tight">{t('prayers.today')}</h3>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => adjustOffset(-10)} aria-label="-10min"
                  className="flex h-6 w-6 items-center justify-center rounded-md border text-sm font-bold leading-none hover:bg-primary/10 cursor-pointer">
                  −
                </button>
                <span className="min-w-[3.25rem] text-center font-mono text-xs font-semibold tabular-nums">
                  {offsetMinutes === 0 ? '0' : `${offsetMinutes > 0 ? '+' : ''}${offsetMinutes}min`}
                </span>
                <button type="button" onClick={() => adjustOffset(10)} aria-label="+10min"
                  className="flex h-6 w-6 items-center justify-center rounded-md border text-sm font-bold leading-none hover:bg-primary/10 cursor-pointer">
                  +
                </button>
              </div>
            </div>
            {prayersWithStatus.map((prayer, index) => (
              <Card key={index} className={`px-3 py-1.5 ${prayer.current ? 'border-primary bg-primary/5' : ''}`}>
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium leading-tight">{prayer.name}</span>
                    {prayer.current && (
                      <Badge variant="default" className="text-xs">{t('prayers.current.badge')}</Badge>
                    )}
                    {prayer.passed && !prayer.current && (
                      <Badge variant="secondary" className="text-xs">{t('prayers.completed.badge')}</Badge>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">{prayer.time}</span>
                </div>
              </Card>
            ))}
          </div>

          {/* Manual city override; method/Asr stay automatic (nearest mosque region) */}
          <div className="flex gap-1.5">
            <input value={cityInput} onChange={e => setCityInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') searchCity(); }}
              placeholder={t('prayers.city.placeholder')} aria-label={t('prayers.city.placeholder')}
              className="flex-1 min-w-0 rounded-md border bg-background px-2 py-1 text-xs" />
            <button type="button" onClick={searchCity}
              className="shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold hover:bg-primary/10 cursor-pointer">
              {t('prayers.city.search')}
            </button>
          </div>

          <div className="text-center text-[10px] leading-tight text-muted-foreground">
            {t('prayers.disclaimer')}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
