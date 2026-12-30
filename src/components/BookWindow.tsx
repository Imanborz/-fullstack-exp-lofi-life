import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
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
/** Book text starts at 100% on every device, phones included.
 *  The responsive base sizes already adapt to the screen, so a
 *  larger phone default made text oversized on some handsets.
 *  Shared by every book. */
export function defaultBookFontScale(): number {
  return 1;
}

/** Saved A-/A+ choice shared by every book; without one, the
 *  100% default applies. A saved choice is kept as chosen. */
export function loadBookFontScale(): number {
  try {
    const raw = localStorage.getItem('book-font-scale-v1');
    const v = raw === null ? NaN : Number(raw);
    if (!Number.isFinite(v) || v < 0.8 || v > 3) return defaultBookFontScale();
    return Math.round(v * 10) / 10;
  } catch { return defaultBookFontScale(); }
}

/**
 * Separate UI size for the book screen only: buttons, icons,
 * toolbar/header, dropdowns, search, switches, list rows, gaps
 * and the bottom bar. It never touches Arabic / transliteration /
 * translation text — that is the A-/A+ text size alone — and
 * nothing outside the open book. 50%-300% in 10% steps, default
 * 100%, remembered under its own key, shared by every book.
 * Applied as the --ui-scale CSS variable on the book container;
 * sizes derive from it with calc() (no transform/zoom, which
 * would scale the reading text too).
 */
export const BOOK_UI_SCALE_KEY = 'bookUiScale';
const BOOK_UI_EVENT = 'book-ui-scale-change';

export function clampBookUiScale(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(3, Math.max(0.5, Math.round(v * 10) / 10));
}

export function loadBookUiScale(): number {
  try {
    const raw = localStorage.getItem(BOOK_UI_SCALE_KEY);
    return raw === null ? 1 : clampBookUiScale(Number(raw));
  } catch { return 1; }
}

interface BookUiSize { scale: number; setScale: (next: number) => void }
const BookUiSizeContext = createContext<BookUiSize | null>(null);

export function useBookUiSize(): BookUiSize | null {
  return useContext(BookUiSizeContext);
}

interface BookSizeControlProps {
  className: string;
  label: string;
  decreaseLabel: string;
  increaseLabel: string;
  resetLabel: string;
  scale: number;
  min: number;
  max: number;
  decreaseText: string;
  increaseText: string;
  onChange: (next: number) => void;
  onReset: () => void;
}

/**
 * One shared bottom-bar size control, used for both Text size and
 * UI size. Sharing the exact same label + stepper structure (and
 * the .book-size-* CSS) keeps the two rows symmetrical: the labels
 * sit in identical left-hand slots and all six buttons (- / % / +
 * and A- / % / A+) get the same width and height.
 * Tapping the % resets.
 */
function BookSizeControl({ className, label, decreaseLabel, increaseLabel, resetLabel,
  scale, min, max, decreaseText, increaseText, onChange, onReset }: BookSizeControlProps) {
  return (
    <div className={`book-size-controls ${className}`} data-no-window-drag>
      <span className="book-size-label book-ui-label">{label}</span>
      <div className="book-size-stepper book-ui-stepper">
        <Button variant="outline" onClick={() => onChange(scale - 0.1)}
          disabled={scale <= min} aria-label={decreaseLabel}
          className="book-size-btn book-ui-btn font-semibold">{decreaseText}</Button>
        <Button variant="ghost" onClick={onReset}
          aria-label={resetLabel} title={resetLabel}
          className="book-size-btn book-ui-btn book-ui-percent font-semibold tabular-nums">
          {Math.round(scale * 100)}%
        </Button>
        <Button variant="outline" onClick={() => onChange(scale + 0.1)}
          disabled={scale >= max} aria-label={increaseLabel}
          className="book-size-btn book-ui-btn font-semibold">{increaseText}</Button>
      </div>
    </div>
  );
}

/** "Text size" A- / % / A+ for the bottom bar, labelled on the
 *  left exactly like "UI size" below it. Tapping the % resets. */
