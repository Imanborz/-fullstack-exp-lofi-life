import chaptersData from './hadithChapters.json';

export type HadithBookId =
  | 'bukhari' | 'muslim' | 'nasai' | 'abudawud' | 'tirmidhi' | 'ibnmajah' | 'malik' | 'ahmed' | 'darimi'
  | 'ibnkhuzayma' | 'ibnhibban' | 'hakim' | 'abdurrazzaq' | 'ibnabishayba' | 'daraqutni' | 'bayhaqi' | 'nasaikubra' | 'adab' | 'shamail'
  | 'nawawi' | 'riyad' | 'mishkat' | 'bulugh' | 'forties' | 'hisn' | 'virtues';

export type BookCategory = 'nine' | 'primary' | 'selections';
export type Authenticity = 'sahihOnly' | 'mixed' | 'selection';

export interface HadithChapter { n: number; ar: string; en: string; first: number; last: number }
export interface HadithBook {
  id: HadithBookId;
  name: string;
  arabicName: string;
  category: BookCategory;
  authenticity: Authenticity;
  /** fawazahmed0 slug, or null */
  slug: string | null;
  /** AhmedBaset/hadith-json by_chapter path prefix, or null */
  ahmedPath: string | null;
  editions: Record<string, string>;
  total: number;
  chapters: HadithChapter[];
  note?: 'partial' | 'arabicOnly' | 'unavailable';
  widgetId: string;
  coverName: string;
  colour: string;
}

export const HADITH_DISCLAIMER = "All collections on this site are Sunni. Only Sahih al-Bukhari and Sahih Muslim contain sahih hadith only. The other collections contain a mix of sahih, hasan, and da'if hadith. Please check the grading of each hadith before acting upon it.";
export const AUTHENTICITY_LABEL: Record<Authenticity, string> = {
  sahihOnly: 'Sahih only',
  mixed: "Mixed: Sahih, Hasan & Da'if",
  selection: 'Selection from earlier collections',
};

// Data coverage verified 2026-12-29:
// fawazahmed0/hadith-api: bukhari, muslim, nasai, abudawud, tirmidhi,
//   ibnmajah, malik, nawawi (+ qudsi/dehlawi inside Collections of Forty),
//   with per-hadith grades for the Sunan/Muwatta (empty for Bukhari/
//   Muslim/Nawawi). Official translations only, per-book editions below.
// AhmedBaset/hadith-json v1.2.0 (sunnah.com scrape, Arabic+English, NO
//   grading data): ahmed (partial 1,374), darimi (Arabic only), adab,
//   shamail, riyad, mishkat, bulugh.
// NOT in either free source (reader says so honestly, no fabricated
//   text): ibnkhuzayma, ibnhibban, hakim, abdurrazzaq, ibnabishayba,
//   daraqutni, bayhaqi, nasaikubra, hisn, virtues.
const E = (langs: string[]) => Object.fromEntries(langs.map(l => [l, { bn: 'ben', en: 'eng', fr: 'fra', id: 'ind', ru: 'rus', ta: 'tam', tr: 'tur', ur: 'urd' }[l]!]));
const data = chaptersData as Record<string, { total: number; chapters: HadithChapter[] }>;

type Mk = [HadithBookId, string, string, BookCategory, string | null, string | null, Record<string, string>, string, string, HadithBook['note']?];
const mk = ([id, name, arabicName, category, slug, ahmedPath, editions, coverName, colour, note]: Mk): HadithBook => ({
  id, name, arabicName, category, slug, ahmedPath, editions, coverName, colour, note,
  authenticity: id === 'bukhari' || id === 'muslim' ? 'sahihOnly' : category === 'selections' ? 'selection' : 'mixed',
  total: data[id]?.total ?? 0,
  chapters: data[id]?.chapters ?? [],
  widgetId: `${id}Book`,
});

