import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Adjustable reader window (Qur'an + hadith books).
 *
 * - Drag any edge: that side moves, the opposite side stays put
 *   (left/right edges change width only, top/bottom height only).
 * - Drag any corner: both adjoining sides move, the opposite
 *   corner stays put.
 * - Drag empty header space (elements marked `data-window-drag`,
 *   excluding buttons/inputs/selects inside them) to move the window.
 * - The room stays visible behind it; position + size persist per book.
 * Mouse and touch via pointer events.
 */

interface WindowGeom { left: number; top: number; width: number; height: number }

const MIN_W = 320;
const MIN_H = 320;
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

export function BookWindow({
  storageKey,
  className = '',
  children,
}: {
  storageKey: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [geom, setGeom] = useState<WindowGeom>(() => loadGeom(storageKey));
  const geomRef = useRef(geom);
  geomRef.current = geom;
  const dragRef = useRef<{ mode: DragMode; startX: number; startY: number; start: WindowGeom } | null>(null);

  // Reload saved geometry when switching books
  useEffect(() => { setGeom(loadGeom(storageKey)); }, [storageKey]);

  // Keep the window inside the viewport when the screen size changes
  useEffect(() => {
    const onResize = () => setGeom(g => clampGeom(g));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const persist = useCallback((g: WindowGeom) => {
    try { localStorage.setItem(storageKey, JSON.stringify(g)); } catch { /* ignore */ }
  }, [storageKey]);

  const beginDrag = useCallback((mode: DragMode) => (e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, start: geomRef.current };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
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
    dragRef.current = null;
    persist(geomRef.current);
  }, [persist]);

  // Move by dragging empty header space: header areas are marked
  // data-window-drag; clicks on controls inside them don't move.
  const onHeaderPointerDown = useCallback((e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (!target.closest('[data-window-drag]')) return;
    if (target.closest('button, input, select, textarea, a, [role="combobox"], [role="switch"], [data-no-window-drag]')) return;
    beginDrag('move')(e);
  }, [beginDrag]);

  const handleBase = 'absolute z-20 touch-none select-none';

  return (
    <div
      className={`fixed z-[80] ${className}`}
      style={{ left: geom.left, top: geom.top, width: geom.width, height: geom.height }}
      onPointerDown={onHeaderPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {children}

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
    </div>
  );
}
