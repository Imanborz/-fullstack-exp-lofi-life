import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/contexts/TranslationContext';

/**
 * Adjustable reader window (Qur'an + hadith books).
 *
 * - Drag any edge: that side moves, the opposite side stays put
 *   (left/right edges change width only, top/bottom height only).
 * - Drag any corner: both adjoining sides move, the opposite
 *   corner stays put.
 * - Drag any empty space (gaps/padding/margins between buttons and
 *   texts, header/footer areas marked `data-window-drag`) to move
 *   the window. Buttons/inputs/selects and actual text (selection)
 *   never start a move; a small movement threshold keeps plain
 *   clicks (e.g. verse seek) working.
 * - Compact heights vs screen height: <=5/7 hides bottom chrome,
 *   <=4/7 also hides top chrome, <=3/7 also hides scrollbars
 *   (wheel/touch still scroll) — book text fills the space.
 *   Chrome is marked data-book-chrome="top"|"bottom" (CSS).
 * - The room stays visible behind it; position + size persist per book.
 * Mouse and touch via pointer events.
 */

interface WindowGeom { left: number; top: number; width: number; height: number }

const MIN_W = 320;
const MIN_H = 160;
const MARGIN = 8;

function defaultGeom(): WindowGeom {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(1100, vw - MARGIN * 2);
  const height = Math.min(Math.round(vh * 0.9), vh - MARGIN * 2);
  return {
    width,
    height,
    left: Math.max(MARGIN, Math.round((vw - width) / 2)),
    top: Math.max(MARGIN, Math.round((vh - height) / 2)),
  };
}

function clampGeom(g: WindowGeom): WindowGeom {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(Math.max(g.width, Math.min(MIN_W, vw - MARGIN * 2)), vw - MARGIN * 2);
  const height = Math.min(Math.max(g.height, Math.min(MIN_H, vh - MARGIN * 2)), vh - MARGIN * 2);
  return {
    width,
    height,
    left: Math.min(Math.max(g.left, MARGIN), Math.max(MARGIN, vw - width - MARGIN)),
    top: Math.min(Math.max(g.top, MARGIN), Math.max(MARGIN, vh - height - MARGIN)),
  };
}

function loadGeom(storageKey: string): WindowGeom {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (v && [v.left, v.top, v.width, v.height].every(Number.isFinite)) {
      return clampGeom(v);
    }
  } catch { /* fall through to default */ }
  return defaultGeom();
}

type DragMode =
  | 'move'
  | 'left' | 'right' | 'top' | 'bottom'
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/**
 * Separate book night mode: darkens only the open book reader,
 * never the room behind it. One shared choice for every book in
 * every room, persisted until the reader turns it off again.
 * Off is a light reader even when the room itself is in dark mode,
 * so the toggle always controls the book alone.
 */
/** Phone-sized screen (portrait or landscape): book text starts
 *  at 200% (the size in the reader's reference photo on a
 *  Redmi 14C); elsewhere 100%. Shared by every book. */
export function defaultBookFontScale(): number {
  if (typeof window === 'undefined') return 1;
  const phone = window.innerWidth <= 600 ||
    (window.innerHeight <= 500 && window.innerWidth > window.innerHeight);
  return phone ? 2 : 1;
}

/** Saved A-/A+ choice shared by every book. A stored 150% on a
 *  phone was the old phone default, so it upgrades to the new
 *  200% default; any other saved choice is kept as chosen. */
export function loadBookFontScale(): number {
  try {
    const raw = localStorage.getItem('book-font-scale-v1');
    const v = raw === null ? NaN : Number(raw);
    if (!Number.isFinite(v) || v < 0.8 || v > 3) return defaultBookFontScale();
    const rounded = Math.round(v * 10) / 10;
    if (rounded === 1.5 && defaultBookFontScale() === 2) return 2;
    return rounded;
  } catch { return defaultBookFontScale(); }
}

const BOOK_NIGHT_KEY = 'book-night-mode-v1';
const BOOK_NIGHT_EVENT = 'book-night-mode-change';

interface BookNightMode { night: boolean; toggle: () => void }
const BookNightModeContext = createContext<BookNightMode | null>(null);

