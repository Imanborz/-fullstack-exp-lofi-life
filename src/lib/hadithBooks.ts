import chaptersData from './hadithChapters.json';

export type HadithBookId = 'bukhari' | 'muslim' | 'nasai' | 'abudawud' | 'tirmidhi' | 'ibnmajah' | 'malik' | 'ahmed' | 'darimi';

export interface HadithChapter { n: number; ar: string; en: string; first: number; last: number }
export interface HadithBook {
  id: HadithBookId;
  name: string;
  arabicName: string;
  /** fawazahmed0 slug, or null when that API has no such book */
  slug: string | null;
  /** site language -> official edition prefix available for this book */
  editions: Record<string, string>;
  total: number;
  chapters: HadithChapter[];
  note?: 'partial' | 'arabicOnly';
}

// Official translations only. Edition availability verified 2026-12-29
// against fawazahmed0/hadith-api editions.json:
//  bukhari/muslim: bn en fr id ru ta tr ur
//  abudawud:       bn en fr id ru tr ur   (no Tamil)
//  ibnmajah/malik/nasai: bn en fr id tr ur (no Russian/Tamil)
//  tirmidhi:       bn en id tr ur         (no French/Russian/Tamil)
//  ahmed/darimi:   not in fawazahmed0 at all -> AhmedBaset/hadith-json
//                  (scraped from sunnah.com): Ahmad English+Aarabic but
//                  PARTIAL (1,374 hadiths, chapters 8-30 missing on
//                  sunnah.com); Darimi Arabic only (no English exists
//                  on sunnah.com).
const E = (langs: string[]) => Object.fromEntries(langs.map(l => [l, { bn: 'ben', en: 'eng', fr: 'fra', id: 'ind', ru: 'rus', ta: 'tam', tr: 'tur', ur: 'urd' }[l]!]));

const data = chaptersData as Record<string, { total: number; chapters: HadithChapter[] }>;
const mk = (id: HadithBookId, name: string, arabicName: string, slug: string | null, editions: Record<string, string>, note?: HadithBook['note']): HadithBook => ({
  id, name, arabicName, slug, editions, total: data[id].total, chapters: data[id].chapters, note,
});

export const HADITH_BOOKS: HadithBook[] = [
  mk('bukhari', 'Sahih al-Bukhari', 'صحيح البخاري', 'bukhari', E(['bn', 'en', 'fr', 'id', 'ru', 'ta', 'tr', 'ur'])),
  mk('muslim', 'Sahih Muslim', 'صحيح مسلم', 'muslim', E(['bn', 'en', 'fr', 'id', 'ru', 'ta', 'tr', 'ur'])),
  mk('nasai', "Sunan an-Nasa'i", 'سنن النسائي', 'nasai', E(['bn', 'en', 'fr', 'id', 'tr', 'ur'])),
  mk('abudawud', 'Sunan Abi Dawud', 'سنن أبي داود', 'abudawud', E(['bn', 'en', 'fr', 'id', 'ru', 'tr', 'ur'])),
  mk('tirmidhi', 'Jami at-Tirmidhi', 'جامع الترمذي', 'tirmidhi', E(['bn', 'en', 'id', 'tr', 'ur'])),
  mk('ibnmajah', 'Sunan Ibn Majah', 'سنن ابن ماجه', 'ibnmajah', E(['bn', 'en', 'fr', 'id', 'tr', 'ur'])),
  mk('malik', 'Muwatta Malik', 'موطأ مالك', 'malik', E(['bn', 'en', 'fr', 'id', 'tr', 'ur'])),
  mk('ahmed', 'Musnad Ahmad', 'مسند أحمد', null, E(['en']), 'partial'),
  mk('darimi', 'Sunan ad-Darimi', 'سنن الدارمي', null, {}, 'arabicOnly'),
];

export const hadithBook = (id: HadithBookId) => HADITH_BOOKS.find(b => b.id === id)!;

export const chapterFor = (book: HadithBook, num: number) =>
  book.chapters.find(c => num >= c.first && num <= c.last) ?? book.chapters[book.chapters.length - 1];

// ---- reading position + favourites (persist across rooms/refresh) ----
const posKey = (id: string) => `hadith-position-${id}-v1`;
export const loadHadithPosition = (id: string): number | null => {
  try {
    const v = JSON.parse(localStorage.getItem(posKey(id)) || 'null');
    return v && Number.isFinite(v.num) && v.num >= 1 ? v.num : null;
  } catch { return null; }
};
export const saveHadithPosition = (id: string, num: number) => {
  try { localStorage.setItem(posKey(id), JSON.stringify({ num })); } catch { /* ignore */ }
};

export interface HadithFavourite { book: HadithBookId; num: number }
const FAV_KEY = 'hadith-favourites-v1';
export const loadHadithFavourites = (): HadithFavourite[] => {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    return Array.isArray(v) ? v.filter(f => f && typeof f.book === 'string' && Number.isFinite(f.num)) : [];
  } catch { return []; }
};
export const saveHadithFavourites = (favs: HadithFavourite[]) => {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch { /* ignore */ }
};
