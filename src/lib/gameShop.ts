import { useEffect, useState } from 'react';

// Gaming Room shop / points / records (Iman, 2026-12-31).
// The 1000-point test run is over: everyone starts at 0 points with
// everything locked again, and points are earned by playing. Purchases
// are permanent (no refund/undo), an item you cannot afford does
// nothing, and owned items get a green check. Points + purchases +
// represented country live in localStorage; games add points through
// addGamePoints().
export type ShopCategory = 'books' | 'clocks' | 'mats' | 'headphones' | 'dhikr' | 'calendars';
export type ShopItemId = `${ShopCategory}-styles` | `${ShopCategory}-patterns`;
export interface ShopItem { id: ShopItemId; category: ShopCategory; kind: 'styles' | 'patterns'; price: number }
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'books-styles', category: 'books', kind: 'styles', price: 300 },
  { id: 'clocks-styles', category: 'clocks', kind: 'styles', price: 300 },
  { id: 'mats-styles', category: 'mats', kind: 'styles', price: 300 },
  { id: 'headphones-styles', category: 'headphones', kind: 'styles', price: 300 },
  { id: 'dhikr-styles', category: 'dhikr', kind: 'styles', price: 300 },
  { id: 'calendars-styles', category: 'calendars', kind: 'styles', price: 0 },
  { id: 'books-patterns', category: 'books', kind: 'patterns', price: 100 },
  { id: 'headphones-patterns', category: 'headphones', kind: 'patterns', price: 100 },
  { id: 'dhikr-patterns', category: 'dhikr', kind: 'patterns', price: 100 },
  { id: 'mats-patterns', category: 'mats', kind: 'patterns', price: 100 },
  { id: 'clocks-patterns', category: 'clocks', kind: 'patterns', price: 100 },
  { id: 'calendars-patterns', category: 'calendars', kind: 'patterns', price: 100 },
];
export interface GameShopState { points: number; earned: number; owned: ShopItemId[]; country: string }
// v2 = after the test run. Any v1 state was test state (1000 free
// points, whatever was bought with them, and the records country
// chosen while testing), so it is discarded completely: points reset
// to 0, every shop item locked again, and no represented country in
// records. Once anything is saved under v2 (earning points, buying,
// choosing a country) it takes over for good, so real progress is
// never reset twice.
const KEY = 'game-shop-v2';
export const GAME_SHOP_EVENT = 'game-shop-changed';
export const loadGameShop = (): GameShopState => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null) {
      const v = JSON.parse(raw);
      if (v && typeof v.points === 'number') {
        return { points: Math.max(0, Math.floor(v.points)),
          earned: typeof v.earned === 'number' ? Math.max(0, Math.floor(v.earned)) : Math.max(0, Math.floor(v.points)),
          owned: Array.isArray(v.owned) ? v.owned.filter((id: string) => SHOP_ITEMS.some(i => i.id === id)) : [],
          country: typeof v.country === 'string' ? v.country : '' };
      }
      return { points: 0, earned: 0, owned: [], country: '' };
    }
    // No v2 state yet: fresh start (any v1 test state is ignored).
    return { points: 0, earned: 0, owned: [], country: '' };
  } catch { /* ignore */ }
  return { points: 0, earned: 0, owned: [], country: '' };
};
const saveGameShop = (s: GameShopState) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(GAME_SHOP_EVENT));
};
export const buyShopItem = (id: ShopItemId): boolean => {
  const s = loadGameShop();
  const item = SHOP_ITEMS.find(i => i.id === id);
  if (!item || s.owned.includes(id) || s.points < item.price) return false;
  saveGameShop({ ...s, points: s.points - item.price, owned: [...s.owned, id] });
  return true;
};
export const setRepresentedCountry = (country: string) => saveGameShop({ ...loadGameShop(), country });
export const addGamePoints = (n: number) => {
  const s = loadGameShop();
  saveGameShop({ ...s, points: Math.max(0, s.points + Math.floor(n)), earned: Math.max(0, s.earned + Math.floor(n)) });
};
export const useGameShop = (): GameShopState => {
  const [state, setState] = useState<GameShopState>(loadGameShop);
  useEffect(() => {
    const sync = () => setState(loadGameShop());
    window.addEventListener(GAME_SHOP_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(GAME_SHOP_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return state;
};
// Calendar styles are free for everyone even before claiming the free
// shop item; every other category needs its purchase.
export const stylesUnlocked = (s: GameShopState, c: ShopCategory) =>
  c === 'calendars' || s.owned.includes(`${c}-styles` as ShopItemId);
export const patternsUnlocked = (s: GameShopState, c: ShopCategory) =>
  s.owned.includes(`${c}-patterns` as ShopItemId);
// "All blue colours" / "all green colours" for the dhikr defaults:
// hue family checks, so any shade of that colour is allowed.
export const isBlue = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return b > 90 && b >= r + 25 && b >= g + 10;
};
export const isGreen = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return g > 70 && g >= r + 20 && g >= b + 10;
};
export const isBrown = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return r > g && g > b && r < 190;
};
