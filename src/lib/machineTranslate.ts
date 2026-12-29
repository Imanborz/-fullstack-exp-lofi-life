// Runtime machine translation for UI strings and hadith texts in languages
// that have no hand-written dictionary / official hadith edition.
//
// Providers (both free, no key, CORS-enabled from the browser):
//   1. Google Translate "gtx" endpoint
//   2. MyMemory (anonymous quota ~5k chars/day per IP; cached aggressively)
// Results are cached in localStorage per language+text, so each string is
// translated at most once per visitor. Failures resolve to the English
// source text — the UI never breaks because MT is unavailable.

// v2: v1 could hold stale translations for strings that later gained
// hand-written dictionary entries (e.g. category tabs showing MT
// "Koelen/Monteurs/Woonplaatsen" instead of the Dutch dictionary).
// Bump this whenever dictionary coverage changes materially.
const CACHE_KEY = 'mt-cache-v2';
const LEGACY_CACHE_KEYS = ['mt-cache-v1'];
const MAX_CHUNK = 450; // MyMemory rejects long queries; chunk by sentence

// Site language code -> MT provider code where they differ.
const MT_CODE: Record<string, string> = {
  zh: 'zh-CN',
  no: 'nb',
  tl: 'tl',
  zgh: 'zgh', // Amazigh: providers may not support it; falls back to English
  om: 'om',
  lg: 'lg',
  bm: 'bm',
  rw: 'rw',
  prs: 'fa', // Dari: providers use Persian
  mrw: 'mrw', // Maranao: may fall back to English UI
  yuw: 'yuw', // Yau: may fall back to English UI
};

export function mtCode(language: string): string {
  return MT_CODE[language] ?? language;
}

type CacheShape = Record<string, Record<string, string>>;

let cache: CacheShape | null = null;
function loadCache(): CacheShape {
  if (cache) return cache;
  try {
    for (const legacy of LEGACY_CACHE_KEYS) localStorage.removeItem(legacy);
  } catch { /* noop */ }
  try {
    const v = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    cache = (v && typeof v === 'object' && !Array.isArray(v)) ? v as CacheShape : {};
  } catch {
    cache = {};
  }
  return cache;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveCache() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // storage full — drop cache rather than crash
      try { localStorage.removeItem(CACHE_KEY); } catch { /* noop */ }
    }
  }, 500);
}

// Protect {placeholders} from being mangled by MT.
function protect(text: string): { text: string; restore: (s: string) => string } {
  const tokens: string[] = [];
  const replaced = text.replace(/\{[a-zA-Z0-9_]+\}/g, (m) => {
    tokens.push(m);
    return `[[${tokens.length - 1}]]`;
  });
  return {
    text: replaced,
    restore: (s) => s.replace(/\[\[(\d+)\]\]/g, (_, i) => tokens[Number(i)] ?? _),
  };
}

function chunkText(text: string): string[] {
  if (text.length <= MAX_CHUNK) return [text];
  const sentences = text.match(/[^.!?؟]+[.!?؟]+["')\]]*\s*|[^.!?؟]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && (current + sentence).length > MAX_CHUNK) {
      chunks.push(current);
      current = sentence;
    } else {
      current += sentence;
    }
    // A single very long sentence: hard-split on word boundaries.
    while (current.length > MAX_CHUNK) {
      const cut = current.lastIndexOf(' ', MAX_CHUNK);
      chunks.push(current.slice(0, cut > 0 ? cut : MAX_CHUNK));
      current = current.slice(cut > 0 ? cut + 1 : MAX_CHUNK);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function viaGoogle(text: string, target: string): Promise<string | null> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data?.[0])) return null;
  const out = data[0].map((seg: unknown) => (Array.isArray(seg) ? String(seg[0] ?? '') : '')).join('');
  return out || null;
}

async function viaMyMemory(text: string, target: string): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`en|${target}`)}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const out: string | undefined = data?.responseData?.translatedText;
  if (!out || /MYMEMORY WARNING|INVALID|QUERY LENGTH LIMIT/i.test(out)) return null;
  return out;
}

