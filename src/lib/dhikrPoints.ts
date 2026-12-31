import { useEffect, useState } from 'react';
import { GAME_EPOCH, GAME_TEST_MODE } from './gameShop';

// Total dhikr points bank (Iman, 2026-12-31): +1 for every dhikr
// counted on the beads/digital counter, +2 for every Qur'an verse
// listened to. The bank is spent in games (Sirat checkpoint), so it
// is separate from the counter display, which can be reset freely.
// The bank follows the game epoch: in test mode the old bank is
// carried over, and publishing the real version (new epoch) resets
// it to 0 for everyone together with points/checkpoints/records.
const KEY = `dhikr-points-${GAME_EPOCH}`;
export const DHIKR_POINTS_EVENT = 'dhikr-points-changed';

export const loadDhikrPoints = (): number => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null) {
      const v = JSON.parse(raw);
      if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, Math.floor(v));
      return 0;
    }
    let seed = 0;
    if (GAME_TEST_MODE) {
      const oldBank = JSON.parse(localStorage.getItem('dhikr-points-v1') || 'null');
      if (typeof oldBank === 'number' && Number.isFinite(oldBank)) {
        seed = Math.max(0, Math.floor(oldBank));
      } else {
        const legacy = JSON.parse(localStorage.getItem('dhikr-count-v1') || '{}');
        seed = typeof legacy.count === 'number' && Number.isFinite(legacy.count)
          ? Math.max(0, Math.floor(legacy.count)) : 0;
      }
    }
    localStorage.setItem(KEY, JSON.stringify(seed));
    return seed;
  } catch { return 0; }
};

const save = (n: number) => {
  try { localStorage.setItem(KEY, JSON.stringify(Math.max(0, Math.floor(n)))); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(DHIKR_POINTS_EVENT));
};

export const addDhikrPoints = (n: number) => save(loadDhikrPoints() + n);

// Spend only if the full amount is there; otherwise nothing happens.
export const spendDhikrPoints = (n: number): boolean => {
  const total = loadDhikrPoints();
  if (n < 0 || total < n) return false;
  save(total - n);
  return true;
};

export const useDhikrPoints = (): number => {
  const [points, setPoints] = useState<number>(loadDhikrPoints);
  useEffect(() => {
    const sync = () => setPoints(loadDhikrPoints());
    window.addEventListener(DHIKR_POINTS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DHIKR_POINTS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return points;
};
