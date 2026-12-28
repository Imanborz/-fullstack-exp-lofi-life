import { useCallback, useEffect, useState } from 'react';

// Favourite rooms, persisted across visits/refreshes.
const KEY = 'favourite-rooms-v1';
const EVENT = 'favourite-rooms-changed';

export const loadFavourites = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
};

export const toggleFavourite = (roomId: string): string[] => {
  const cur = loadFavourites();
  const next = cur.includes(roomId) ? cur.filter((id) => id !== roomId) : [...cur, roomId];
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* noop */ }
  window.dispatchEvent(new CustomEvent(EVENT));
  return next;
};

export const useFavourites = () => {
  const [favourites, setFavourites] = useState<string[]>(loadFavourites);
  useEffect(() => {
    const sync = () => setFavourites(loadFavourites());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const toggle = useCallback((roomId: string) => setFavourites(toggleFavourite(roomId)), []);
  return { favourites, isFavourite: (id: string) => favourites.includes(id), toggle };
};
