// Shared prayer schedule for the clock alarm/movement: same automatic
// nearest-mosque-region method + personal +/-10min offset as PrayerTimes.
// Place: saved manual city if set, else IP approximation (cached a day).
// Never prompts for GPS from the clock.
export interface PrayerSlot { name: string; minutes: number }
const METHOD_BY_COUNTRY: Record<string, number> = {
  FR: 12, TR: 13, MA: 21, DZ: 19, TN: 18, EG: 5, SA: 4, YE: 4,
  PK: 1, IN: 1, BD: 1, AF: 1, ID: 20, MY: 17, SG: 11, BN: 11,
  RU: 14, IR: 7, IQ: 7, QA: 10, KW: 9, AE: 8, OM: 8, BH: 8,
  PT: 22, JO: 23, US: 2, CA: 2, MX: 2, BE: 99,
};
const HANAFI = new Set(['TR', 'PK', 'IN', 'BD', 'AF', 'UZ', 'KZ', 'KG', 'TJ', 'TM', 'AZ']);
interface Place { lat: number; lon: number; countryCode: string }

export const prayerOffsetMinutes = (): number => {
  try {
    const v = JSON.parse(localStorage.getItem('prayer-prefs-v1') || '{}');
    return typeof v.offsetMinutes === 'number' ? v.offsetMinutes : 0;
  } catch { return 0; }
};

const savedPlace = (): Place | null => {
  try {
    const v = JSON.parse(localStorage.getItem('prayer-prefs-v1') || '{}');
    if (v.place && typeof v.place.lat === 'number') return v.place;
    const auto = JSON.parse(localStorage.getItem('prayer-auto-place-v1') || 'null');
    if (auto && Date.now() - auto.at < 86400000) return auto.place;
  } catch { /* ignore */ }
  return null;
};

let cache: { day: string; slots: PrayerSlot[] } | null = null;
export const fetchTodayPrayers = async (): Promise<PrayerSlot[]> => {
  const now = new Date();
  const day = now.toDateString();
  if (cache?.day === day) return cache.slots;
  let place = savedPlace();
  if (!place) {
    const d = await (await fetch('https://ipapi.co/json/')).json();
    if (typeof d.latitude !== 'number') return [];
    place = { lat: d.latitude, lon: d.longitude, countryCode: (d.country_code || '').toUpperCase() };
    try { localStorage.setItem('prayer-auto-place-v1', JSON.stringify({ at: Date.now(), place })); } catch { /* ignore */ }
  }
  const method = METHOD_BY_COUNTRY[place.countryCode] ?? 3;
  const dd = String(now.getDate()).padStart(2, '0'), mm = String(now.getMonth() + 1).padStart(2, '0');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${now.getFullYear()}?latitude=${place.lat}&longitude=${place.lon}&method=${method}&school=${HANAFI.has(place.countryCode) ? 1 : 0}`
    + (method === 99 ? '&methodSettings=18,null,18' : '')
    + `&latitudeAdjustmentMethod=3&timezonestring=${encodeURIComponent(tz)}`;
  const data = await (await fetch(url)).json();
  const t = data?.data?.timings;
  if (!t) return [];
  const slots = (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map(name => {
    const [h, m] = String(t[name]).split(':').map(Number);
    return { name, minutes: ((h * 60 + m) % 1440 + 1440) % 1440 };
  });
  cache = { day, slots };
  return slots;
};