export function BookTextSizeControl({ scale, onChange }: {
  scale: number;
  onChange: (next: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <BookSizeControl
      className="book-text-controls quran-font-controls"
      label={t('book.text.size')}
      decreaseLabel={t('quran.text.size.decrease')}
      increaseLabel={t('quran.text.size.increase')}
      resetLabel={t('quran.text.size.reset')}
      scale={scale} min={0.8} max={3}
      decreaseText="A-" increaseText="A+"
      onChange={onChange}
      onReset={() => onChange(defaultBookFontScale())}
    />
  );
}

/** "UI size" - / % / + for the bottom bar next to A-/A+.
 *  Tapping the % resets to 100%. */
export function BookUiSizeControl() {
  const ctx = useBookUiSize();
  const { t } = useTranslation();
  if (!ctx) return null;
  const { scale, setScale } = ctx;
  return (
    <BookSizeControl
      className="book-ui-controls"
      label={t('book.ui.size')}
      decreaseLabel={t('book.ui.size.decrease')}
      increaseLabel={t('book.ui.size.increase')}
      resetLabel={t('book.ui.size.reset')}
      scale={scale} min={0.5} max={3}
      decreaseText="-" increaseText="+"
      onChange={setScale}
      onReset={() => setScale(1)}
    />
  );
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

interface BookWindowSize { expanded: boolean; pcScreen: boolean; toggleExpanded: () => void }
const BookWindowSizeContext = createContext<BookWindowSize | null>(null);

/**
 * PC-only "window" button, placed right of the header star: one
 * click makes the book fill the whole room/screen, the next click
 * restores the exact size and position it had before. It never
 * renders on phone/touch screens (those books are already full
 * screen), only where the primary pointer is a fine mouse/trackpad
 * with hover.
 */
export function BookWindowToggleButton() {
  const ctx = useContext(BookWindowSizeContext);
  const { t } = useTranslation();
  if (!ctx || !ctx.pcScreen) return null;
  const label = t(ctx.expanded ? 'book.window.restore' : 'book.window.expand');
  return (
    <button type="button" onClick={ctx.toggleExpanded}
      aria-label={label} aria-pressed={ctx.expanded} title={label}
      className="quran-verse-star book-star-btn book-window-toggle-btn shrink-0 text-foreground">
      {ctx.expanded ? <Minimize2 /> : <Maximize2 />}
    </button>
  );
}

/**
 * PC-only drawer for the bottom size/translation controls: a slim
 * full-width arrow strip above them (the red line in the reader's
 * photo). Arrow points DOWN while open — click and the cabinet
 * slides down and hides, leaving more room for the book text;
 * arrow points UP while closed — click and it opens again.
 * Phone/touch never sees the strip and the controls stay open.
 * The choice is shared by every book and remembered.
 */
const BOOK_DRAWER_KEY = 'book-options-drawer-open-v1';
const BOOK_DRAWER_EVENT = 'book-options-drawer-change';

function loadBookDrawerOpen(): boolean {
  try { return localStorage.getItem(BOOK_DRAWER_KEY) !== '0'; } catch { return true; }
}

export function BookOptionsDrawer({ children }: { children: React.ReactNode }) {
  const ctx = useContext(BookWindowSizeContext);
  const { t } = useTranslation();
  const [open, setOpen] = useState<boolean>(loadBookDrawerOpen);
  useEffect(() => {
    const sync = () => setOpen(loadBookDrawerOpen());
    window.addEventListener(BOOK_DRAWER_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BOOK_DRAWER_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(BOOK_DRAWER_KEY, next ? '1' : '0'); } catch { /* private mode */ }
    window.dispatchEvent(new Event(BOOK_DRAWER_EVENT));
  };
  const label = t(open ? 'book.options.hide' : 'book.options.show');
  return (
    <div className="book-options-drawer" data-open={open || undefined}>
      {ctx?.pcScreen && (
        <button type="button" onClick={toggle}
          aria-expanded={open} aria-label={label} title={label}
          className="book-options-drawer-toggle">
          {open ? <ChevronDown /> : <ChevronUp />}
        </button>
      )}
      <div className="book-options-drawer-body" aria-hidden={ctx?.pcScreen && !open || undefined}>
        <div className="book-options-drawer-inner">{children}</div>
      </div>
    </div>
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
  const [uiScale, setUiScaleState] = useState<number>(loadBookUiScale);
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
  // PC only (fine pointer + hover, never phone/touch): the window
  // button expands the book to fill the whole room/screen and
  // restores its previous size/position on the next click.
  const [pcScreen, setPcScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: fine) and (hover: hover)').matches) &&
    !window.matchMedia?.('(pointer: coarse)').matches);
  const [expanded, setExpanded] = useState(false);
  const restoreGeomRef = useRef<WindowGeom | null>(null);
  useEffect(() => {
    const fine = window.matchMedia?.('(pointer: fine) and (hover: hover)');
    const coarse = window.matchMedia?.('(pointer: coarse)');
    const sync = () => {
      const pc = Boolean(fine?.matches) && !coarse?.matches;
      setPcScreen(pc);
      if (!pc) setExpanded(false);
    };
    sync();
    fine?.addEventListener?.('change', sync);
    coarse?.addEventListener?.('change', sync);
    window.addEventListener('resize', sync);
    return () => {
      fine?.removeEventListener?.('change', sync);
      coarse?.removeEventListener?.('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  // Phone portrait (<=600px wide) or phone landscape (<=500px tall):
  // the modal fills the screen; a saved desktop-sized geometry must
  // not squeeze it. Rotating/resizing recomputes instantly.
  const forcedFull = touchScreen || (responsiveFull &&
    (viewport.w <= 600 || (viewport.h <= 500 && viewport.w > viewport.h)));
  const [userAdjusted, setUserAdjusted] = useState<boolean>(() => {
    try { return localStorage.getItem(storageKey) != null; } catch { return false; }
  });
  const tabletDefault = responsiveFull && !forcedFull && !expanded && !userAdjusted &&
    viewport.w > 600 && viewport.w <= 1024;
  const effectiveGeom: WindowGeom = forcedFull || expanded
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
  const effectiveGeomRef = useRef(effectiveGeom);
  effectiveGeomRef.current = effectiveGeom;
  const toggleExpanded = useCallback(() => {
    if (!pcScreen) return;
    if (expanded) {
      if (restoreGeomRef.current) setGeom(clampGeom(restoreGeomRef.current));
      restoreGeomRef.current = null;
      setExpanded(false);
    } else {
      // Remember exactly the size/position on screen now (including
      // a not-yet-dragged tablet/PC default) so restoring is exact.
      restoreGeomRef.current = effectiveGeomRef.current;
      setGeom(effectiveGeomRef.current);
      setExpanded(true);
    }
  }, [expanded, pcScreen]);

  // Reload saved geometry when switching books
  useEffect(() => {
    setGeom(loadGeom(storageKey));
    setExpanded(false);
    restoreGeomRef.current = null;
  }, [storageKey]);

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

  // Keep every open book (and other tabs) on the same UI size.
  useEffect(() => {
    const onChange = (e: Event) => setUiScaleState(clampBookUiScale((e as CustomEvent<number>).detail));
    const onStorage = (e: StorageEvent) => {
      if (e.key === BOOK_UI_SCALE_KEY) setUiScaleState(loadBookUiScale());
    };
    window.addEventListener(BOOK_UI_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BOOK_UI_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setUiScale = useCallback((next: number) => {
    const v = clampBookUiScale(next);
    setUiScaleState(v);
    try { localStorage.setItem(BOOK_UI_SCALE_KEY, String(v)); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent<number>(BOOK_UI_EVENT, { detail: v }));
  }, []);

  // Dropdowns / the language picker portal to <body>, outside the
  // book window: mirror --ui-scale there while a book is open so
  // they scale too, and remove it on close so nothing outside the
  // book screen is affected.
  useEffect(() => {
    document.body.style.setProperty('--ui-scale', String(uiScale));
    return () => { document.body.style.removeProperty('--ui-scale'); };
  }, [uiScale]);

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
    if (forcedFull || expanded) return;
    setUserAdjusted(true);
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, start: geomRef.current, active: true, pointerId: e.pointerId };
  }, [forcedFull, expanded]);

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
    if (forcedFull || expanded) return;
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
  }, [forcedFull, expanded]);

  // No visible scrollbars in books (CSS hides them on every
  // device), so scrolling is wheel/touch only: hovering the text
  // scrolls it natively, and hovering anywhere else on the book
  // (header, margins, bottom bar) scrolls the book text too,
  // unless that chrome area itself can scroll in that direction
  // (very large UI size) or the pointer is on a form control.
  const onWheel = useCallback((e: React.WheelEvent) => {
    if (!e.deltaY) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, select, textarea, [role="combobox"], [role="switch"], [role="slider"]')) return;
    if (target.closest('[data-book-scroll]')) return; // native
    const chrome = target.closest('[data-book-chrome]') as HTMLElement | null;
    if (chrome && chrome.scrollHeight > chrome.clientHeight + 1) {
      const canScroll = e.deltaY > 0
        ? chrome.scrollTop + chrome.clientHeight < chrome.scrollHeight - 1
        : chrome.scrollTop > 0;
      if (canScroll) return; // native chrome scroll
    }
    const scroller = e.currentTarget.querySelector('[data-book-scroll]') as HTMLElement | null;
    if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 1) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1;
    scroller.scrollTop += e.deltaY * unit;
    e.preventDefault();
  }, []);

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
      data-expanded={expanded || undefined}
      style={{
        left: effectiveGeom.left, top: effectiveGeom.top,
        width: effectiveGeom.width, height: effectiveGeom.height,
        colorScheme: night ? 'dark' : 'light',
        ...style,
        ['--ui-scale' as string]: uiScale,
      } as React.CSSProperties}
      onPointerDown={onBlankPointerDown}
      onClickCapture={onClickCapture}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onWheel={onWheel}
    >
      <BookNightModeContext.Provider value={{ night, toggle: toggleNight }}>
        <BookUiSizeContext.Provider value={{ scale: uiScale, setScale: setUiScale }}>
          <BookWindowSizeContext.Provider value={{ expanded, pcScreen, toggleExpanded }}>
            {children}
          </BookWindowSizeContext.Provider>
        </BookUiSizeContext.Provider>
      </BookNightModeContext.Provider>

      {!forcedFull && !expanded && (<>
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