// Small concurrency-limited queue so a language switch doesn't fire
// ~160 requests at once.
const MAX_CONCURRENT = 4;
let running = 0;
const queue: Array<() => void> = [];
function schedule<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      running++;
      job()
        .then(resolve, reject)
        .finally(() => {
          running--;
          queue.shift()?.();
        });
    };
    if (running < MAX_CONCURRENT) run();
    else queue.push(run);
  });
}

const inflight = new Map<string, Promise<string>>();

/** Translate one English string; resolves to source text on any failure. */
export function translateText(text: string, language: string): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed || language === 'en') return Promise.resolve(text);
  const store = loadCache();
  const hit = store[language]?.[text];
  if (hit) return Promise.resolve(hit);

  const flightKey = `${language}\n${text}`;
  const existing = inflight.get(flightKey);
  if (existing) return existing;

  const target = mtCode(language);
  const promise = schedule(async () => {
    const { text: protectedText, restore } = protect(text);
    const chunks = chunkText(protectedText);
    const parts: string[] = [];
    for (const chunk of chunks) {
      let translated: string | null = null;
      try { translated = await viaGoogle(chunk, target); } catch { /* try next */ }
      if (!translated) {
        try { translated = await viaMyMemory(chunk, target); } catch { /* give up */ }
      }
      if (!translated) return text; // failure: English, and don't cache
      parts.push(translated);
    }
    const result = restore(parts.join(' ')).replace(/\s+/g, ' ').trim() || text;
    if (result !== text) {
      (store[language] ??= {})[text] = result;
      saveCache();
    }
    return result;
  }).finally(() => inflight.delete(flightKey));

  inflight.set(flightKey, promise);
  return promise;
}

/** Translate many strings; returns a map source -> translated.
 * Short strings (room names, labels) are grouped into single requests
 * joined by newlines — a language switch needs ~15 requests instead of
 * ~370, so visible labels update in seconds. A group whose line count
 * doesn't round-trip falls back to per-string translation. Input order
 * is preserved as priority: earlier groups finish/report first. */
export async function translateBatch(
  texts: string[],
  language: string,
  onProgress?: (partial: Record<string, string>) => void,
): Promise<Record<string, string>> {
  const unique = [...new Set(texts.filter((t) => t.trim()))];
  const out: Record<string, string> = {};
  const store = loadCache();
  const pending = unique.filter((text) => {
    const hit = store[language]?.[text];
    if (hit) out[text] = hit;
    return !hit;
  });
  if (Object.keys(out).length) onProgress?.({ ...out });

  const short = pending.filter((t) => t.length <= 80 && !t.includes('\n'));
  const long = pending.filter((t) => !(t.length <= 80 && !t.includes('\n')));
  const groups: string[][] = [];
  let group: string[] = [];
  let groupChars = 0;
  for (const text of short) {
    if (group.length && (group.length >= 25 || groupChars + text.length > 400)) {
      groups.push(group); group = []; groupChars = 0;
    }
    group.push(text); groupChars += text.length + 1;
  }
  if (group.length) groups.push(group);

  const jobs: Array<() => Promise<void>> = [
    ...groups.map((group) => async () => {
      const joined = await translateText(group.join('\n'), language);
      const lines = joined.split('\n').map((l) => l.trim());
      if (lines.length === group.length && joined !== group.join('\n')) {
        group.forEach((text, i) => {
          out[text] = lines[i] || text;
          if (out[text] !== text) (store[language] ??= {})[text] = out[text];
        });
        saveCache();
      } else {
        await Promise.all(group.map(async (text) => {
          out[text] = await translateText(text, language);
        }));
      }
      onProgress?.({ ...out });
    }),
    ...long.map((text) => async () => {
      out[text] = await translateText(text, language);
      onProgress?.({ ...out });
    }),
  ];
  // Sequential dispatch keeps priority order; translateText's own queue
  // still parallelizes the underlying requests.
  await Promise.all(jobs.map((job) => job()));
  return out;
}
