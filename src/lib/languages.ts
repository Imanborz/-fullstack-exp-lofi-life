// Language catalog for UI + Qur'an verse translation.
// translationId = Quran.com API v4 translation resource id
// (verified against https://api.quran.com/api/v4/resources/translations).
// A language may belong to several continents (e.g. Spanish in Europe
// and the Americas); the picker lists it under each.

export type Continent = 'Europe' | 'Asia' | 'Africa' | 'Americas' | 'Oceania';

export const CONTINENTS: Continent[] = ['Europe', 'Asia', 'Africa', 'Americas', 'Oceania'];

export interface SiteLanguage {
  code: string;
  name: string; // English name
  nativeName: string;
  continents: Continent[];
  translationId: number; // Quran.com translation resource
  translator: string;
}

export const LANGUAGES: SiteLanguage[] = [
  // ---- Europe ----
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip', continents: ['Europe'], translationId: 89, translator: 'Sherif Ahmeti' },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski', continents: ['Europe'], translationId: 126, translator: 'Besim Korkut' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', continents: ['Europe'], translationId: 237, translator: 'Tzvetan Theophanov' },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', continents: ['Europe'], translationId: 26, translator: 'Czech translation' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', continents: ['Europe'], translationId: 144, translator: 'Sofian S. Siregar' },
  { code: 'en', name: 'English', nativeName: 'English', continents: ['Europe', 'Americas', 'Oceania'], translationId: 20, translator: 'Saheeh International' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', continents: ['Europe'], translationId: 30, translator: 'Finnish translation' },
  { code: 'fr', name: 'French', nativeName: 'Français', continents: ['Europe', 'Africa', 'Americas'], translationId: 31, translator: 'Muhammad Hamidullah' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', continents: ['Europe'], translationId: 27, translator: 'Frank Bubenheim & Nadeem' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', continents: ['Europe'], translationId: 153, translator: 'Hamza Roberto Piccardo' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', continents: ['Europe'], translationId: 41, translator: 'Norwegian translation' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', continents: ['Europe'], translationId: 42, translator: 'Józef Bielawski' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', continents: ['Europe', 'Americas', 'Africa'], translationId: 103, translator: 'Helmi Nasr' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', continents: ['Europe'], translationId: 44, translator: 'George Grigore' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', continents: ['Europe', 'Asia'], translationId: 45, translator: 'Elmir Kuliev' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', continents: ['Europe', 'Americas'], translationId: 83, translator: 'Sheikh Isa Garcia' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', continents: ['Europe'], translationId: 48, translator: 'Knut Bernström' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', continents: ['Europe', 'Asia'], translationId: 77, translator: 'Diyanet' },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', continents: ['Europe'], translationId: 217, translator: 'Dr. Mikhailo Yaqubovic' },
  { code: 'ce', name: 'Chechen', nativeName: 'Нохчийн', continents: ['Europe', 'Asia'], translationId: 106, translator: 'Magomed Magomedov' },
  { code: 'tt', name: 'Tatar', nativeName: 'Татарча', continents: ['Europe', 'Asia'], translationId: 53, translator: 'Tatar translation' },
  // Ingush: no verse-translation dataset on Quran.com; exact Ingush
  // word-by-word gloss (Quran Academy) + English verse fallback (id 20).
  { code: 'inh', name: 'Ingush', nativeName: 'ГӀалгӀай', continents: ['Europe', 'Asia'], translationId: 20, translator: 'Ingush word-by-word (Quran Academy)' },

  // ---- Asia ----
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', continents: ['Asia', 'Europe'], translationId: 75, translator: 'Alikhan Musayev' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', continents: ['Asia'], translationId: 213, translator: 'Dr. Abu Bakr Muhammad Zakaria' },
  { code: 'zh', name: 'Chinese (Mandarin)', nativeName: '中文（普通话）', continents: ['Asia'], translationId: 56, translator: 'Ma Jian' },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', continents: ['Asia'], translationId: 233, translator: 'Dar Al-Salam Center' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', continents: ['Asia'], translationId: 122, translator: 'Maulana Azizul Haque al-Umari' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', continents: ['Asia', 'Oceania'], translationId: 33, translator: 'Indonesian Islamic Affairs Ministry' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', continents: ['Asia'], translationId: 218, translator: 'Saeed Sato' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша', continents: ['Asia'], translationId: 222, translator: 'Khalifa Altay' },
  { code: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', continents: ['Asia'], translationId: 128, translator: 'Cambodian Muslim Community Development' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', continents: ['Asia'], translationId: 219, translator: 'Hamed Choi' },
  { code: 'ku', name: 'Kurdish', nativeName: 'Kurdî', continents: ['Asia'], translationId: 81, translator: 'Burhan Muhammad-Amin' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', continents: ['Asia', 'Oceania'], translationId: 39, translator: 'Abdullah Muhammad Basmeih' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', continents: ['Asia'], translationId: 108, translator: 'Ahl Al-Hadith Central Society of Nepal' },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', continents: ['Asia'], translationId: 118, translator: 'Zakaria Abulsalam' },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', continents: ['Asia'], translationId: 29, translator: 'Hussein Taji Kal Dari' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', continents: ['Asia'], translationId: 228, translator: 'Translation Pioneers Center' },
  { code: 'tl', name: 'Tagalog', nativeName: 'Tagalog', continents: ['Asia'], translationId: 211, translator: 'Dar Al-Salam Center' },
  { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ', continents: ['Asia'], translationId: 139, translator: 'Khawaja Mirof & Khawaja Mir' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', continents: ['Asia'], translationId: 133, translator: 'Abdul Hameed Baqavi' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', continents: ['Asia'], translationId: 51, translator: 'King Fahad Quran Complex' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', continents: ['Asia'], translationId: 234, translator: 'Fatah Muhammad Jalandhari' },
  { code: 'ug', name: 'Uyghur', nativeName: 'ئۇيغۇرچە', continents: ['Asia'], translationId: 76, translator: 'Muhammad Saleh' },
  { code: 'uz', name: 'Uzbek', nativeName: "O'zbek", continents: ['Asia'], translationId: 55, translator: 'Muhammad Sodiq Muhammad Yusuf' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', continents: ['Asia'], translationId: 220, translator: 'Translation Pioneers Center' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', continents: ['Asia'], translationId: 120, translator: 'Shaykh Rafeequl Islam Habibur-Rahman' },
  { code: 'prs', name: 'Dari', nativeName: 'دری', continents: ['Asia'], translationId: 785, translator: 'Mawlawi Muhammad Anwar Badkhashani' },
  { code: 'dv', name: 'Divehi', nativeName: 'ދިވެހި', continents: ['Asia'], translationId: 86, translator: 'Office of the President of Maldives' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', continents: ['Asia'], translationId: 225, translator: 'Rabila Al-Umry' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', continents: ['Asia'], translationId: 771, translator: 'Kannada Translation' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', continents: ['Asia'], translationId: 80, translator: 'Muhammad Karakunnu and Vanidas Elayavoor' },
  { code: 'mrw', name: 'Maranao', nativeName: 'Mëranaw', continents: ['Asia'], translationId: 38, translator: 'Maranao translation' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', continents: ['Asia'], translationId: 226, translator: "Muhammad Shafi'i Ansari" },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', continents: ['Asia'], translationId: 238, translator: 'Taj Mehmood Amroti' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', continents: ['Asia'], translationId: 227, translator: 'Maulana Abder-Rahim ibn Muhammad' },

  // ---- Africa ----
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', continents: ['Africa'], translationId: 87, translator: 'Sadiq and Sani' },
  { code: 'zgh', name: 'Amazigh', nativeName: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', continents: ['Africa'], translationId: 236, translator: 'Ramdane At Mansour' },
  { code: 'bm', name: 'Bambara', nativeName: 'Bamanankan', continents: ['Africa'], translationId: 795, translator: 'Suliman Kanti' },
  { code: 'lg', name: 'Ganda', nativeName: 'Luganda', continents: ['Africa'], translationId: 232, translator: 'African Development Foundation' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa', continents: ['Africa'], translationId: 32, translator: 'Abubakar Mahmoud Gumi' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Kinyarwanda', continents: ['Africa'], translationId: 774, translator: 'The Rwanda Muslims Association' },
  { code: 'om', name: 'Oromo', nativeName: 'Afaan Oromoo', continents: ['Africa'], translationId: 111, translator: 'Ghali Apapur Apaghuna' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', continents: ['Africa'], translationId: 46, translator: 'Mahmud Muhammad Abduh' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', continents: ['Africa'], translationId: 49, translator: 'Ali Muhsin Al-Barwani' },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', continents: ['Africa'], translationId: 125, translator: 'Shaykh Abu Rahimah Mikael Aykyuni' },

  // ---- Oceania ----
  { code: 'yuw', name: 'Yau', nativeName: 'Yau', continents: ['Oceania'], translationId: 798, translator: 'Abdul Hamid Silika' },
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);
export type LanguageCode = (typeof LANGUAGES)[number]['code'];

// Languages whose Qur'an translation is written right-to-left
// (Arabic/Hebrew/Thaana scripts). Kurdish id 81 is Sorani (Arabic
// script). Everything else in the catalog is left-to-right.
export const RTL_LANGUAGE_CODES = new Set([
  'he', 'ku', 'ps', 'fa', 'ur', 'ug', 'prs', 'dv', 'sd',
]);

export function isRtlLanguage(code: string): boolean {
  return RTL_LANGUAGE_CODES.has(code);
}

export function getLanguage(code: string): SiteLanguage {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES.find((l) => l.code === 'en')!;
}

export function languagesForContinent(continent: Continent): SiteLanguage[] {
  return LANGUAGES.filter((l) => l.continents.includes(continent)).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