export const HADITH_BOOKS: HadithBook[] = [
  mk(['bukhari', 'Sahih al-Bukhari', 'صحيح البخاري', 'nine', 'bukhari', 'the_9_books/bukhari', E(['bn', 'en', 'fr', 'id', 'ru', 'ta', 'tr', 'ur']), 'البخاري', '#166534']),
  mk(['muslim', 'Sahih Muslim', 'صحيح مسلم', 'nine', 'muslim', 'the_9_books/muslim', E(['bn', 'en', 'fr', 'id', 'ru', 'ta', 'tr', 'ur']), 'مسلم', '#1e40af']),
  mk(['nasai', "Sunan an-Nasa'i", 'سنن النسائي', 'nine', 'nasai', 'the_9_books/nasai', E(['bn', 'en', 'fr', 'id', 'tr', 'ur']), 'النسائي', '#0f766e']),
  mk(['abudawud', 'Sunan Abi Dawud', 'سنن أبي داود', 'nine', 'abudawud', 'the_9_books/abudawud', E(['bn', 'en', 'fr', 'id', 'ru', 'tr', 'ur']), 'أبو داود', '#7c2d12']),
  mk(['tirmidhi', 'Jami at-Tirmidhi', 'جامع الترمذي', 'nine', 'tirmidhi', 'the_9_books/tirmidhi', E(['bn', 'en', 'id', 'tr', 'ur']), 'الترمذي', '#581c87']),
  mk(['ibnmajah', 'Sunan Ibn Majah', 'سنن ابن ماجه', 'nine', 'ibnmajah', 'the_9_books/ibnmajah', E(['bn', 'en', 'fr', 'id', 'tr', 'ur']), 'ابن ماجه', '#831843']),
  mk(['malik', 'Muwatta Malik', 'موطأ مالك', 'nine', 'malik', 'the_9_books/malik', E(['bn', 'en', 'fr', 'id', 'tr', 'ur']), 'الموطأ', '#713f12']),
  mk(['ahmed', 'Musnad Ahmad', 'مسند أحمد', 'nine', null, 'the_9_books/ahmed', E(['en']), 'المسند', '#164e63', 'partial']),
  mk(['darimi', 'Sunan ad-Darimi', 'سنن الدارمي', 'nine', null, 'the_9_books/darimi', {}, 'الدارمي', '#3f3f46', 'arabicOnly']),
  mk(['ibnkhuzayma', 'Sahih Ibn Khuzayma', 'صحيح ابن خزيمة', 'primary', null, null, {}, 'ابن خزيمة', '#14532d', 'unavailable']),
  mk(['ibnhibban', 'Sahih Ibn Hibban', 'صحيح ابن حبان', 'primary', null, null, {}, 'ابن حبان', '#365314', 'unavailable']),
  mk(['hakim', 'Mustadrak al-Hakim', 'مستدرك الحاكم', 'primary', null, null, {}, 'المستدرك', '#713f12', 'unavailable']),
  mk(['abdurrazzaq', "Musannaf Abd ar-Razzaq", 'مصنف عبد الرزاق', 'primary', null, null, {}, 'عبد الرزاق', '#7c2d12', 'unavailable']),
  mk(['ibnabishayba', 'Musannaf Ibn Abi Shayba', 'مصنف ابن أبي شيبة', 'primary', null, null, {}, 'ابن أبي شيبة', '#44403c', 'unavailable']),
  mk(['daraqutni', 'Sunan ad-Daraqutni', 'سنن الدارقطني', 'primary', null, null, {}, 'الدارقطني', '#134e4a', 'unavailable']),
  mk(['bayhaqi', "As-Sunan al-Kubra li al-Bayhaqi", 'السنن الكبرى للبيهقي', 'primary', null, null, {}, 'البيهقي', '#1e3a5f', 'unavailable']),
  mk(['nasaikubra', "Sunan an-Nasa'i al-Kubra", 'السنن الكبرى للنسائي', 'primary', null, null, {}, 'النسائي الكبرى', '#115e59', 'unavailable']),
  mk(['adab', 'Al-Adab al-Mufrad', 'الأدب المفرد', 'primary', null, 'other_books/aladab_almufrad', E(['en']), 'الأدب المفرد', '#9a3412']),
  mk(['shamail', "Ash-Shama'il al-Muhammadiyah", 'الشمائل المحمدية', 'primary', null, 'other_books/shamail_muhammadiyah', E(['en']), 'الشمائل', '#86198f']),
  mk(['nawawi', "An-Nawawi's 40 Hadith", 'الأربعون النووية', 'selections', 'nawawi', null, E(['bn', 'en', 'fr', 'tr']), 'الأربعون', '#166534']),
  mk(['riyad', 'Riyad as-Salihin', 'رياض الصالحين', 'selections', null, 'other_books/riyad_assalihin', E(['en']), 'رياض الصالحين', '#15803d']),
  mk(['mishkat', 'Mishkat al-Masabih', 'مشكاة المصابيح', 'selections', null, 'other_books/mishkat_almasabih', E(['en']), 'المشكاة', '#0e7490']),
  mk(['bulugh', 'Bulugh al-Maram', 'بلوغ المرام', 'selections', null, 'other_books/bulugh_almaram', E(['en']), 'بلوغ المرام', '#a16207']),
  mk(['forties', 'Collections of Forty', 'الأربعينات', 'selections', 'forties', null, E(['en', 'fr']), 'الأربعينات', '#4d7c0f']),
  mk(['hisn', 'Hisn al-Muslim', 'حصن المسلم', 'selections', null, null, {}, 'حصن المسلم', '#0369a1', 'unavailable']),
  mk(['virtues', "Special Virtues of the Qur'an's Chapters and Verses", 'الجامع المختصر لفضائل الآيات والسور', 'selections', null, null, {}, 'فضائل الآيات', '#6d28d9', 'unavailable']),
];

export const hadithBook = (id: HadithBookId) => HADITH_BOOKS.find(b => b.id === id)!;
export const chapterFor = (book: HadithBook, num: number) =>
  book.chapters.find(c => num >= c.first && num <= c.last) ?? book.chapters[book.chapters.length - 1] ?? { n: 0, ar: '', en: '', first: 1, last: book.total };

// ---- grading classification ----
export type GradeKind = 'sahih' | 'hasan' | 'daif' | 'mawdu' | 'unknown';
export const classifyGrade = (grade: string): GradeKind => {
  const g = grade.toLowerCase();
  if (/mawdu|fabricat/.test(g)) return 'mawdu';
  if (/da'?if|weak/.test(g)) return 'daif';
  if (/hasan/.test(g) && !/sahih/.test(g.replace(/hasan/g, ''))) return 'hasan';
  if (/sahih/.test(g)) return 'sahih';
  if (/hasan/.test(g)) return 'hasan';
  return 'unknown';
};

// ---- reading position + favourites ----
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