/** Null outside a book reader (e.g. the homepage language picker). */
export function useBookNightMode(): BookNightMode | null {
  return useContext(BookNightModeContext);
}

function loadBookNight(): boolean {
  try { return localStorage.getItem(BOOK_NIGHT_KEY) === '1'; } catch { return false; }
}

/** Moon/sun toggle for reader headers (topics + reading views). */
export function BookNightModeToggle({ className = '' }: { className?: string }) {
  const ctx = useBookNightMode();
  const { t } = useTranslation();
  if (!ctx) return null;
  const label = t(ctx.night ? 'book.night.mode.off' : 'book.night.mode.on');
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={ctx.toggle}
      aria-pressed={ctx.night}
      aria-label={label}
      title={label}
      className={`text-muted-foreground hover:text-foreground shrink-0 ${className}`}
    >
      {ctx.night ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      {!className && <span className="hidden lg:inline">{t('book.night.mode')}</span>}
    </Button>
  );
}

// Select dropdowns render in a portal on <body>, outside the reader
// window, so a body class lets CSS match them to the book's mode
// while a book is open (and only then).
let openBookWindows = 0;

export function BookWindow({
  storageKey,
  className = '',
  style,
  responsiveFull = false,
  children,
}: {
  storageKey: string;
  className?: string;
  style?: React.CSSProperties;
  /** Qur'an: near-full-screen on phones (portrait + landscape),
   *  ~90vw/92dvh on tablets until the reader resizes it by hand. */
  responsiveFull?: boolean;
  children: React.ReactNode;
}) {
  const [geom, setGeom] = useState<WindowGeom>(() => loadGeom(storageKey));
  const [night, setNight] = useState<boolean>(loadBookNight);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const viewportH = viewport.h;
  // Phone / tablet / other touch screens: the book takes the whole
  // screen with no border and no resize/drag handles (the screen is
  // the limit anyway). Desktop mouse windows keep drag/resize.
  const [touchScreen, setTouchScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024)));
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const sync = () => setTouchScreen(Boolean(mq?.matches) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024));
    sync();
    mq?.addEventListener?.('change', sync);
    window.addEventListener('resize', sync);
    return () => { mq?.removeEventListener?.('change', sync); window.removeEventListener('resize', sync); };
  }, []);
  // Phone portrait (<=600px wide) or phone landscape (<=500px tall):
  // the modal fills the screen; a saved desktop-sized geometry must
  // not squeeze it. Rotating/resizing recomputes instantly.
  const forcedFull = touchScreen || (responsiveFull &&
    (viewport.w <= 600 || (viewport.h <= 500 && viewport.w > viewport.h)));
  const [userAdjusted, setUserAdjusted] = useState<boolean>(() => {
    try { return localStorage.getItem(storageKey) != null; } catch { return false; }
  });
  const tabletDefault = responsiveFull && !forcedFull && !userAdjusted &&
    viewport.w > 600 && viewport.w <= 1024;
  const effectiveGeom: WindowGeom = forcedFull
    ? { left: 0, top: 0, width: viewport.w, height: viewport.h }
    : tabletDefault
      ? {
          width: Math.round(viewport.w * 0.9),
          height: Math.round(viewport.h * 0.92),
          left: Math.round(viewport.w * 0.05),
          top: Math.round(viewport.h * 0.04),
        }
      : geom;
  const ratio = effectiveGeom.height / Math.max(1, viewportH);
  const compact = ratio <= 3 / 7 ? 3 : ratio <= 4 / 7 ? 2 : ratio <= 5 / 7 ? 1 : 0;
  const geomRef = useRef(geom);
  geomRef.current = geom;
  const dragRef = useRef<{ mode: DragMode; startX: number; startY: number; start: WindowGeom; active: boolean; pointerId: number } | null>(null);
  const suppressClickRef = useRef(false);

  // Reload saved geometry when switching books
  useEffect(() => { setGeom(loadGeom(storageKey)); }, [storageKey]);

  // Keep every open book (and other tabs) on the same night choice.
  useEffect(() => {
    const onChange = (e: Event) => setNight(Boolean((e as CustomEvent<boolean>).detail));
    const onStorage = (e: StorageEvent) => {
      if (e.key === BOOK_NIGHT_KEY) setNight(e.newValue === '1');
    };
    window.addEventListener(BOOK_NIGHT_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BOOK_NIGHT_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleNight = useCallback(() => {
    const next = !night;
    setNight(next);
    try { localStorage.setItem(BOOK_NIGHT_KEY, next ? '1' : '0'); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent<boolean>(BOOK_NIGHT_EVENT, { detail: next }));
  }, [night]);

  useEffect(() => {
    openBookWindows += 1;
    document.body.classList.add('book-open');
    return () => {
      openBookWindows -= 1;
      if (openBookWindows <= 0) {
        openBookWindows = 0;
        document.body.classList.remove('book-night-open', 'book-day-open', 'book-open');
      }
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('book-night-open', night);
    document.body.classList.toggle('book-day-open', !night);
  }, [night]);

  // Keep the window inside the viewport when the screen size changes
  // (rotation included); scroll position inside is untouched.
  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setGeom(g => clampGeom(g));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Tablet responsive default: keep the stored geometry in sync with
  // it until the reader drags/resizes, so a drag starts from exactly
  // what is on screen (no jump).
  const effectiveRef = useRef(effectiveGeom);
  effectiveRef.current = effectiveGeom;
  useEffect(() => {
    if (tabletDefault) setGeom(effectiveRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabletDefault, viewport.w, viewport.h]);

  const persist = useCallback((g: WindowGeom) => {
    try { localStorage.setItem(storageKey, JSON.stringify(g)); } catch { /* ignore */ }
  }, [storageKey]);

  const beginDrag = useCallback((mode: DragMode) => (e: React.PointerEvent) => {
    if (forcedFull) return;
    setUserAdjusted(true);
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, start: geomRef.current, active: true, pointerId: e.pointerId };
  }, [forcedFull]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.active = true;
      setUserAdjusted(true);
      suppressClickRef.current = true;
      window.getSelection()?.removeAllRanges();
      (e.currentTarget as HTMLElement).setPointerCapture?.(drag.pointerId);
    }
    const s = drag.start;
    if (drag.mode === 'move') {
      setGeom(clampGeom({ ...s, left: s.left + dx, top: s.top + dy }));
      return;
    }
    // Resize: only the dragged edge(s) move; the opposite side/corner
    // stays exactly where it was. Each axis is clamped independently
    // to the viewport margin and the minimum size.
    const mode = drag.mode;
    const minW = Math.min(MIN_W, window.innerWidth - MARGIN * 2);
    const minH = Math.min(MIN_H, window.innerHeight - MARGIN * 2);
    let left = s.left;
    let top = s.top;
    let right = s.left + s.width;
    let bottom = s.top + s.height;
    if (mode.includes('left')) {
      left = Math.min(Math.max(s.left + dx, MARGIN), right - minW);
    }
    if (mode.includes('right')) {
      right = Math.max(Math.min(right + dx, window.innerWidth - MARGIN), left + minW);
    }
    if (mode.startsWith('top')) {
      top = Math.min(Math.max(s.top + dy, MARGIN), bottom - minH);
    }
    if (mode.startsWith('bottom')) {
      bottom = Math.max(Math.min(bottom + dy, window.innerHeight - MARGIN), top + minH);
    }
    setGeom({ left, top, width: right - left, height: bottom - top });
  }, []);

  const endDrag = useCallback(() => {
    if (!dragRef.current) return;
    const wasActive = dragRef.current.active;
    dragRef.current = null;
    if (wasActive) persist(geomRef.current);
    if (suppressClickRef.current) {
      // Click fires right after pointerup; clear after it has passed.
      window.setTimeout(() => { suppressClickRef.current = false; }, 80);
    }
  }, [persist]);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  // Move by dragging any empty space: gaps/padding/margins between
  // buttons and texts anywhere in the window, plus header/footer
  // areas marked data-window-drag (their labels drag too). Controls
  // and actual text (so selection still works) never start a move.
  const onBlankPointerDown = useCallback((e: React.PointerEvent) => {
    if (forcedFull) return;
    if (e.button !== undefined && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, a, [role="combobox"], [role="switch"], [role="slider"], [data-no-window-drag]')) return;
    // Don't steal the scrollbar: pointer on a scrollable ancestor's
    // scrollbar gutter belongs to scrolling, not moving.
    for (let el: HTMLElement | null = target; el && el !== e.currentTarget; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) {
        const r = el.getBoundingClientRect();
        if (e.clientX >= r.left + el.clientWidth || e.clientY >= r.top + el.clientHeight) return;
        break;
      }
    }
    if (!target.closest('[data-window-drag]')) {
      // Direct text under the pointer: leave it for selection.
      for (const node of Array.from(target.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return;
      }
      // Touch-dragging inside the scrolling text area scrolls it;
      // touch move-drag works from header/footer/blank margins.
      if (e.pointerType === 'touch' && target.closest('[data-book-scroll]')) return;
    }
    dragRef.current = {
      mode: 'move', startX: e.clientX, startY: e.clientY,
      start: geomRef.current, active: false, pointerId: e.pointerId,
    };
  }, [forcedFull]);

  const handleBase = 'absolute z-20 touch-none select-none';

  return (
    <>
    {/* While a book is open the room/background behind it cannot be
        panned or tapped: this layer swallows every pointer outside
        the book window itself. */}
    <div aria-hidden className="fixed inset-0 z-[79] touch-none overscroll-none"
      onPointerDown={(e) => e.preventDefault()} />
    <div
      className={`book-window fixed z-[80] ${night ? 'dark book-night' : 'book-day'} ${className}`}
      data-compact={compact}
      data-forced-full={forcedFull || undefined}
      data-touch-full={touchScreen || undefined}
      style={{
        left: effectiveGeom.left, top: effectiveGeom.top,
        width: effectiveGeom.width, height: effectiveGeom.height,
        colorScheme: night ? 'dark' : 'light',
        ...style,
      }}
      onPointerDown={onBlankPointerDown}
      onClickCapture={onClickCapture}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <BookNightModeContext.Provider value={{ night, toggle: toggleNight }}>
        {children}
      </BookNightModeContext.Provider>

      {!forcedFull && (<>
      {/* Edges: dragged side moves, opposite side stays */}
      <div
        aria-hidden
        className={`${handleBase} top-0 left-0 h-full w-3 -translate-x-1/2 cursor-ew-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('left')}
      />
      <div
        aria-hidden
        className={`${handleBase} top-0 right-0 h-full w-3 translate-x-1/2 cursor-ew-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('right')}
      />
      <div
        aria-hidden
        className={`${handleBase} top-0 left-0 w-full h-3 -translate-y-1/2 cursor-ns-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('top')}
      />
      <div
        aria-hidden
        className={`${handleBase} bottom-0 left-0 w-full h-3 translate-y-1/2 cursor-ns-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('bottom')}
      />
      {/* Corners: both adjoining sides move, opposite corner stays.
          Above the edge handles so corners win where they overlap. */}
      <div
        aria-hidden
        className={`${handleBase} z-30 top-0 left-0 h-6 w-6 -translate-x-1/3 -translate-y-1/3 cursor-nwse-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('top-left')}
      />
      <div
        aria-hidden
        className={`${handleBase} z-30 top-0 right-0 h-6 w-6 translate-x-1/3 -translate-y-1/3 cursor-nesw-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('top-right')}
      />
      <div
        aria-hidden
        className={`${handleBase} z-30 bottom-0 left-0 h-6 w-6 -translate-x-1/3 translate-y-1/3 cursor-nesw-resize rounded hover:bg-accent/40 active:bg-accent/60`}
        onPointerDown={beginDrag('bottom-left')}
      />
      <div
        aria-hidden
        className={`${handleBase} z-30 bottom-0 right-0 h-6 w-6 translate-x-1/3 translate-y-1/3 cursor-nwse-resize`}
        onPointerDown={beginDrag('bottom-right')}
      >
        <svg viewBox="0 0 24 24" className="h-full w-full text-muted-foreground/70">
          <path d="M20 4 L4 20 M20 10 L10 20 M20 16 L16 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      </div>
      </>)}
    </div>
    </>
  );
}
