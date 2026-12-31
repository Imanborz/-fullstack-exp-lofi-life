import { useQuranAudio } from '@/contexts/QuranAudioContext';
import { useTranslation } from '@/contexts/TranslationContext';
import { Book, BookOpen, Circle, Clock3, Layers, Lock, Move3d, PanelLeft, PanelRight, Play, SlidersHorizontal, Square } from 'lucide-react';
import { isBlue, isBrown, isGreen, patternsUnlocked, stylesUnlocked, useGameShop } from '@/lib/gameShop';
import { addDhikrPoints } from '@/lib/dhikrPoints';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HadithReader } from './HadithReader';
import { HADITH_BOOKS, type HadithBookId } from '@/lib/hadithBooks';
import { IslamicCalendar } from './IslamicCalendar';
import { PrayerTimes } from './PrayerTimes';
import QuranReader from './QuranReader';
import { SoundControls } from './SoundControls';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { fetchTodayPrayers, prayerOffsetMinutes, type PrayerSlot } from '@/lib/prayerSchedule';
import { ROOMS } from '@/lib/rooms';
import { makeRopeStrands, makeTassel, type RopeStrands, type RopeBounds, type SphereCollider, type Vec3 } from './ropePhysics';

// Reveal widget corner controls on touch (no hover): show ~4s, reset on each touch.
// On mouse hover the controls stay for 2s after the mouse leaves the
// icon (Iman, 2026-12-31) instead of fading away immediately.
const revealControls = (el: HTMLElement | null, ms = 4000) => {
  const root = el?.closest('.group') as (HTMLElement & { _ctlTimer?: number }) | null;
  if (!root) return;
  root.dataset.controls = 'show';
  window.clearTimeout(root._ctlTimer);
  root._ctlTimer = window.setTimeout(() => { delete root.dataset.controls; }, ms);
};
const holdControlsAfterHover = (e: React.MouseEvent) => revealControls(e.currentTarget as HTMLElement, 2000);
// Mouse click focus would keep controls visible via :focus-within after mouse leaves
const blurIfMouse = (e: React.MouseEvent) => { if (e.detail > 0) (e.currentTarget as HTMLElement).blur(); };

// --- One centred settings screen for every room icon ---
// One button (top-right of the icon) opens it; the style-cycle button
// stays top-left. Example on the left, sections on the right:
// A Patterns, B Colours, C Styles / shapes (only the sections an icon
// actually has). Radix Dialog portal, so the icon's position, scale
// and rotation never shrink, tilt or clip it, and the original icon
// stays exactly where it was — no dragging it to reach the options.
const BOOK_PRESETS = ['#7c4a21','#166534','#b91c1c','#1e40af','#ea580c','#7e22ce','#eab308','#111111','#f5f5f4'];
type WidgetSectionKind = 'patterns' | 'colors' | 'styles';
const WIDGET_SECTION_LETTER: Record<WidgetSectionKind, string> = { patterns: 'A', colors: 'B', styles: 'C' };

// Icon styles are saved per room (widget-style-v1-<icon>-<room>), so
// each room can have its own look; the old global style is the
// starting point for rooms that have none yet. Under the example,
// copy/presets act on the SELECTED icon only (each book counts as
// its own icon) — other icons are never touched; open each icon
// separately to copy or preset it. "Copy style to all rooms" writes
// this icon's customisations in this room into every room, and
// "Add to preset" saves them as a renameable preset (Preset 1,
// Preset 2, ...) that can later be added to any room. In the preset
// list, clicking a preset selects it; under the list, "Add new
// preset" saves the current customisations as another preset and
// "Delete preset" deletes the selected one.
type WidgetStyle = Record<string, unknown>;
interface WidgetPreset { id: string; name: string; style: WidgetStyle }
const widgetStyleKey = (iconId: string, roomId: string) => `widget-style-v1-${iconId}-${roomId}`;
const widgetPerspKey = (iconId: string, roomId: string) => `widget-perspective-${iconId}-${roomId}-v1`;
const loadWidgetStyle = (iconId: string, roomId: string, legacyKey?: string): WidgetStyle => {
  try {
    const raw = localStorage.getItem(widgetStyleKey(iconId, roomId));
    if (raw) return JSON.parse(raw);
    if (legacyKey) return JSON.parse(localStorage.getItem(legacyKey) || '{}');
  } catch { /* ignore */ }
  return {};
};
interface WidgetPresetControls {
  iconId: string; roomId: string;
  getStyle: () => WidgetStyle;
  applyStyle: (style: WidgetStyle) => void;
}

const WidgetSettingsDialog = ({ open, onOpenChange, example, caption, sections, preset, wideExample = false }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  example: React.ReactNode; caption: string;
  sections: { kind: WidgetSectionKind; children: React.ReactNode }[];
  preset?: WidgetPresetControls;
  // Beads need a much wider posing box so the string can lie flat at
  // full length without a wall forcing it to bend.
  wideExample?: boolean;
}) => {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<WidgetPreset[]>([]);
  const [showPresets, setShowPresets] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [presetNote, setPresetNote] = useState('');
  useEffect(() => {
    if (!open || !preset) return;
    try {
      const v = JSON.parse(localStorage.getItem(`widget-presets-v1-${preset.iconId}`) || '[]');
      setPresets(Array.isArray(v) ? v.filter((x: WidgetPreset) => x && typeof x.name === 'string' && x.style) : []);
    } catch { setPresets([]); }
    setShowPresets(false); setSelectedPresetId(null); setPresetNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset?.iconId]);
  const savePresets = (next: WidgetPreset[]) => {
    setPresets(next);
    if (preset) { try { localStorage.setItem(`widget-presets-v1-${preset.iconId}`, JSON.stringify(next)); } catch { /* ignore */ } }
  };
  const copyStyleToAllRooms = () => {
    if (!preset) return;
    const style = preset.getStyle();
    try {
      for (const room of ROOMS) {
        localStorage.setItem(widgetStyleKey(preset.iconId, room.id), JSON.stringify(style));
        const persp = style.__persp as { pov?: string; depth?: number } | undefined;
        if (persp) localStorage.setItem(widgetPerspKey(preset.iconId, room.id), JSON.stringify(persp));
      }
    } catch { /* ignore */ }
    setPresetNote(t('widget.copiedAll'));
  };
  const addToPreset = () => {
    if (!preset) return;
    // Smallest free number, so a deleted Preset 5 can be made again
    // as Preset 5 instead of leaving a gap or duplicating a name.
    const used = new Set(presets.map(pr => {
      const m = pr.name.trim().match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    }));
    let n = 1;
    while (used.has(n)) n += 1;
    const created: WidgetPreset = {
      id: `${Date.now()}-${presets.length}`,
      name: `${t('widget.preset')} ${n}`,
      style: preset.getStyle(),
    };
    savePresets([...presets, created]);
    setShowPresets(true); setSelectedPresetId(created.id); setPresetNote(t('widget.presetAdded'));
  };
  const deleteSelectedPreset = () => {
    if (!selectedPresetId) return;
    const idx = presets.findIndex(pr => pr.id === selectedPresetId);
    if (idx < 0) { setSelectedPresetId(null); return; }
    const next = presets.filter(pr => pr.id !== selectedPresetId);
    savePresets(next);
    // Select the preset that took its place (or the new last one).
    setSelectedPresetId(next[Math.min(idx, next.length - 1)]?.id ?? null);
    setPresetNote(t('widget.presetDeleted'));
  };
  const presetBtn = 'w-full min-h-11 rounded-lg border border-white/30 bg-white/5 px-2 py-2 text-sm font-medium leading-tight text-white cursor-pointer hover:bg-white/15';
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  // One click/tap on the screen behind the window closes it. Don't
  // rely on Radix's outside dismissal alone (it defers touch to the
  // click event, which the room can swallow, so closing took two
  // clicks): close on the first outside pointerdown, in the capture
  // phase before anything else can eat it, and swallow the click
  // that follows so it can't land on the icon underneath and reopen
  // this window (or open the icon) straight away.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-widget-settings]')) return;
      onOpenChange(false);
      const swallowClick = (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
        cleanup();
      };
      const cleanup = () => {
        document.removeEventListener('click', swallowClick, true);
        window.clearTimeout(timer);
      };
      const timer = window.setTimeout(cleanup, 600);
      document.addEventListener('click', swallowClick, true);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, onOpenChange]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-widget-settings="" className={`w-[calc(100vw-1rem)] ${wideExample ? 'max-w-6xl' : 'max-w-2xl'} max-h-[92dvh] overflow-x-hidden overflow-y-auto bg-neutral-900 p-4 gap-3 text-white border-white/20`}
        onMouseDown={stop} onTouchStart={stop} onClick={stop} onPointerDown={stop}>
        <DialogHeader>
          <DialogTitle className="text-center text-base font-bold leading-tight">{t('widget.settings')}</DialogTitle>
        </DialogHeader>
        <div className={`flex items-start gap-3 sm:gap-4 ${wideExample ? 'flex-col lg:flex-row' : ''}`}>
          {/* Sticky: the example follows the scroll, so it stays visible
              while scrolling down to the bottom options (B/C). Opaque
              background + z-index so the header/options scrolling past
              never show through it. */}
          <div className={`${wideExample ? 'lg:sticky lg:top-0' : 'sticky top-0'} z-10 shrink-0 flex max-h-[calc(92dvh-2rem)] flex-col items-center gap-2 overflow-y-auto rounded-xl border border-white/10 bg-[#1d1d1d] p-3`}>
            <div className="text-white/70 text-[11px] font-semibold uppercase tracking-wide">{t('widget.example')}</div>
            <div className="flex min-h-40 items-center justify-center sm:min-h-48">{example}</div>
            <div className={`${wideExample ? 'max-w-xl' : 'max-w-[12rem]'} whitespace-pre-line text-center text-xs font-medium leading-tight text-white`}>{caption}</div>
            {preset && (
              <div className={`w-full space-y-2 ${wideExample ? 'max-w-xs' : ''}`}>
                <button type="button" className={presetBtn} onClick={copyStyleToAllRooms}>{t('widget.copyAll')}</button>
                <button type="button" className={presetBtn} onClick={addToPreset}>{t('widget.addPreset')}</button>
                {presets.length > 0 && (
                  <button type="button" className={presetBtn} aria-expanded={showPresets}
                    onClick={() => setShowPresets(v => !v)}>{t('widget.presets')} ({presets.length})</button>
                )}
                {showPresets && presets.map(pr => (
                  <div key={pr.id} onClick={() => setSelectedPresetId(pr.id)}
                    aria-pressed={selectedPresetId === pr.id}
                    className={`space-y-1 rounded-lg border p-2 cursor-pointer ${selectedPresetId === pr.id
                      ? 'border-emerald-300 bg-emerald-300/10 ring-1 ring-emerald-300'
                      : 'border-white/15 bg-white/5'}`}>
                    <input value={pr.name} aria-label={t('widget.preset')}
                      onFocus={() => setSelectedPresetId(pr.id)}
                      onChange={e => savePresets(presets.map(x => x.id === pr.id ? { ...x, name: e.target.value } : x))}
                      className="w-full min-w-0 rounded-md border border-white/25 bg-black/40 px-2 py-1.5 text-sm text-white" />
                    <button type="button" className={presetBtn}
                      onClick={() => { setSelectedPresetId(pr.id); preset.applyStyle(pr.style); setPresetNote(t('widget.presetApplied')); }}>
                      {t('widget.addToRoom')}
                    </button>
                  </div>
                ))}
                {showPresets && (
                  <>
                    <button type="button" className={presetBtn} onClick={addToPreset}>{t('widget.addNewPreset')}</button>
                    <button type="button" disabled={!selectedPresetId}
                      className={`${presetBtn} ${selectedPresetId ? 'border-red-300/50 hover:bg-red-400/15' : 'opacity-40 cursor-not-allowed'}`}
                      onClick={deleteSelectedPreset}>{t('widget.deletePreset')}</button>
                  </>
                )}
                {presetNote && <div aria-live="polite" className="text-center text-xs font-medium text-emerald-300">{presetNote}</div>}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-5">
            {sections.map(section => (
              <section key={section.kind}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
                    {WIDGET_SECTION_LETTER[section.kind]}
                  </span>
                  {t(`widget.section.${section.kind}`)}
                </h3>
                {section.children}
              </section>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Preset swatches + any-colour picker, shared by the colour sections
const ColourSwatches = ({ label, value, onPick, allowed }: {
  label: string; value: string; onPick: (c: string) => void;
  allowed?: (c: string) => boolean;
}) => {
  const { t } = useTranslation();
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-white">
        {label} <span className="ml-1 font-mono text-xs font-normal text-white/60">{value}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {BOOK_PRESETS.map(c => {
          const locked = !!allowed && !allowed(c);
          return (
          <button key={c} type="button" disabled={locked} aria-label={`${label} ${c}`} aria-pressed={value.toLowerCase() === c}
            title={locked ? t('game.locked') : undefined}
            onClick={() => { if (!locked) onPick(c); }}
            className={`relative flex h-10 w-10 items-center justify-center rounded-full border ${value.toLowerCase() === c ? 'ring-2 ring-white' : 'border-white/40'} ${locked ? 'cursor-not-allowed opacity-50' : ''}`}
            style={{ background: c }}>
            {locked && <Lock className="h-4 w-4 text-white" aria-hidden />}
          </button>
          );
        })}
        <label className="relative h-10 w-10 cursor-pointer overflow-hidden rounded-full border border-white/40"
          style={{ background: 'conic-gradient(red,orange,yellow,green,blue,purple,red)' }}>
          <input type="color" value={value} onChange={e => { if (!allowed || allowed(e.target.value)) onPick(e.target.value); }}
            className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label} ${t('book.colour.custom')}`} />
        </label>
      </div>
    </div>
  );
};

// Direct style/shape choices (the top-left button still cycles them)
const StyleOptions = ({ options }: {
  options: { id: string; label: string; selected: boolean; onPick: () => void; locked?: boolean }[];
}) => {
  const { t } = useTranslation();
  return (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {options.map(o => (
      <button key={o.id} type="button" disabled={o.locked} aria-pressed={o.selected}
        title={o.locked ? t('game.locked') : undefined}
        onClick={() => { if (!o.locked) o.onPick(); }}
        className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm leading-tight text-white ${o.selected ? 'border-white bg-white/15 font-semibold ring-1 ring-white' : 'border-white/30 bg-white/5'} ${o.locked ? 'cursor-not-allowed opacity-55' : ''}`}>
        {o.locked && <Lock className="h-4 w-4 shrink-0" aria-hidden />}
        {o.label}
      </button>
    ))}
  </div>
  );
};


// --- Shared pattern + perspective controls for every room icon ---
// The prayer mat was the example: every icon (dhikr, books, calendar,
// clock, headphones) gets the same A Patterns section in its centred
// settings screen and the same perspective changer in C Styles /
// shapes — viewpoint (above / behind / left / right), a depth slider,
// and a bottom-left drag handle on the icon itself whose first
// movement locks the axis (sideways = viewpoint only, up/down =
// depth only), exactly like the mat.
type WidgetPattern = 'none' | 'dots' | 'grid' | 'diagonal' | 'diamonds' | 'waves' | 'rings' | 'sparkle';
const WIDGET_PATTERNS: WidgetPattern[] = ['none', 'dots', 'grid', 'diagonal', 'diamonds', 'waves', 'rings', 'sparkle'];
const patternCss = (pattern: WidgetPattern, colour: string): React.CSSProperties => {
  switch (pattern) {
    case 'dots': return { backgroundImage: `radial-gradient(circle, ${colour} 1.7px, transparent 1.9px)`, backgroundSize: '12px 12px' };
    case 'grid': return { backgroundImage: `linear-gradient(${colour} 1.4px, transparent 1.4px), linear-gradient(90deg, ${colour} 1.4px, transparent 1.4px)`, backgroundSize: '13px 13px' };
    case 'diagonal': return { backgroundImage: `repeating-linear-gradient(45deg, ${colour} 0 3px, transparent 3px 11px)` };
    case 'diamonds': return { backgroundImage: `linear-gradient(45deg, transparent 46%, ${colour} 46% 54%, transparent 54%), linear-gradient(-45deg, transparent 46%, ${colour} 46% 54%, transparent 54%)`, backgroundSize: '16px 16px' };
    case 'waves': return { backgroundImage: `repeating-radial-gradient(circle at 50% 120%, transparent 0 7px, ${colour} 7px 9px, transparent 9px 16px)`, backgroundSize: '22px 14px' };
    case 'rings': return { backgroundImage: `radial-gradient(circle, transparent 3.5px, ${colour} 3.5px 5px, transparent 5.5px)`, backgroundSize: '17px 17px' };
    case 'sparkle': return { backgroundImage: `radial-gradient(circle, ${colour} 1.2px, transparent 1.4px), radial-gradient(circle, ${colour} 2.2px, transparent 2.4px)`, backgroundSize: '13px 13px, 26px 26px', backgroundPosition: '0 0, 7px 9px' };
    default: return {};
  }
};
const PatternOptions = ({ value, baseColour, patternColour, onPick, allowed }: {
  value: WidgetPattern; baseColour: string; patternColour: string; onPick: (p: WidgetPattern) => void;
  allowed?: WidgetPattern[];
}) => {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-4 gap-2">
      {WIDGET_PATTERNS.map(id => {
        const locked = !!allowed && !allowed.includes(id);
        return (
        <button key={id} type="button" disabled={locked} aria-label={t(`widget.pattern.${id}`)} title={locked ? t('game.locked') : t(`widget.pattern.${id}`)}
          aria-pressed={value === id} onClick={() => { if (!locked) onPick(id); }}
          className={`relative flex h-16 flex-col overflow-hidden rounded-md border ${value === id ? 'ring-2 ring-white border-white' : 'border-white/40'} ${locked ? 'cursor-not-allowed opacity-55' : ''}`}>
          {locked && <Lock className="absolute left-1/2 top-1/2 z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-white" aria-hidden />}
          <span className="block min-h-0 w-full flex-1" style={{ backgroundColor: baseColour, ...patternCss(id, patternColour) }} />
          <span className="w-full truncate bg-black/40 px-0.5 py-0.5 text-[10px] leading-tight text-white">{t(`widget.pattern.${id}`)}</span>
        </button>
        );
      })}
    </div>
  );
};
// Pattern layer clipped to the icon's silhouette, drawn over its artwork
const PatternOverlay = ({ pattern, colour, clipPath, borderRadius, style }: {
  pattern: WidgetPattern; colour: string; clipPath?: string; borderRadius?: string; style?: React.CSSProperties;
}) => pattern === 'none' ? null : (
  <div aria-hidden className="pointer-events-none absolute inset-0"
    style={{ ...patternCss(pattern, colour), clipPath, borderRadius, opacity: 0.5, mixBlendMode: 'overlay', ...style }} />
);
// SVG tile for the sound designs: the pattern is painted INTO the hard
// parts of the object itself (headphone band + arms, earbud head + stem,
// sport hook + disc face, speaker body, wired buds + remote + cable) —
// never an ellipse/rect overlay in the space around the object, and
// never on the soft ear cushions / silicone tips / grilles.
const SoundPatternDef = ({ id, pattern, colour }: { id: string; pattern: WidgetPattern; colour: string }) => {
  if (pattern === 'none') return null;
  const tile = (w: number, h: number, body: React.ReactNode) => (
    <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">{body}</pattern>
  );
  switch (pattern) {
    case 'dots': return tile(12, 12, <g fill={colour}><circle cx="3" cy="3" r="1.8" /><circle cx="9" cy="9" r="1.8" /></g>);
    case 'grid': return tile(13, 13, <path d="M0 0.8 H13 M0.8 0 V13" stroke={colour} strokeWidth="1.5" fill="none" />);
    case 'diagonal': return tile(11, 11, <path d="M-2 13 L13 -2 M-2 2 L2 -2 M9 13 L13 9" stroke={colour} strokeWidth="3" fill="none" />);
    case 'diamonds': return tile(16, 16, <path d="M8 0 L16 8 L8 16 L0 8 Z" stroke={colour} strokeWidth="1.7" fill="none" />);
    case 'waves': return tile(22, 14, <path d="M0 10 Q5.5 4 11 10 T22 10" stroke={colour} strokeWidth="1.9" fill="none" />);
    case 'rings': return tile(17, 17, <circle cx="8.5" cy="8.5" r="4.6" stroke={colour} strokeWidth="1.7" fill="none" />);
    case 'sparkle': return tile(16, 16, <g fill={colour}><path d="M8 2 L9.5 6.5 L14 8 L9.5 9.5 L8 14 L6.5 9.5 L2 8 L6.5 6.5 Z" /><circle cx="0" cy="0" r="1.1" /><circle cx="16" cy="16" r="1.1" /></g>);
    default: return null;
  }
};

type WidgetPov = 'above' | 'behind' | 'left' | 'right';
const WIDGET_POVS: WidgetPov[] = ['above', 'behind', 'left', 'right'];
const WIDGET_POV_AROUND: WidgetPov[] = ['left', 'behind', 'right'];
// MASTER (2.5D): continuous rotationX/rotationY, axis-locked POV drag.
// pov/depth are derived for the beads camera + digital frame + old saves.
const clampAngle = (a: number) => Math.min(70, Math.max(-70, a));
const povFromAngles = (rx: number, ry: number): WidgetPov =>
  Math.max(Math.abs(rx), Math.abs(ry)) < 4 ? 'above'
  : Math.abs(ry) > Math.abs(rx) ? (ry > 0 ? 'left' : 'right') : 'behind';
const depthFromAngles = (rx: number, ry: number) =>
  Math.round(Math.min(100, Math.max(Math.abs(rx), Math.abs(ry)) / 70 * 100));
const anglesForPov = (pov: WidgetPov, depth: number): [number, number] => {
  const a = 6 + depth * 0.58;
  return pov === 'above' ? [0, 0] : pov === 'behind' ? [a, 0]
    : pov === 'left' ? [a * 0.45, a] : [a * 0.45, -a];
};
const useWidgetPerspective = (id: string, roomId?: string) => {
  const key = roomId ? widgetPerspKey(id, roomId) : `widget-perspective-${id}-v1`;
  const load = () => {
    try {
      const raw = localStorage.getItem(key)
        ?? (roomId ? localStorage.getItem(`widget-perspective-${id}-v1`) : null);
      return JSON.parse(raw || '{}');
    } catch { return {}; }
  };
  const initAngles = (): [number, number] => {
    const v = load();
    if (Number.isFinite(v.rotX) && Number.isFinite(v.rotY)) return [clampAngle(v.rotX), clampAngle(v.rotY)];
    const pov = WIDGET_POVS.includes(v.pov) ? v.pov : 'above';
    const depth = typeof v.depth === 'number' && Number.isFinite(v.depth) ? Math.min(100, Math.max(0, v.depth)) : 55;
    return anglesForPov(pov, depth);
  };
  const [[rotX, rotY], setAngles] = useState<[number, number]>(initAngles);
  const pov = povFromAngles(rotX, rotY);
  const depth = depthFromAngles(rotX, rotY);
  const saveAngles = (rx: number, ry: number) => {
    try { localStorage.setItem(key, JSON.stringify({ pov: povFromAngles(rx, ry), depth: depthFromAngles(rx, ry), rotX: rx, rotY: ry })); } catch { /* ignore */ }
  };
  const setAndSave = (rx: number, ry: number) => { const a: [number, number] = [clampAngle(rx), clampAngle(ry)]; setAngles(a); saveAngles(a[0], a[1]); };
  const pickPov = (p: WidgetPov) => { const [rx, ry] = anglesForPov(p, p === 'above' ? 0 : Math.max(depth, 55)); setAndSave(rx, ry); };
  const pickDepth = (d: number, p: WidgetPov = pov) => {
    const nd = Math.min(100, Math.max(0, Math.round(d)));
    const [rx, ry] = anglesForPov(p === 'above' ? 'behind' : p, nd);
    setAndSave(rx, ry);
  };
  // Axis-lock: >6px first movement locks horizontal (rotationY only)
  // or vertical (rotationX only) until release. 1px = 0.5deg.
  const dragRef = useRef<{ x: number; y: number; rotX: number; rotY: number; axis: 'x' | 'y' | null } | null>(null);
  const handleProps = {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation(); e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      dragRef.current = { x: e.clientX, y: e.clientY, rotX, rotY, axis: null };
      revealControls(e.currentTarget as HTMLElement);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = dragRef.current;
      if (!start) return;
      e.stopPropagation(); e.preventDefault();
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= 6) return;
        start.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (start.axis === 'x') setAndSave(start.rotX, start.rotY - dx * 0.5);
      else setAndSave(start.rotX - dy * 0.5, start.rotY);
    },
    onPointerUp: (e: React.PointerEvent) => { e.stopPropagation(); dragRef.current = null; },
    onPointerCancel: (e: React.PointerEvent) => { e.stopPropagation(); dragRef.current = null; },
    onKeyDown: (e: React.KeyboardEvent) => {
      const step = 5;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        setAndSave(rotX + (e.key === 'ArrowUp' ? step : -step), rotY);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); e.stopPropagation();
        setAndSave(rotX, rotY + (e.key === 'ArrowLeft' ? step : -step));
      }
    },
  };
  const transform = rotX === 0 && rotY === 0 ? undefined
    : `perspective(420px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
  const apply = (p: WidgetPov, d: number, rx?: number, ry?: number) => {
    if (Number.isFinite(rx) && Number.isFinite(ry)) setAndSave(rx as number, ry as number);
    else { const [ax, ay] = anglesForPov(p, d); setAndSave(ax, ay); }
  };
  const saved = { pov, depth, rotX, rotY };
  return { pov, depth, rotX, rotY, saved, pickPov, pickDepth, apply, transform, handleProps };
};
type WidgetPerspective = ReturnType<typeof useWidgetPerspective>;
const PerspectiveHandle = ({ persp, btn }: { persp: WidgetPerspective; btn: string }) => {
  const { t } = useTranslation();
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  return (
    <button type="button" aria-label={t('widget.perspective.drag')} title={t('widget.perspective.drag')}
      className={`${btn} -bottom-2 -left-2 cursor-grab active:cursor-grabbing`}
      style={{ touchAction: 'none' }}
      onMouseDown={stop} onTouchStart={touchStop} onClick={stop} {...persp.handleProps}>
      <Move3d className="w-3 h-3" />
    </button>
  );
};
const PerspectiveControls = ({ persp, idPrefix }: { persp: WidgetPerspective; idPrefix: string }) => {
  const { t } = useTranslation();
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-white">{t('widget.perspective')}</div>
      <StyleOptions options={WIDGET_POVS.map(pov => ({
        id: pov, label: t(`mat.pov.${pov}`), selected: persp.pov === pov, onPick: () => persp.pickPov(pov),
      }))} />
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-sm font-medium text-white">
          <label htmlFor={`${idPrefix}-depth`}>{t('widget.perspective.depth')}</label>
          <span className="font-mono text-xs text-white/60">{persp.depth}%</span>
        </div>
        <input id={`${idPrefix}-depth`} type="range" min={0} max={100} step={1} value={persp.depth}
          aria-label={t('widget.perspective.depth')}
          onChange={e => persp.pickDepth(Number(e.target.value), persp.pov === 'above' ? 'behind' : persp.pov)}
          className="w-full accent-white" />
        <p className="mt-1 text-xs leading-tight text-white/60">{t('widget.perspective.hint')}</p>
      </div>
    </div>
  );
};
// 2.5D: original art warped by perspective + extruded silhouette
// thickness (darker back layers offset opposite the near edge).
// At 0,0 there are no layers and no transform: identical to original.
const PerspectiveWrap = ({ persp, children }: { persp: WidgetPerspective; children: React.ReactNode }) => {
  const { rotX, rotY } = persp;
  if (rotX === 0 && rotY === 0) return <>{children}</>;
  const dx = -Math.sin(rotY * Math.PI / 180) * 9;
  const dy = -Math.sin(rotX * Math.PI / 180) * 9;
  return (
    <div className="relative inline-block" style={{ transform: persp.transform, transformOrigin: 'center center' }}>
      {[1, 0.75, 0.5, 0.25].map(f => (
        <div key={f} aria-hidden className="pointer-events-none absolute inset-0"
          style={{ transform: `translate(${dx * f}px, ${dy * f}px)`, filter: 'brightness(0.5) saturate(0.8)' }}>
          {children}
        </div>
      ))}
      <div className="relative">{children}</div>
    </div>
  );
};

// Isolated Clock widget — its 1s timer only re-renders this component, not the entire tree
// Clock styles restarted from Iman's reference sheet: round wall clock
// (top-left), black digital alarm, gold pocket watch with chain, arm/
// wrist watch, twin-bell alarm, long grandfather clock, cuckoo house
// and the prayer hourglass (mantel clock removed at Iman's request).
// Three separate colour choices: the rim/bezel AROUND the white face
// (with the A patterns), the STRUCTURE around it (brown case / house /
// strap / digital casing) and the ticking metal parts under it
// (pendulum, weights, chain, bells, buckle). A material (leather, wood,
// stone, bricks, solid, shiny, glass) can cover the structure parts —
// never the white face and never the rim around it. Each white face
// has its own dark mode: black circle, light numerals/hands/ticks.
type ClockFormat = 'round' | 'digital' | 'pocket' | 'wrist' | 'alarm' | 'grandfather' | 'cuckoo' | 'hourglass';
const CLOCK_CYCLE: ClockFormat[] = ['round', 'digital', 'pocket', 'wrist', 'alarm', 'grandfather', 'cuckoo', 'hourglass'];
// Natural rim colour per style (used until Iman picks a rim colour)
const CLOCK_RIM_NATURAL: Record<ClockFormat, string> = {
  round: '#c0392b', digital: '#c0392b', pocket: '#c9a227', wrist: '#c9a227',
  alarm: '#c0392b', grandfather: '#8a6d2f', cuckoo: '#7a4a21', hourglass: '#5d3a1a',
};
// Natural structure colour (case / house / strap / casing / pillars)
const CLOCK_BODY_NATURAL: Record<ClockFormat, string> = {
  round: '#3a3a3a', digital: '#3c4048', pocket: '#8a6d2f', wrist: '#6b4226',
  alarm: '#c0c6cc', grandfather: '#5d3a1a', cuckoo: '#5d3a1a', hourglass: '#412712',
};
// Natural ticking/metal colour (pendulum, weights, chain, bells, buckle)
const CLOCK_ACCENT_NATURAL: Record<ClockFormat, string> = {
  round: '#c9a227', digital: '#7ee787', pocket: '#c9a227', wrist: '#c9a227',
  alarm: '#c0c6cc', grandfather: '#c9a227', cuckoo: '#b07a3f', hourglass: '#c9a227',
};
type ClockMaterial = 'none' | 'leather' | 'wood' | 'stone' | 'bricks' | 'solid' | 'shiny' | 'glass';
const clockMaterialCss = (m: ClockMaterial): React.CSSProperties => {
  switch (m) {
    case 'leather': return { backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.35) 1.4px, rgba(255,255,255,0.10) 1.8px, transparent 2.6px)', backgroundSize: '9px 9px' };
    case 'wood': return { backgroundImage: 'repeating-linear-gradient(178deg, rgba(0,0,0,0.32) 0 1.6px, transparent 1.6px 7px, rgba(255,255,255,0.14) 7px 8.6px, transparent 8.6px 13px)' };
    case 'stone': return { backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.35) 1px, transparent 1.6px), linear-gradient(35deg, transparent 46%, rgba(0,0,0,0.35) 46% 52%, transparent 52%), linear-gradient(-55deg, transparent 60%, rgba(0,0,0,0.30) 60% 65%, transparent 65%)', backgroundSize: '11px 11px, 26px 26px, 30px 30px' };
    case 'bricks': return { backgroundImage: 'linear-gradient(rgba(0,0,0,0.5) 2px, transparent 2px), linear-gradient(90deg, rgba(0,0,0,0.5) 2px, transparent 2px)', backgroundSize: '22px 11px' };
    case 'shiny': return { backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.75), rgba(255,255,255,0.05) 42%, rgba(0,0,0,0.30))' };
    case 'glass': return { backgroundImage: 'linear-gradient(135deg, rgba(223,242,251,0.9), rgba(160,210,235,0.35) 45%, rgba(255,255,255,0.65) 60%, rgba(140,190,215,0.45))' };
    default: return {};
  }
};
const CLOCK_MATERIALS: ClockMaterial[] = ['none', 'leather', 'wood', 'stone', 'bricks', 'solid', 'shiny', 'glass'];
const clockShade = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
};
// Material texture tile painted over the structure parts only (black /
// white shading so it works over any structure colour). Shiny and
// glass use the gradient instead; solid is flat colour, no texture.
const ClockMaterialDef = ({ id, gradId, material }: { id: string; gradId: string; material: ClockMaterial }) => (<>
  <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
    {material === 'glass' ? (<>
      <stop offset="0%" stopColor="#dff2fb" stopOpacity="0.75" />
      <stop offset="35%" stopColor="#bfe3f2" stopOpacity="0.25" />
      <stop offset="55%" stopColor="#ffffff" stopOpacity="0.55" />
      <stop offset="100%" stopColor="#9fc9dd" stopOpacity="0.35" />
    </>) : (<>
      <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
      <stop offset="38%" stopColor="#ffffff" stopOpacity="0.08" />
      <stop offset="62%" stopColor="#000000" stopOpacity="0.05" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
    </>)}
  </linearGradient>
  {material === 'leather' && (
    <pattern id={id} width="13" height="13" patternUnits="userSpaceOnUse">
      <g fill="rgba(255,255,255,0.07)" stroke="rgba(0,0,0,0.30)" strokeWidth="0.8">
        <circle cx="3.5" cy="3.5" r="3" /><circle cx="10" cy="9.5" r="3.2" />
        <circle cx="10.5" cy="1.5" r="2.2" /><circle cx="1.5" cy="10.5" r="2.2" />
      </g>
      <g fill="rgba(0,0,0,0.35)"><circle cx="6.5" cy="6.5" r="0.7" /><circle cx="0" cy="0" r="0.7" /><circle cx="13" cy="13" r="0.7" /></g>
    </pattern>)}
  {material === 'wood' && (
    <pattern id={id} width="38" height="17" patternUnits="userSpaceOnUse">
      <g fill="none" stroke="rgba(0,0,0,0.30)" strokeWidth="1.3">
        <path d="M0 3 Q10 1 19 3 T38 3" /><path d="M0 9 Q12 12 22 9 T38 9" /><path d="M0 15 Q9 13 20 15 T38 15" />
      </g>
      <path d="M0 6 Q14 8 38 6" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.6" />
      <ellipse cx="27" cy="12" rx="3.4" ry="1.8" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="1.1" />
    </pattern>)}
  {material === 'stone' && (
    <pattern id={id} width="29" height="29" patternUnits="userSpaceOnUse">
      <g fill="rgba(255,255,255,0.06)" stroke="rgba(0,0,0,0.32)" strokeWidth="1.1">
        <path d="M1 8 L9 2 L17 6 L15 14 L5 15 Z" /><path d="M17 6 L27 3 L29 12 L21 16 L15 14 Z" />
        <path d="M5 15 L15 14 L18 23 L10 28 L2 24 Z" /><path d="M15 14 L21 16 L27 22 L22 29 L18 23 Z" />
      </g>
      <g fill="rgba(0,0,0,0.30)"><circle cx="8" cy="20" r="0.9" /><circle cx="24" cy="9" r="0.8" /><circle cx="14" cy="4" r="0.7" /></g>
    </pattern>)}
  {material === 'bricks' && (
    <pattern id={id} width="34" height="18" patternUnits="userSpaceOnUse">
      <g fill="rgba(255,255,255,0.05)" stroke="rgba(0,0,0,0.45)" strokeWidth="2">
        <rect x="-1" y="-1" width="18" height="10" /><rect x="17" y="-1" width="18" height="10" />
        <rect x="-10" y="8" width="18" height="10" /><rect x="8" y="8" width="18" height="10" /><rect x="26" y="8" width="18" height="10" />
      </g>
    </pattern>)}
</>);
const normalizeClockFormat = (v: unknown): ClockFormat => {
  if ((CLOCK_CYCLE as string[]).includes(v as string)) return v as ClockFormat;
  if (v === 'mantel') return 'grandfather'; // mantel clock removed
  // Old formats before the restart
  if (v === 'round-analog' || v === 'round') return 'round';
  if (v === 'square-digital' || v === 'round-digital' || v === 'square-text') return 'digital';
  return 'round';
};
const LEGACY_CLOCK_RIM: Record<string, string> = {
  black: '#171717', white: '#f5f0e6', gold: '#d4af37', transparent: '#9ca3af',
};

const ADHAN_OPTIONS = [
  { id: 'madinah', labelKey: 'clock.adhan.madinah', src: '/sounds/adhan-madinah.mp3' },
  { id: 'azeez', label: 'Aaqib Azeez', src: '/sounds/adhan-azeez.mp3' },
  { id: 'beautiful', labelKey: 'clock.adhan.beautiful', src: '/sounds/adhan-beautiful.mp3' },
] as const;
type AdhanId = typeof ADHAN_OPTIONS[number]['id'];
interface ClockAlarmPrefs { alarm: boolean; movement: boolean; adhan: AdhanId }
const loadClockAlarmPrefs = (): ClockAlarmPrefs => {
  try {
    const v = JSON.parse(localStorage.getItem('clock-alarm-v1') || '{}');
    return { alarm: v.alarm === true, movement: v.movement !== false,
      adhan: ADHAN_OPTIONS.some(o => o.id === v.adhan) ? v.adhan : 'madinah' };
  } catch { return { alarm: false, movement: true, adhan: 'madinah' }; }
};

const ClockWidget = React.memo(({ roomId, position, scale, rotation, isDragging, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string;
  position: Position;
  scale: number;
  rotation: number;
  isDragging: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void;
  onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t, language } = useTranslation();
  const [time, setTime] = useState(new Date());
  const load = (): WidgetStyle => {
    const v = loadWidgetStyle('clock', roomId);
    if (Object.keys(v).length) return v;
    try {
      const pat = JSON.parse(localStorage.getItem('clock-pattern-v1') || '{}');
      return { format: localStorage.getItem('clock-format-v1'), colour: localStorage.getItem('clock-colour-v1'),
        pattern: pat.pattern, patternColour: pat.colour };
    } catch { return {}; }
  };
  const [format, setFormat] = useState<ClockFormat>(() => normalizeClockFormat(load().format));
  // Rim colour override; null = the style's natural rim colour. A colour
  // chosen before the restart (black/white/gold/transparent) carries over.
  const [rimColour, setRimColour] = useState<string | null>(() => {
    const v = load();
    if (typeof v.rimColour === 'string' && /^#[0-9a-f]{6}$/i.test(v.rimColour)) return v.rimColour;
    if (v.rimColour === null && 'rimColour' in v) return null;
    return typeof v.colour === 'string' ? LEGACY_CLOCK_RIM[v.colour] ?? null : null;
  });
  const [faceDark, setFaceDark] = useState<boolean>(() => load().faceDark === true);
  // Extra colours: structure (case/strap/casing), ticking metal parts
  // (pendulum/weights/chain/bells/buckle), digital numbers; null =
  // the style's natural colour. Material covers the structure only.
  const hexOrNull = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
  const [bodyColour, setBodyColour] = useState<string | null>(() => hexOrNull(load().bodyColour));
  const [accentColour, setAccentColour] = useState<string | null>(() => hexOrNull(load().accentColour));
  const [digitColour, setDigitColour] = useState<string | null>(() => hexOrNull(load().digitColour));
  const [material, setMaterial] = useState<ClockMaterial>(() => {
    const v = load().material;
    return CLOCK_MATERIALS.includes(v as ClockMaterial) ? v as ClockMaterial : 'none';
  });
  const [showSettings, setShowSettings] = useState(false);
  const [pattern, setPattern] = useState<WidgetPattern>(() => { const v = load(); return WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none'; });
  const [patternColour, setPatternColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0'; });
  const shop = useGameShop();
  const clockStylesFree = stylesUnlocked(shop, 'clocks');
  const clockPatternsFree = patternsUnlocked(shop, 'clocks');
  // Shop defaults: every clock style except hourglass / alarm /
  // digital, no pattern, brown for every colour setting.
  const CLOCK_FREE_FORMATS: ClockFormat[] = ['round', 'pocket', 'wrist', 'grandfather', 'cuckoo'];
  useEffect(() => {
    if (!clockStylesFree && !CLOCK_FREE_FORMATS.includes(format)) setFormat('round');
    if (!clockPatternsFree) {
      if (pattern !== 'none') setPattern('none');
      if (material !== 'none') setMaterial('none');
      if (!rimColour || !isBrown(rimColour)) setRimColour('#7c4a21');
      if (!bodyColour || !isBrown(bodyColour)) setBodyColour('#7c4a21');
      if (!accentColour || !isBrown(accentColour)) setAccentColour('#7c4a21');
      if (!digitColour || !isBrown(digitColour)) setDigitColour('#7c4a21');
      if (!isBrown(patternColour)) setPatternColour('#7c4a21');
      if (faceDark) setFaceDark(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockStylesFree, clockPatternsFree, format, pattern, material, rimColour, bodyColour, accentColour, digitColour, patternColour, faceDark]);
  const persp = useWidgetPerspective('clock', roomId);
  const saveStyle = (patch: WidgetStyle) => {
    try { localStorage.setItem(widgetStyleKey('clock', roomId), JSON.stringify({
      format, rimColour, faceDark, pattern, patternColour,
      bodyColour, accentColour, digitColour, material, __persp: persp.saved, ...patch })); } catch { /* ignore */ }
  };
  const pickPattern = (pat: WidgetPattern) => { if (!clockPatternsFree && pat !== 'none') return; setPattern(pat); saveStyle({ pattern: pat }); };
  const pickPatternColour = (c: string) => { if (!clockPatternsFree && !isBrown(c)) return; setPatternColour(c); saveStyle({ patternColour: c }); };
  const applyStyle = (v: WidgetStyle) => {
    const f = normalizeClockFormat(v.format);
    const rc = typeof v.rimColour === 'string' && /^#[0-9a-f]{6}$/i.test(v.rimColour) ? v.rimColour
      : typeof v.colour === 'string' ? LEGACY_CLOCK_RIM[v.colour] ?? null : null;
    const fd = v.faceDark === true;
    const bc = hexOrNull(v.bodyColour), ac = hexOrNull(v.accentColour), dc = hexOrNull(v.digitColour);
    const mat = CLOCK_MATERIALS.includes(v.material as ClockMaterial) ? v.material as ClockMaterial : 'none';
    const pat = WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none';
    const pc = /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0';
    setFormat(f); setRimColour(rc); setFaceDark(fd); setPattern(pat); setPatternColour(pc);
    setBodyColour(bc); setAccentColour(ac); setDigitColour(dc); setMaterial(mat);
    const pp = v.__persp as { pov?: WidgetPov; depth?: number; rotX?: number; rotY?: number } | undefined;
    if (pp && WIDGET_POVS.includes(pp.pov as WidgetPov)) persp.apply(pp.pov as WidgetPov, typeof pp.depth === 'number' ? pp.depth : 55, pp.rotX, pp.rotY);
    try { localStorage.setItem(widgetStyleKey('clock', roomId), JSON.stringify({ format: f, rimColour: rc, faceDark: fd, pattern: pat, patternColour: pc, bodyColour: bc, accentColour: ac, digitColour: dc, material: mat, __persp: pp })); } catch { /* ignore */ }
  };
  const [prefs, setPrefs] = useState<ClockAlarmPrefs>(loadClockAlarmPrefs);
  const [showMenu, setShowMenu] = useState(false);
  const [slots, setSlots] = useState<PrayerSlot[]>([]);
  const [testing, setTesting] = useState(false);
  // A prayer alert session: with the alarm on it lasts until the adhan
  // ends (or the user stops it); with the alarm off, 30 seconds.
  const [prayerAlert, setPrayerAlert] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const testTimerRef = useRef<number | null>(null);
  const testAudioRef = useRef<HTMLAudioElement | null>(null);
  const prayerAudioRef = useRef<HTMLAudioElement | null>(null);
  const prayerTimerRef = useRef<number | null>(null);
  const sessionKeyRef = useRef<string>('');
  const adhanKeyRef = useRef<string>('');
  const stoppedKeyRef = useRef<string>('');
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const updatePrefs = (patch: Partial<ClockAlarmPrefs>) => setPrefs(prev => {
    const next = { ...prev, ...patch };
    try { localStorage.setItem('clock-alarm-v1', JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  useEffect(() => { fetchTodayPrayers().then(setSlots).catch(() => {}); }, []);
  const offset = prayerOffsetMinutes();
  const nowMinutes = time.getHours() * 60 + time.getMinutes();
  const activePrayer = slots.find(sl => ((sl.minutes + offset) % 1440 + 1440) % 1440 === nowMinutes);
  // Prayer hourglass: sand runs from the previous prayer to the next one.
  // Top sand = time still left, bottom sand = time already passed (half
  // way between Maghrib and Isha both bulbs hold the same amount). At the
  // prayer itself the existing alert above fires (movement + adhan if on)
  // and the glass flips over for the next interval.
  const hourglass = (() => {
    if (!slots.length) return null;
    const adj = slots.map(sl => ({ name: sl.name, sec: (((sl.minutes + offset) % 1440 + 1440) % 1440) * 60 }))
      .sort((a, b) => a.sec - b.sec);
    const nowSec = time.getHours() * 3600 + time.getMinutes() * 60 + time.getSeconds();
    let prev = { name: adj[adj.length - 1].name, sec: adj[adj.length - 1].sec - 86400 };
    let next = { name: adj[0].name, sec: adj[0].sec + 86400 };
    for (const sl of adj) {
      if (sl.sec <= nowSec) prev = sl;
      if (sl.sec > nowSec) { next = sl; break; }
    }
    const total = Math.max(1, next.sec - prev.sec);
    const elapsed = Math.min(1, Math.max(0, (nowSec - prev.sec) / total));
    return { prevName: prev.name, nextName: next.name, elapsed, remainingSec: Math.max(0, next.sec - nowSec), key: `${next.name}-${next.sec}` };
  })();
  const [flipping, setFlipping] = useState(false);
  const hourglassKeyRef = useRef<string>('');
  useEffect(() => {
    if (!hourglass) return;
    if (hourglassKeyRef.current && hourglassKeyRef.current !== hourglass.key) {
      // A prayer just arrived: flip the glass for the next interval
      setFlipping(true);
      const id = window.setTimeout(() => setFlipping(false), 1250);
      hourglassKeyRef.current = hourglass.key;
      return () => window.clearTimeout(id);
    }
    hourglassKeyRef.current = hourglass.key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hourglass?.key]);
  // Test preview forces the movement so people can see it even before
  // turning movement on; the adhan only plays in the test if alarm is on.
  const moving = (prayerAlert && prefs.movement) || testing;
  const clearPrayerTimer = () => {
    if (prayerTimerRef.current !== null) { window.clearTimeout(prayerTimerRef.current); prayerTimerRef.current = null; }
  };
  const scheduleAlertEnd = (ms: number, onEnd?: () => void) => {
    clearPrayerTimer();
    prayerTimerRef.current = window.setTimeout(() => {
      prayerTimerRef.current = null;
      if (onEnd) onEnd(); else setPrayerAlert(false);
    }, Math.max(0, ms));
  };
  // User stop (clicking the clock, Stop button, turning the alarm off,
  // previewing/testing another voice): silence the adhan and end the
  // movement, and don't restart this prayer again within its minute.
  const stopPrayerAlert = () => {
    clearPrayerTimer();
    const audio = prayerAudioRef.current;
    prayerAudioRef.current = null;
    audio?.pause();
    if (audio && audioRef.current === audio) audioRef.current = null;
    if (sessionKeyRef.current) stoppedKeyRef.current = sessionKeyRef.current;
    setPrayerAlert(false);
  };
  useEffect(() => {
    if (!activePrayer) return;
    if (!prefs.alarm && !prefs.movement) return;
    const key = `${new Date().toDateString()}-${activePrayer.name}`;
    if (stoppedKeyRef.current === key) return;
    const elapsedMs = new Date().getSeconds() * 1000;
    if (sessionKeyRef.current !== key) {
      sessionKeyRef.current = key;
      // Alarm off: move for 30 seconds from the prayer time. Joining
      // after that window (e.g. entering the room late) doesn't start it.
      if (!prefs.alarm && elapsedMs >= 30000) return;
      setPrayerAlert(true);
      if (!prefs.alarm) scheduleAlertEnd(30000 - elapsedMs);
    }
    if (!prefs.alarm || adhanKeyRef.current === key) return;
    const src = ADHAN_OPTIONS.find(o => o.id === prefs.adhan)?.src;
    if (!src) return;
    adhanKeyRef.current = key;
    clearPrayerTimer();
    setPrayerAlert(true);
    audioRef.current?.pause();
    const audio = new Audio(src);
    audioRef.current = audio;
    prayerAudioRef.current = audio;
    // Movement lasts until the adhan is over...
    audio.onended = () => {
      if (sessionKeyRef.current !== key || prayerAudioRef.current !== audio) return;
      clearPrayerTimer();
      prayerAudioRef.current = null;
      if (audioRef.current === audio) audioRef.current = null;
      setPrayerAlert(false);
    };
    // ...with a duration-based safety stop in case 'ended' never fires
    audio.onloadedmetadata = () => {
      if (prayerAudioRef.current !== audio || !Number.isFinite(audio.duration)) return;
      const safetyStop = () => {
        if (prayerAudioRef.current !== audio) return;
        // Still playing (e.g. buffering stalled it): wait for the rest
        if (!audio.ended && !audio.paused && audio.currentTime < audio.duration) {
          scheduleAlertEnd((audio.duration - audio.currentTime + 2) * 1000, safetyStop);
          return;
        }
        prayerAudioRef.current = null;
        if (audioRef.current === audio) audioRef.current = null;
        setPrayerAlert(false);
      };
      scheduleAlertEnd((audio.duration - audio.currentTime + 2) * 1000, safetyStop);
    };
    audio.play().catch(() => {
      // Autoplay blocked / load failed: fall back to the 30-second
      // movement window instead of moving forever, and allow a retry
      // if the user toggles the alarm or picks another voice.
      if (sessionKeyRef.current !== key || prayerAudioRef.current !== audio) return;
      prayerAudioRef.current = null;
      if (audioRef.current === audio) audioRef.current = null;
      if (adhanKeyRef.current === key) adhanKeyRef.current = '';
      const remaining = 30000 - new Date().getSeconds() * 1000;
      if (remaining > 0) scheduleAlertEnd(remaining);
      else setPrayerAlert(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePrayer?.name, prefs.alarm, prefs.movement, prefs.adhan]);
  const setAlarm = (v: boolean) => {
    if (!v && prayerAlert) stopPrayerAlert();
    updatePrefs({ alarm: v });
  };
  const endTest = () => {
    if (testTimerRef.current !== null) { window.clearTimeout(testTimerRef.current); testTimerRef.current = null; }
    setTesting(false);
    // Only stop the adhan this test started, never a real prayer alarm
    testAudioRef.current?.pause();
    testAudioRef.current = null;
  };
  const startTest = () => {
    if (testing) { endTest(); return; }
    if (prayerAlert) stopPrayerAlert();
    audioRef.current?.pause();
    testAudioRef.current = null;
    if (prefs.alarm) {
      const src = ADHAN_OPTIONS.find(o => o.id === prefs.adhan)?.src;
      if (src) {
        const audio = new Audio(src);
        audioRef.current = audio;
        testAudioRef.current = audio;
        audio.play().catch(() => {});
      }
    }
    setTesting(true);
    testTimerRef.current = window.setTimeout(endTest, 5000);
  };
  useEffect(() => () => {
    if (testTimerRef.current !== null) window.clearTimeout(testTimerRef.current);
    testAudioRef.current?.pause();
    if (prayerTimerRef.current !== null) window.clearTimeout(prayerTimerRef.current);
    prayerAudioRef.current?.pause();
  }, []);
  const previewAdhan = (id: AdhanId) => {
    // Previewing a voice cancels any running test (without pausing here,
    // the pause below covers the test's audio too)
    if (testTimerRef.current !== null) { window.clearTimeout(testTimerRef.current); testTimerRef.current = null; }
    setTesting(false);
    testAudioRef.current = null;
    if (prayerAlert) stopPrayerAlert();
    updatePrefs({ adhan: id });
    audioRef.current?.pause();
    const audio = new Audio(ADHAN_OPTIONS.find(o => o.id === id)!.src);
    audioRef.current = audio;
    audio.play().catch(() => {});
  };
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const clockCycle = clockStylesFree ? CLOCK_CYCLE : CLOCK_FREE_FORMATS;
  const cycleFormat = () => {
    const next = clockCycle[(clockCycle.indexOf(format) + 1) % clockCycle.length] ?? 'round';
    setFormat(next); saveStyle({ format: next });
  };
  const nextFormat = clockCycle[(clockCycle.indexOf(format) + 1) % clockCycle.length] ?? 'round';
  const pickFormat = (f: ClockFormat) => { if (!clockStylesFree && !CLOCK_FREE_FORMATS.includes(f)) return; setFormat(f); saveStyle({ format: f }); };
  const brownOnly = (c: string | null) => clockPatternsFree || (c !== null && isBrown(c));
  const pickRimColour = (c: string | null) => { if (!brownOnly(c)) return; setRimColour(c); saveStyle({ rimColour: c }); };
  const pickFaceDark = (v: boolean) => { if (!clockPatternsFree && v) return; setFaceDark(v); saveStyle({ faceDark: v }); };
  const pickBodyColour = (c: string | null) => { if (!brownOnly(c)) return; setBodyColour(c); saveStyle({ bodyColour: c }); };
  const pickAccentColour = (c: string | null) => { if (!brownOnly(c)) return; setAccentColour(c); saveStyle({ accentColour: c }); };
  const pickDigitColour = (c: string | null) => { if (!brownOnly(c)) return; setDigitColour(c); saveStyle({ digitColour: c }); };
  const pickMaterial = (m: ClockMaterial) => { if (!clockPatternsFree && m !== 'none') return; setMaterial(m); saveStyle({ material: m }); };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  const rim = rimColour ?? CLOCK_RIM_NATURAL[format];
  const body = bodyColour ?? CLOCK_BODY_NATURAL[format];
  const accent = accentColour ?? CLOCK_ACCENT_NATURAL[format];
  const digits = digitColour ?? '#7ee787';
  // Solid material = one flat colour (no shading steps); glass = the
  // structure goes see-through with a glassy sheen over it.
  const bodyDark = material === 'solid' ? body : clockShade(body, -34);
  const accentDark = clockShade(accent, -36);
  const bodyOpacity = material === 'glass' ? 0.42 : 1;
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const sec = time.getSeconds(), min = time.getMinutes() + sec / 60, hr = (time.getHours() % 12) + min / 60;
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const clockPatId = `clock-pat-${uid}`;
  const clockMatId = `clock-mat-${uid}`;
  const clockMatGradId = `clock-matgrad-${uid}`;
  // Material overlay fill for structure shapes (never face / rim)
  const matFill = material === 'none' || material === 'solid' ? null
    : material === 'shiny' || material === 'glass' ? `url(#${clockMatGradId})` : `url(#${clockMatId})`;
  const faceBg = faceDark ? '#101014' : '#fff8ec';
  const faceFg = faceDark ? '#f5ecd7' : '#26221c';
  const timeLabel = time.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: false });
  // One clock face: rim ring (colour + pattern live ONLY here) around the
  // white/black circle, ticks/numerals and hands inside it.
  const face = (cx: number, cy: number, r: number, numerals: 'full' | 'roman' | 'quarters' | 'none' = 'full') => {
    const handLine = (angle: number, len: number, width: number, opacity = 1) => {
      const rad = (angle - 90) * Math.PI / 180;
      return <line x1={cx} y1={cy} x2={cx + len * Math.cos(rad)} y2={cy + len * Math.sin(rad)}
        stroke={faceFg} strokeWidth={width} strokeLinecap="round" opacity={opacity} />;
    };
    const roman = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill={rim} />
        <circle cx={cx} cy={cy} r={r} fill={pattern === 'none' ? 'none' : `url(#${clockPatId})`} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={Math.max(1, r * 0.03)} />
        <circle cx={cx} cy={cy} r={r * 0.84} fill={faceBg} stroke="rgba(0,0,0,0.25)" strokeWidth={Math.max(0.8, r * 0.02)} />
        {Array.from({ length: 12 }, (_, i) => {
          const rad = i * 30 * Math.PI / 180, big = i % 3 === 0;
          return <line key={i}
            x1={cx + r * (big ? 0.72 : 0.76) * Math.sin(rad)} y1={cy - r * (big ? 0.72 : 0.76) * Math.cos(rad)}
            x2={cx + r * 0.81 * Math.sin(rad)} y2={cy - r * 0.81 * Math.cos(rad)}
            stroke={faceFg} strokeWidth={big ? r * 0.045 : r * 0.025} opacity="0.85" />;
        })}
        {numerals !== 'none' && Array.from({ length: 12 }, (_, i) => {
          if (numerals === 'quarters' && i % 3 !== 0) return null;
          const rad = i * 30 * Math.PI / 180;
          return <text key={i} x={cx + r * 0.62 * Math.sin(rad)} y={cy - r * 0.62 * Math.cos(rad)}
            textAnchor="middle" dominantBaseline="central" fill={faceFg}
            fontSize={r * (numerals === 'roman' ? 0.2 : 0.26)} fontWeight="700" fontFamily="Georgia, serif">
            {numerals === 'roman' ? roman[i] : i === 0 ? 12 : i}
          </text>;
        })}
        {handLine(hr * 30, r * 0.46, r * 0.085)}
        {handLine(min * 6, r * 0.68, r * 0.055)}
        {handLine(sec * 6, r * 0.74, r * 0.022, 0.65)}
        <circle cx={cx} cy={cy} r={r * 0.055} fill={faceFg} />
      </g>
    );
  };
  const pendulum = (cx: number, topY: number, len: number, bobR: number) => (
    <g>
      <animateTransform attributeName="transform" type="rotate"
        values={`-9 ${cx} ${topY};9 ${cx} ${topY};-9 ${cx} ${topY}`} dur="2s" repeatCount="indefinite" />
      <line x1={cx} y1={topY} x2={cx} y2={topY + len} stroke={accentDark} strokeWidth="2" />
      <circle cx={cx} cy={topY + len + bobR * 0.6} r={bobR} fill={accent} stroke="rgba(0,0,0,0.35)" strokeWidth="1" />
    </g>
  );
  const hgElapsed = hourglass ? hourglass.elapsed : 0.5;
  const hgRemaining = 1 - hgElapsed;
  const hgLeft = hourglass ? hourglass.remainingSec : 0;
  const hgLeftLabel = `${Math.floor(hgLeft / 3600)}:${String(Math.floor(hgLeft / 60) % 60).padStart(2, '0')}:${String(hgLeft % 60).padStart(2, '0')}`;
  // Sand surfaces: top bulb drains to the neck, bottom pile grows.
  const hgTopY = 78 - hgRemaining * 46;           // surface of top sand
  const hgTopHalf = 6 + hgRemaining * 24;          // half-width at surface
  const hgPileY = 128 - hgElapsed * 40;            // apex of bottom pile
  const hgPileHalf = 8 + hgElapsed * 24;
  const iconArt = (
    <svg viewBox={format === 'grandfather' ? '0 0 84 168' : format === 'cuckoo' ? '0 0 112 156'
        : format === 'wrist' ? '0 0 84 182' : format === 'pocket' ? '0 0 156 124'
        : format === 'digital' ? '0 0 148 92'
        : format === 'hourglass' ? '0 0 100 150' : format === 'alarm' ? '0 0 124 128' : '0 0 124 124'}
      className={format === 'grandfather' ? 'h-[168px] w-[84px]' : format === 'cuckoo' ? 'h-[156px] w-[112px]'
        : format === 'wrist' ? 'h-[182px] w-[84px]' : format === 'pocket' ? 'h-[124px] w-[156px]'
        : format === 'digital' ? 'h-[92px] w-[148px]'
        : format === 'hourglass' ? 'h-[150px] w-[100px]' : format === 'alarm' ? 'h-[128px] w-[124px]' : 'h-[124px] w-[124px]'}
      role="img" aria-label={format === 'hourglass' && hourglass
        ? `${hourglass.nextName} ${hgLeftLabel}` : timeLabel}>
      <defs>
        <SoundPatternDef id={clockPatId} pattern={pattern} colour={patternColour} />
        <ClockMaterialDef id={clockMatId} gradId={clockMatGradId} material={material} />
        <linearGradient id={`clockGlass-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="35%" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      {format === 'round' && (<>
        {(bodyColour !== null || material !== 'none') && (<>
          <circle cx="62" cy="62" r="61" fill={body} fillOpacity={bodyOpacity} />
          {matFill && <circle cx="62" cy="62" r="61" fill={matFill} />}
        </>)}
        {face(62, 62, 58)}
      </>)}
      {format === 'digital' && (<>
        <line x1="26" y1="14" x2="26" y2="2" stroke={bodyDark} strokeWidth="4" strokeLinecap="round" />
        {/* grey casing around the red rim — structure colour + material */}
        <rect x="4" y="14" width="140" height="72" rx="14" fill={body} fillOpacity={bodyOpacity} />
        {matFill && <rect x="4" y="14" width="140" height="72" rx="14" fill={matFill} />}
        <rect x="12" y="22" width="124" height="56" rx="9" fill={rim} />
        <rect x="12" y="22" width="124" height="56" rx="9" fill={pattern === 'none' ? 'none' : `url(#${clockPatId})`} />
        <rect x="19" y="28" width="110" height="44" rx="6" fill={faceDark ? '#050807' : '#101613'} />
        <text x="74" y="50" textAnchor="middle" dominantBaseline="central" fill={digits}
          fontSize="33" fontWeight="700" fontFamily="'Courier New', monospace" letterSpacing="2">{timeLabel}</text>
        <text x="124" y="67" textAnchor="end" fill={digits} opacity="0.75"
          fontSize="10.5" fontFamily="'Courier New', monospace">{String(sec).padStart(2, '0')}</text>
      </>)}
      {format === 'pocket' && (<>
        {(bodyColour !== null || material !== 'none') && (<>
          <circle cx="62" cy="76" r="49" fill={body} fillOpacity={bodyOpacity} />
          {matFill && <circle cx="62" cy="76" r="49" fill={matFill} />}
        </>)}
        {/* chain links run from the bow ring, each link overlapping the
            next along one curve — connected, never floating apart */}
        {Array.from({ length: 13 }, (_, i) => {
          const t0 = i / 12;
          const x = (1 - t0) * (1 - t0) * 69 + 2 * (1 - t0) * t0 * 112 + t0 * t0 * 148;
          const y = (1 - t0) * (1 - t0) * 9 + 2 * (1 - t0) * t0 * 2 + t0 * t0 * 40;
          const dx = 2 * (1 - t0) * (112 - 69) + 2 * t0 * (148 - 112);
          const dy = 2 * (1 - t0) * (2 - 9) + 2 * t0 * (40 - 2);
          const ang = Math.atan2(dy, dx) * 180 / Math.PI + (i % 2 ? 55 : 0);
          return <ellipse key={i} cx={x} cy={y} rx="5.2" ry="3.3"
            transform={`rotate(${ang} ${x} ${y})`}
            fill="none" stroke={accent} strokeWidth="2.4" />;
        })}
        <circle cx="62" cy="14" r="9" fill="none" stroke={accent} strokeWidth="3.4" />
        <rect x="54" y="21" width="16" height="10" rx="3" fill={accent} stroke="rgba(0,0,0,0.3)" />
        {face(62, 76, 46)}
        <circle cx="62" cy="102" r="10" fill={faceBg} stroke={faceFg} strokeWidth="1" opacity="0.95" />
        <line x1="62" y1="102" x2={62 + 8 * Math.sin(sec * 6 * Math.PI / 180)}
          y2={102 - 8 * Math.cos(sec * 6 * Math.PI / 180)} stroke={faceFg} strokeWidth="1.4" strokeLinecap="round" />
      </>)}
      {format === 'wrist' && (<>
        {/* Proportions from Iman's two references: strap ~56% of the
            case diameter, each leather about as long as the case is
            wide (lower one a little longer, ending in the buckle).
            Pointed tip + holes on top, keeper loop + buckle below. */}
        <path d="M28 66 L29.5 18 Q42 4 54.5 18 L56 66 Z" fill={body} fillOpacity={bodyOpacity} stroke={bodyDark} strokeWidth="1.4" />
        <path d="M28 110 L56 110 L55 160 L29 160 Z" fill={body} fillOpacity={bodyOpacity} stroke={bodyDark} strokeWidth="1.4" />
        {matFill && (<>
          <path d="M28 66 L29.5 18 Q42 4 54.5 18 L56 66 Z" fill={matFill} />
          <path d="M28 110 L56 110 L55 160 L29 160 Z" fill={matFill} />
        </>)}
        <path d="M32 58 L33 20 M52 58 L51 20 M32 116 L32.5 156 M52 116 L51.5 156"
          stroke="rgba(255,240,214,0.75)" strokeWidth="1.5" strokeDasharray="3.4 2.6" fill="none" />
        {[20, 33, 46].map(y => <circle key={y} cx="42" cy={y} r="2.4" fill={bodyDark} />)}
        {/* lugs joining strap to case, as in both references */}
        <path d="M23 72 L29 59 L34 65 L29 78 Z M61 72 L55 59 L50 65 L55 78 Z M23 104 L29 117 L34 111 L29 98 Z M61 104 L55 117 L50 111 L55 98 Z"
          fill={accent} stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
        <rect x="27.5" y="138" width="29" height="7" rx="2.5" fill={bodyDark} fillOpacity={bodyOpacity} />
        <rect x="23" y="158" width="38" height="21" rx="7" fill="none" stroke={accent} strokeWidth="4" />
        <line x1="42" y1="160" x2="42" y2="174" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        <circle cx="42" cy="160" r="2.6" fill={accentDark} />
        <rect x="66.5" y="81" width="7" height="14" rx="2.5" fill={accent} stroke="rgba(0,0,0,0.3)" />
        {face(42, 88, 26, 'quarters')}
      </>)}
      {format === 'alarm' && (<>
        <path d="M34 34 Q62 6 90 34" fill="none" stroke={accentDark} strokeWidth="4" strokeLinecap="round" />
        <path d="M14 40 a17 13 0 0 1 30 -8 l-4 12 a17 13 0 0 1 -26 -4 Z" fill={body} fillOpacity={bodyOpacity} stroke="rgba(0,0,0,0.3)" />
        <path d="M110 40 a17 13 0 0 0 -30 -8 l4 12 a17 13 0 0 0 26 -4 Z" fill={body} fillOpacity={bodyOpacity} stroke="rgba(0,0,0,0.3)" />
        {matFill && (<>
          <path d="M14 40 a17 13 0 0 1 30 -8 l-4 12 a17 13 0 0 1 -26 -4 Z" fill={matFill} />
          <path d="M110 40 a17 13 0 0 0 -30 -8 l4 12 a17 13 0 0 0 26 -4 Z" fill={matFill} />
        </>)}
        <line x1="36" y1="112" x2="28" y2="126" stroke={accentDark} strokeWidth="4.4" strokeLinecap="round" />
        <line x1="88" y1="112" x2="96" y2="126" stroke={accentDark} strokeWidth="4.4" strokeLinecap="round" />
        {face(62, 74, 46)}
      </>)}
      {format === 'grandfather' && (<>
        <path d="M10 26 Q42 2 74 26 L74 40 L10 40 Z" fill={bodyDark} fillOpacity={bodyOpacity} />
        <rect x="12" y="38" width="60" height="52" fill={body} fillOpacity={bodyOpacity} stroke={bodyDark} strokeWidth="2" />
        <rect x="10" y="148" width="64" height="16" fill={body} fillOpacity={bodyOpacity} stroke={bodyDark} strokeWidth="2" />
        {matFill && (<>
          <path d="M10 26 Q42 2 74 26 L74 40 L10 40 Z" fill={matFill} />
          <rect x="12" y="38" width="60" height="52" fill={matFill} />
          <rect x="10" y="148" width="64" height="16" fill={matFill} />
        </>)}
        <circle cx="42" cy="10" r="4.6" fill={accent} />
        {face(42, 64, 25, 'roman')}
        <rect x="18" y="92" width="48" height="56" fill="#2c1c0e" stroke={bodyDark} strokeWidth="2" />
        <rect x="22" y="96" width="40" height="48" fill="rgba(190,220,235,0.14)" />
        {pendulum(42, 96, 34, 7)}
        <line x1="28" y1="96" x2="28" y2="126" stroke={accentDark} strokeWidth="1.6" />
        <rect x="24.5" y="126" width="7" height="14" rx="3" fill={accent} />
        <line x1="56" y1="96" x2="56" y2="120" stroke={accentDark} strokeWidth="1.6" />
        <rect x="52.5" y="120" width="7" height="14" rx="3" fill={accent} />
      </>)}
      {format === 'cuckoo' && (<>
        <path d="M6 44 L56 6 L106 44 L96 44 L56 16 L16 44 Z" fill={bodyDark} fillOpacity={bodyOpacity} />
        <path d="M18 42 h76 v52 h-76 Z" fill={body} fillOpacity={bodyOpacity} stroke={bodyDark} strokeWidth="2" />
        {matFill && (<>
          <path d="M6 44 L56 6 L106 44 L96 44 L56 16 L16 44 Z" fill={matFill} />
          <path d="M18 42 h76 v52 h-76 Z" fill={matFill} />
        </>)}
        <rect x="46" y="24" width="20" height="18" rx="8" fill={bodyDark} stroke={accent} strokeWidth="1.6" />
        {face(56, 68, 24, 'roman')}
        <line x1="34" y1="94" x2="34" y2="124" stroke={accentDark} strokeWidth="1.8" />
        <path d="M28 124 h12 l-3 18 h-6 Z" fill={accent} stroke={bodyDark} />
        <line x1="78" y1="94" x2="78" y2="118" stroke={accentDark} strokeWidth="1.8" />
        <path d="M72 118 h12 l-3 18 h-6 Z" fill={accent} stroke={bodyDark} />
        {pendulum(56, 94, 38, 6)}
      </>)}
      {format === 'hourglass' && (
        <g className={flipping ? 'hourglass-flip' : undefined} style={{ transformOrigin: '50px 78px' }}>
          <rect x="12" y="8" width="76" height="12" rx="4" fill={rim} />
          <rect x="12" y="8" width="76" height="12" rx="4" fill={pattern === 'none' ? 'none' : `url(#${clockPatId})`} />
          <rect x="12" y="136" width="76" height="12" rx="4" fill={rim} />
          <rect x="12" y="136" width="76" height="12" rx="4" fill={pattern === 'none' ? 'none' : `url(#${clockPatId})`} />
          <line x1="18" y1="20" x2="18" y2="136" stroke={body} strokeOpacity={bodyOpacity} strokeWidth="4" strokeLinecap="round" />
          <line x1="82" y1="20" x2="82" y2="136" stroke={body} strokeOpacity={bodyOpacity} strokeWidth="4" strokeLinecap="round" />
          {matFill && (<>
            <line x1="18" y1="20" x2="18" y2="136" stroke={matFill} strokeWidth="4" strokeLinecap="round" />
            <line x1="82" y1="20" x2="82" y2="136" stroke={matFill} strokeWidth="4" strokeLinecap="round" />
          </>)}
          {/* glass bulbs */}
          <path d="M26 22 Q26 62 46 74 Q50 76.5 54 74 Q74 62 74 22 Z" fill="rgba(200,228,240,0.18)" stroke="rgba(120,150,165,0.65)" strokeWidth="1.6" />
          <path d="M26 134 Q26 94 46 82 Q50 79.5 54 82 Q74 94 74 134 Z" fill="rgba(200,228,240,0.18)" stroke="rgba(120,150,165,0.65)" strokeWidth="1.6" />
          {/* top sand: what is left until the next prayer */}
          {hgRemaining > 0.003 && (
            <path d={`M${50 - hgTopHalf} ${hgTopY} Q50 ${hgTopY + 5} ${50 + hgTopHalf} ${hgTopY} L53 75 L47 75 Z`}
              fill="#e3a008" />
          )}
          {/* falling stream + grains, one drip per second */}
          {hgRemaining > 0.003 && (<>
            <line x1="50" y1="76" x2="50" y2={hgPileY} stroke="#e3a008" strokeWidth="1.7" strokeDasharray="3 3" />
            {[0, 1, 2].map(i => (
              <circle key={i} cx="50" r="1.5" fill="#f2b01e">
                <animate attributeName="cy" values={`78;${Math.max(80, hgPileY)}`}
                  dur="1s" begin={`${i * 0.33}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="1;1;0" dur="1s" begin={`${i * 0.33}s`} repeatCount="indefinite" />
              </circle>
            ))}
          </>)}
          {/* bottom sand: time already passed in this interval */}
          {hgElapsed > 0.003 && (
            <path d={`M${50 - hgPileHalf} 133 Q50 ${hgPileY - 4} ${50 + hgPileHalf} 133 Z`} fill="#e3a008" />
          )}
          <path d="M26 22 Q26 62 46 74 Q50 76.5 54 74 Q74 62 74 22 Z" fill={`url(#clockGlass-${uid})`} />
          <path d="M26 134 Q26 94 46 82 Q50 79.5 54 82 Q74 94 74 134 Z" fill={`url(#clockGlass-${uid})`} />
        </g>
      )}
    </svg>
  );
  const icon = <div className="relative inline-block">{iconArt}</div>;
  return (
   <>
    <div data-info-label={t('info.adhaan')}
      className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: position.x, top: position.y, transform: `scale(${scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={(e) => { downPosRef.current = { x: e.clientX, y: e.clientY }; onMouseDown(e); }}
      onTouchStart={(e) => { const t0 = e.touches[0]; downPosRef.current = t0 ? { x: t0.clientX, y: t0.clientY } : null; revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }}
      onClick={(e) => {
        const d = downPosRef.current;
        if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) return;
        // Clicking the clock during a prayer alert stops the adhan and
        // the movement; clicking again opens the options window.
        if (prayerAlert) stopPrayerAlert(); else setShowMenu(true);
      }}
    >
     <div className={`relative ${moving ? 'clock-prayer-moving' : ''}`} style={{ transform: `rotate(${rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={t(`clock.format.${nextFormat}`)}
        className={`${btn} -top-2 -left-2`} onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleFormat(); }}>
        <Clock3 className="w-3 h-3" />
      </button>
      <button type="button" aria-label={t('widget.settings')}
        className={`${btn} -top-2 -right-2`} onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      <PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>
      <PerspectiveHandle persp={persp} btn={btn} />
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      example={<PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>}
      caption={`${t(`clock.format.${format}`)}\n${t(`widget.pattern.${pattern}`)}${material !== 'none' ? ` · ${t(`clock.material.${material}`)}` : ''}${persp.pov !== 'above' ? `\n${t(`mat.pov.${persp.pov}`)} · ${persp.depth}%` : ''}`}
      preset={{ iconId: 'clock', roomId, applyStyle, getStyle: () => ({ format, rimColour, faceDark, pattern, patternColour, bodyColour, accentColour, digitColour, material, __persp: persp.saved }) }}
      sections={[
        { kind: 'patterns', children: (
          <div className="space-y-4">
            <PatternOptions value={pattern} baseColour={rim} allowed={clockPatternsFree ? undefined : ['none']}
              patternColour={patternColour} onPick={pickPattern} />
            <div>
              <div className="mb-2 text-sm font-medium text-white">{t('clock.material')}</div>
              <div className="grid grid-cols-4 gap-2">
                {CLOCK_MATERIALS.map(m => {
                  const locked = !clockPatternsFree && m !== 'none';
                  return (
                  <button key={m} type="button" disabled={locked} aria-label={t(`clock.material.${m}`)} title={locked ? t('game.locked') : t(`clock.material.${m}`)}
                    aria-pressed={material === m} onClick={() => pickMaterial(m)}
                    className={`relative flex h-16 flex-col overflow-hidden rounded-md border ${material === m ? 'ring-2 ring-white border-white' : 'border-white/40'} ${locked ? 'cursor-not-allowed opacity-55' : ''}`}>
                    {locked && <Lock className="absolute left-1/2 top-1/2 z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-white" aria-hidden />}
                    <span className="block min-h-0 w-full flex-1" style={{ backgroundColor: body, ...clockMaterialCss(m) }} />
                    <span className="w-full truncate bg-black/40 px-0.5 py-0.5 text-[10px] leading-tight text-white">{t(`clock.material.${m}`)}</span>
                  </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
          <ColourSwatches label={t('clock.colour.rim')} value={rim} allowed={clockPatternsFree ? undefined : isBrown} onPick={c => pickRimColour(c)} />
          {rimColour !== null && (
            <button type="button" onClick={() => pickRimColour(null)}
              className="min-h-11 rounded-lg border border-white/30 bg-white/5 px-3 py-2 text-sm text-white">
              {t('clock.colour.original')}
            </button>
          )}
          <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={clockPatternsFree ? undefined : isBrown} onPick={pickPatternColour} />
          <ColourSwatches label={t('clock.colour.body')} value={body} allowed={clockPatternsFree ? undefined : isBrown} onPick={c => pickBodyColour(c)} />
          {bodyColour !== null && (
            <button type="button" onClick={() => pickBodyColour(null)}
              className="min-h-11 rounded-lg border border-white/30 bg-white/5 px-3 py-2 text-sm text-white">
              {t('clock.colour.originalExtra')}
            </button>
          )}
          {format !== 'digital' && format !== 'hourglass' && (<>
            <ColourSwatches label={t('clock.colour.accent')} value={accent} allowed={clockPatternsFree ? undefined : isBrown} onPick={c => pickAccentColour(c)} />
            {accentColour !== null && (
              <button type="button" onClick={() => pickAccentColour(null)}
                className="min-h-11 rounded-lg border border-white/30 bg-white/5 px-3 py-2 text-sm text-white">
                {t('clock.colour.originalExtra')}
              </button>
            )}
          </>)}
          {format === 'digital' && (<>
            <ColourSwatches label={t('clock.colour.digits')} value={digits} allowed={clockPatternsFree ? undefined : isBrown} onPick={c => pickDigitColour(c)} />
            {digitColour !== null && (
              <button type="button" onClick={() => pickDigitColour(null)}
                className="min-h-11 rounded-lg border border-white/30 bg-white/5 px-3 py-2 text-sm text-white">
                {t('clock.colour.originalExtra')}
              </button>
            )}
          </>)}
          <div onClick={() => pickFaceDark(!faceDark)}
            className="flex w-full items-center justify-between rounded-lg border border-white/30 bg-white/5 px-3 py-2.5 text-sm font-medium text-white cursor-pointer">
            <span>🌙 {t('clock.face.dark')}</span>
            <Switch checked={faceDark} onClick={e => e.stopPropagation()}
              onCheckedChange={pickFaceDark} aria-label={t('clock.face.dark')} />
          </div>
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={CLOCK_CYCLE.map(f => ({
              id: f, label: t(`clock.format.${f}`), selected: format === f, onPick: () => pickFormat(f),
              locked: !clockStylesFree && !CLOCK_FREE_FORMATS.includes(f),
            }))} />
            <PerspectiveControls persp={persp} idPrefix="clock" />
          </div>
        ) },
      ]} />
    {/* Clock options: same big white centred window as Prayer Times
        (Radix Dialog portal), not a panel attached to the clock widget,
        so widget scale/rotation/position never shrink or clip it. */}
    <Dialog open={showMenu} onOpenChange={setShowMenu}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-sm max-h-[95dvh] overflow-x-hidden overflow-y-auto bg-white p-4 gap-2 text-gray-900"
        onMouseDown={stop} onTouchStart={stop} onClick={stop}>
        <DialogHeader>
          <DialogTitle className="text-center text-base font-bold leading-tight">
            🕐 {t('clock.options')}
          </DialogTitle>
        </DialogHeader>
        <div className="min-w-0 space-y-2">
          {/* Same Switch as the books-menu toggles; whole row tappable */}
          <div onClick={() => setAlarm(!prefs.alarm)}
            className="flex w-full items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-3 text-left text-base font-semibold text-gray-900 hover:bg-primary/5 cursor-pointer">
            <span>🔔 {t('clock.alarm')}</span>
            <Switch checked={prefs.alarm} onClick={e => e.stopPropagation()}
              onCheckedChange={setAlarm} aria-label={t('clock.alarm')} />
          </div>
          <div onClick={() => updatePrefs({ movement: !prefs.movement })}
            className="flex w-full items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-3 text-left text-base font-semibold text-gray-900 hover:bg-primary/5 cursor-pointer">
            <span>〰️ {t('clock.movement')}</span>
            <Switch checked={prefs.movement} onClick={e => e.stopPropagation()}
              onCheckedChange={v => updatePrefs({ movement: v })} aria-label={t('clock.movement')} />
          </div>
          <h3 className="px-1 pt-1 text-sm font-semibold leading-tight text-gray-900">{t('clock.adhan.choose')}</h3>
          {ADHAN_OPTIONS.map(o => (
            <div key={o.id} className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 ${prefs.adhan === o.id ? 'border-primary bg-primary/5' : 'border-gray-200 bg-white'}`}>
              <button type="button" onClick={() => updatePrefs({ adhan: o.id })}
                className={`flex-1 py-1.5 text-left text-base text-gray-900 cursor-pointer ${prefs.adhan === o.id ? 'font-bold' : 'font-medium'}`}>
                {prefs.adhan === o.id ? '✓ ' : ''}{'labelKey' in o && o.labelKey ? t(o.labelKey) : o.label}
              </button>
              <button type="button" aria-label={`▶ ${'labelKey' in o && o.labelKey ? t(o.labelKey) : o.label}`} onClick={() => previewAdhan(o.id)}
                className="min-w-11 rounded-lg px-3 py-2 text-base text-gray-900 hover:bg-primary/10 cursor-pointer">▶</button>
            </div>
          ))}
          {/* Test box: preview the prayer-time movement for a few seconds.
              The mini clock in the box vibrates (visible while this window
              is open) and so does the real clock in the room; the chosen
              adhan plays too, but only if the alarm toggle is on. */}
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-3">
            <div aria-hidden="true"
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 font-mono text-base font-bold leading-none ${testing ? 'clock-prayer-moving' : ''}`}
              style={{ background: faceDark ? '#101014' : '#fff8ec', color: faceDark ? '#f5ecd7' : '#26221c', borderColor: rim }}>
              {time.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', hour12: false })}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold leading-tight text-gray-900">{t('clock.test')}</div>
              <div className="text-sm leading-snug text-gray-600">{t('clock.test.hint')}</div>
            </div>
            <button type="button" onClick={startTest} aria-pressed={testing}
              className="shrink-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-base font-semibold text-gray-900 hover:bg-primary/5 cursor-pointer">
              {testing ? `⏹ ${t('clock.test.stop')}` : `▶ ${t('clock.test')}`}
            </button>
          </div>
          {(prayerAlert || (audioRef.current && !audioRef.current.paused)) && (
            <button type="button" onClick={() => { if (prayerAlert) stopPrayerAlert(); audioRef.current?.pause(); }}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-base font-semibold text-gray-900 hover:bg-primary/5 cursor-pointer">⏹ {t(prayerAlert && !prefs.alarm ? 'clock.stop' : 'clock.adhan.stop')}</button>
          )}
        </div>
      </DialogContent>
    </Dialog>
   </>
  );
});
ClockWidget.displayName = 'ClockWidget';

// Corner drag handle: one handle for size AND rotation (mouse + touch).
// Drag away/towards the centre = bigger/smaller, drag around = rotate.
const ResizeHandle = ({ onMouseDown, onTouchStart }: {
  onMouseDown: (e: React.MouseEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div role="button" aria-label={t('widget.resize')}
      className="widget-ctl absolute -bottom-2 -right-2 z-40 w-6 h-6 cursor-grab active:cursor-grabbing flex items-end justify-end"
      style={{ touchAction: 'none' }} onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={e => e.stopPropagation()}>
      <svg viewBox="0 0 16 16" className="w-4 h-4" aria-hidden="true">
        <path d="M14 6 L6 14 M14 10 L10 14" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M14 6 L6 14 M14 10 L10 14" stroke="rgba(0,0,0,0.45)" strokeWidth="0.7" strokeLinecap="round" fill="none" transform="translate(0.6,0.6)" />
      </svg>
    </div>
  );
};


interface Position {
  x: number;
  y: number;
}

interface ComponentState {
  position: Position;
  visible: boolean;
  scale: number;
  rotation: number; // degrees, -180..180
}
const clampScale = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.min(2.5, Math.max(0.5, v)) : 1;
const normalizeRotation = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  ? ((v + 180) % 360 + 360) % 360 - 180 : 0;


// --- Book widget: original / flat (stackable) / standing spine, colour picker ---
type BookForm = 'original' | 'flat' | 'standing';
// Every book (Qur'an, Bukhari, Muslim, all others) uses the SAME 2D
// art set — no book gets a different/3D-looking image. Form,
// colour, pattern and perspective are still selected INDIVIDUALLY per
// book per room: changing one book never changes another.
// One-time alignment: Sahih Muslim (and any other book) could be left
// in a different form/perspective than the Qur'an/Bukhari in a room,
// which made it look like a completely different book image. Align
// each book once per room to the Qur'an's form + perspective in that
// room, then leave it fully individual from then on.
const alignBookArtOnce = (bookId: string, roomId: string) => {
  try {
    localStorage.removeItem('book-form-shared-v1');
    if (bookId === 'quran') return;
    const mark = `book-art-align-v1-book-${bookId}-${roomId}`;
    if (localStorage.getItem(mark)) return;
    const q = loadWidgetStyle('book-quran', roomId, 'book-style-quran-v1');
    const form: BookForm = q.form === 'flat' || q.form === 'standing' ? q.form : 'original';
    const own = loadWidgetStyle(`book-${bookId}`, roomId, `book-style-${bookId}-v1`);
    localStorage.setItem(widgetStyleKey(`book-${bookId}`, roomId), JSON.stringify({ ...own, form }));
    const qp = localStorage.getItem(widgetPerspKey('book-quran', roomId))
      ?? localStorage.getItem('widget-perspective-book-quran-v1');
    localStorage.setItem(widgetPerspKey(`book-${bookId}`, roomId),
      qp ?? JSON.stringify({ pov: 'above', depth: 0, rotX: 0, rotY: 0 }));
    localStorage.setItem(mark, '1');
  } catch { /* ignore */ }
};
const hexRgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (hex: string, target: number, amt: number) => {
  const [r, g, b] = hexRgb(hex);
  const c = (v: number) => Math.round(v + (target - v) * amt);
  return `rgb(${c(r)},${c(g)},${c(b)})`;
};
const luminance = (hex: string) => { const [r, g, b] = hexRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

const BookWidget = ({ roomId, bookId, name, tooltip, defaultColour, state, isDragging, playing, onOpen, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string; bookId: string; name: string; tooltip: string; defaultColour: string;
  state: ComponentState; isDragging: boolean; playing?: boolean;
  onOpen: () => void;
  onMouseDown: (e: React.MouseEvent) => void; onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void; onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  const key = widgetStyleKey(`book-${bookId}`, roomId);
  alignBookArtOnce(bookId, roomId);
  const load = () => loadWidgetStyle(`book-${bookId}`, roomId, `book-style-${bookId}-v1`);
  const [form, setForm] = useState<BookForm>(() => {
    try { const v = load(); return v.form === 'flat' || v.form === 'standing' ? v.form : 'original'; } catch { return 'original'; }
  });
  const [colour, setColour] = useState<string>(() => {
    try { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : defaultColour; } catch { return defaultColour; }
  });
  const [pattern, setPattern] = useState<WidgetPattern>(() => {
    try { const v = load(); return WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none'; } catch { return 'none'; }
  });
  const [patternColour, setPatternColour] = useState<string>(() => {
    try { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0'; } catch { return '#f0dfc0'; }
  });
  const [showSettings, setShowSettings] = useState(false);
  const shop = useGameShop();
  const bookStylesFree = stylesUnlocked(shop, 'books');
  const bookPatternsFree = patternsUnlocked(shop, 'books');
  useEffect(() => {
    if (!bookStylesFree && form !== 'flat') setForm('flat');
    if (!bookPatternsFree) {
      if (pattern !== 'none') setPattern('none');
      if (colour.toLowerCase() !== defaultColour.toLowerCase()) setColour(defaultColour);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookStylesFree, bookPatternsFree, form, pattern, colour, defaultColour]);
  const persp = useWidgetPerspective(`book-${bookId}`, roomId);
  const save = (f: BookForm, c: string, pat: WidgetPattern = pattern, pc: string = patternColour) => { try { localStorage.setItem(key, JSON.stringify({ form: f, colour: c, pattern: pat, patternColour: pc, __persp: persp.saved })); } catch { /* ignore */ } };
  const applyStyle = (v: WidgetStyle) => {
    const f: BookForm = v.form === 'flat' || v.form === 'standing' ? v.form : 'original';
    const c = /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : defaultColour;
    const pat = WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none';
    const pc = /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0';
    setForm(f); setColour(c); setPattern(pat); setPatternColour(pc);
    const pp = v.__persp as { pov?: WidgetPov; depth?: number; rotX?: number; rotY?: number } | undefined;
    if (pp && WIDGET_POVS.includes(pp.pov as WidgetPov)) persp.apply(pp.pov as WidgetPov, typeof pp.depth === 'number' ? pp.depth : 55, pp.rotX, pp.rotY);
    try { localStorage.setItem(key, JSON.stringify({ form: f, colour: c, pattern: pat, patternColour: pc, __persp: pp })); } catch { /* ignore */ }
  };
  const cycleForm = () => {
    if (!bookStylesFree) return;
    const next: BookForm = form === 'original' ? 'flat' : form === 'flat' ? 'standing' : 'original';
    setForm(next); save(next, colour);
  };
  const pickColour = (c: string) => { if (!bookPatternsFree && c.toLowerCase() !== defaultColour.toLowerCase()) return; setColour(c); save(form, c); };
  const pickForm = (f: BookForm) => { if (!bookStylesFree && f !== 'flat') return; setForm(f); save(f, colour); };
  const pickPattern = (pat: WidgetPattern) => { if (!bookPatternsFree && pat !== 'none') return; setPattern(pat); save(form, colour, pat, patternColour); };
  const pickPatternColour = (c: string) => { if (!bookPatternsFree) return; setPatternColour(c); save(form, colour, pattern, c); };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  const dark = luminance(colour) < 0.55;
  const text = dark ? mix(colour, 255, 0.82) : mix(colour, 0, 0.55);
  const frame = dark ? mix(colour, 255, 0.45) : mix(colour, 0, 0.3);
  const cover = `linear-gradient(135deg, ${mix(colour, 255, 0.18)}, ${colour} 55%, ${mix(colour, 0, 0.28)})`;
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const formPos = form === 'original' ? '-top-2 -left-2' : form === 'flat' ? 'top-1/2 -translate-y-1/2 -left-3' : '-top-3 left-1/2 -translate-x-1/2';
  const colourPos = form === 'original' ? '-top-2 -right-2' : form === 'flat' ? 'top-1/2 -translate-y-1/2 -right-3' : '-bottom-3 left-1/2 -translate-x-1/2';
  const formLabel = t(form === 'original' ? 'book.form.flat' : form === 'flat' ? 'book.form.standing' : 'book.form.original');
  const iconArt = (
    <>
  {form === 'original' && (
    <svg viewBox="0 0 80 96" className="w-14 h-[68px] sm:w-20 sm:h-24 transition" role="img" aria-label={name}>
      <defs>
        <linearGradient id={`bk-${bookId}-cover`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={mix(colour, 255, 0.32)} /><stop offset="35%" stopColor={colour} />
          <stop offset="78%" stopColor={mix(colour, 0, 0.18)} /><stop offset="100%" stopColor={mix(colour, 0, 0.42)} />
        </linearGradient>
        <linearGradient id={`bk-${bookId}-pages`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e9dfc6" /><stop offset="60%" stopColor="#f8f2df" /><stop offset="100%" stopColor="#d9cba6" />
        </linearGradient>
        <pattern id={`bk-${bookId}-leather`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.7" fill="#ffffff" opacity="0.10" /><circle cx="3.6" cy="3.8" r="0.6" fill="#000000" opacity="0.14" />
        </pattern>
      </defs>
      {/* page block peeking right + bottom */}
      <path d="M12 8 L74 5 L74 86 L12 90 Z" fill={`url(#bk-${bookId}-pages)`} stroke="#c9b98f" strokeWidth="0.7" />
      {Array.from({ length: 16 }, (_, i) => <line key={i} x1="70" y1={10 + i * 4.8} x2="73.6" y2={9.6 + i * 4.8} stroke="#cbbd97" strokeWidth="0.55" />)}
      {/* cover */}
      <path d="M8 4 L70 4 Q73 4 73 8 L73 84 Q73 88 69 88 L8 88 Q5 88 5 84 L5 8 Q5 4 8 4 Z" fill={`url(#bk-${bookId}-cover)`} stroke={mix(colour, 0, 0.5)} strokeWidth="1" />
      <path d="M8 4 L70 4 Q73 4 73 8 L73 84 Q73 88 69 88 L8 88 Q5 88 5 84 L5 8 Q5 4 8 4 Z" fill={`url(#bk-${bookId}-leather)`} />
      {/* spine hinge */}
      <rect x="5" y="4" width="7" height="84" fill={mix(colour, 0, 0.38)} opacity="0.85" />
      <rect x="12" y="4" width="1.4" height="84" fill="#ffffff" opacity="0.22" />
      <rect x="13.6" y="4" width="0.8" height="84" fill="#000" opacity="0.3" />
      {/* sheen */}
      <path d="M18 4 L44 4 L26 88 L10 88 Z" fill="#ffffff" opacity="0.10" />
      {/* embossed double frame + corners */}
      <rect x="18" y="10" width="49" height="72" rx="2" fill="none" stroke={frame} strokeWidth="1.4" opacity="0.95" />
      <rect x="20.5" y="12.5" width="44" height="67" rx="1.5" fill="none" stroke={frame} strokeWidth="0.6" opacity="0.7" />
      {[[18,10],[67,10],[18,82],[67,82]].map(([cx,cy],i)=>(<path key={i} d={`M${cx} ${cy} l${cx<40?6:-6} 0 M${cx} ${cy} l0 ${cy<40?6:-6}`} stroke={frame} strokeWidth="1.6" fill="none" />))}
      <text x="42.5" y="49" textAnchor="middle" fontSize="12.5" fontWeight="bold" fill={text} style={{ textShadow: '0 1px 2px rgba(0,0,0,.5)' }}>{name}</text>
      <line x1="28" y1="55" x2="57" y2="55" stroke={frame} strokeWidth="0.8" opacity="0.8" />
      {/* ribbon marker */}
      <path d="M60 88 L60 95 L63 92.4 L66 95 L66 88 Z" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="0.5" />
      {playing && <g><circle cx="66" cy="12" r="6" fill="#22c55e" className="animate-pulse" /><path d="M64 9 L69 12 L64 15 Z" fill="#fff" /></g>}
    </svg>
  )}
  {form === 'flat' && (
    <svg viewBox="0 0 128 48" className="w-24 h-9 sm:w-32 sm:h-12" role="img" aria-label={name}>
      <defs>
        <linearGradient id={`bk-${bookId}-flat`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={mix(colour, 255, 0.3)} /><stop offset="45%" stopColor={colour} /><stop offset="100%" stopColor={mix(colour, 0, 0.35)} />
        </linearGradient>
        <pattern id={`bk-${bookId}-flatleather`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.7" fill="#fff" opacity="0.1" /><circle cx="3.6" cy="3.8" r="0.6" fill="#000" opacity="0.14" />
        </pattern>
      </defs>
      {/* bottom cover + page block */}
      <path d="M6 30 L122 30 L118 42 Q117 45 112 45 L14 45 Q8 45 7 40 Z" fill={mix(colour, 0, 0.3)} />
      <path d="M9 24 L120 24 L118 38 L11 38 Z" fill="#f4ecd6" stroke="#c9b98f" strokeWidth="0.7" />
      {Array.from({ length: 7 }, (_, i) => <line key={i} x1="11" y1={26 + i * 1.8} x2="119" y2={26 + i * 1.8} stroke="#d3c39c" strokeWidth="0.6" />)}
      {/* top cover, slight perspective */}
      <path d="M4 22 L14 6 Q15 3 20 3 L116 3 Q122 3 123 9 L124 22 Q124 26 119 26 L9 26 Q4 26 4 22 Z" fill={`url(#bk-${bookId}-flat)`} stroke={mix(colour, 0, 0.5)} />
      <path d="M4 22 L14 6 Q15 3 20 3 L116 3 Q122 3 123 9 L124 22 Q124 26 119 26 L9 26 Q4 26 4 22 Z" fill={`url(#bk-${bookId}-flatleather)`} />
      <path d="M14 6 L22 6 L16 26 L8 26 Z" fill="#000" opacity="0.28" />
      <path d="M30 3 L58 3 L44 26 L22 26 Z" fill="#fff" opacity="0.10" />
      <rect x="26" y="7" width="88" height="15" rx="2" fill="none" stroke={frame} strokeWidth="1.1" opacity="0.85" />
      {/* ribbon hanging front */}
      <path d="M100 26 L100 42 L103.5 39 L107 42 L107 26 Z" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="0.5" />
      {playing && <g><circle cx="116" cy="10" r="5.5" fill="#22c55e" className="animate-pulse" /><path d="M114.2 7.4 L118.8 10 L114.2 12.6 Z" fill="#fff" /></g>}
    </svg>
  )}
  {form === 'standing' && (
    <svg viewBox="0 0 40 96" className="w-8 h-[68px] sm:w-11 sm:h-24" role="img" aria-label={name}>
      <defs>
        <linearGradient id={`bk-${bookId}-spine`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={mix(colour, 0, 0.48)} /><stop offset="22%" stopColor={mix(colour, 0, 0.12)} />
          <stop offset="48%" stopColor={mix(colour, 255, 0.34)} /><stop offset="72%" stopColor={colour} /><stop offset="100%" stopColor={mix(colour, 0, 0.45)} />
        </linearGradient>
        <pattern id={`bk-${bookId}-spineleather`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.7" fill="#fff" opacity="0.1" /><circle cx="3.6" cy="3.8" r="0.6" fill="#000" opacity="0.15" />
        </pattern>
      </defs>
      {/* spine body (no page edge: paper isn't visible from this angle) */}
      <path d="M8 3 L32 3 Q36 3 36 8 L36 85 Q36 90 31 90 L8 90 Q4 90 4 85 L4 8 Q4 3 8 3 Z" fill={`url(#bk-${bookId}-spine)`} stroke={mix(colour, 0, 0.5)} />
      <path d="M8 3 L32 3 Q36 3 36 8 L36 85 Q36 90 31 90 L8 90 Q4 90 4 85 L4 8 Q4 3 8 3 Z" fill={`url(#bk-${bookId}-spineleather)`} />
      {/* raised bands */}
      {[14, 24, 66, 76].map(y => (
        <g key={y}>
          <rect x="4" y={y} width="32" height="4.6" fill={mix(colour, 0, 0.3)} opacity="0.75" />
          <rect x="4" y={y} width="32" height="1.2" fill="#fff" opacity="0.28" />
          <line x1="6" y1={y + 6.4} x2="34" y2={y + 6.4} stroke={frame} strokeWidth="0.9" opacity="0.9" />
        </g>
      ))}
      {playing && <g><circle cx="20" cy="9" r="5.5" fill="#22c55e" className="animate-pulse" /><path d="M18.2 6.4 L22.8 9 L18.2 11.6 Z" fill="#fff" /></g>}
    </svg>
  )}
    </>
  );
  const icon = (
    <div className="relative inline-block">
      {iconArt}
      <PatternOverlay pattern={pattern} colour={patternColour}
        clipPath={form === 'original' ? 'polygon(7% 5%, 91% 5%, 91% 92%, 7% 92%)'
          : form === 'flat' ? 'polygon(4% 46%, 12% 8%, 97% 8%, 97% 56%, 8% 56%)'
          : 'polygon(11% 4%, 90% 4%, 90% 94%, 11% 94%)'} />
    </div>
  );
  return (
   <>
    <div data-info-label={tooltip} className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: state.position.x, top: state.position.y, transform: `scale(${state.scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={onOpen}>
     <div className="relative" style={{ transform: `rotate(${state.rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={formLabel} className={`${btn} ${formPos}`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleForm(); }}>
        {form === 'original' ? <Layers className="w-3 h-3" /> : form === 'flat' ? <Book className="w-3 h-3" /> : <BookOpen className="w-3 h-3" />}
      </button>
      <button type="button" aria-label={t('widget.settings')} className={`${btn} ${colourPos}`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      <PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>
      <PerspectiveHandle persp={persp} btn={btn} />
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      example={<PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>}
      caption={`${name}\n${t(`book.form.name.${form}`)} · ${t(`widget.pattern.${pattern}`)}${persp.pov !== 'above' ? `\n${t(`mat.pov.${persp.pov}`)} · ${persp.depth}%` : ''}`}
      preset={{ iconId: `book-${bookId}`, roomId, applyStyle, getStyle: () => ({ form, colour, pattern, patternColour, __persp: persp.saved }) }}
      sections={[
        { kind: 'patterns', children: (
          <PatternOptions value={pattern} baseColour={colour} patternColour={patternColour} allowed={bookPatternsFree ? undefined : ['none']} onPick={pickPattern} />
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
            <ColourSwatches label={t('book.colour')} value={colour} allowed={bookPatternsFree ? undefined : (c) => c.toLowerCase() === defaultColour.toLowerCase()} onPick={pickColour} />
            <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={bookPatternsFree ? undefined : () => false} onPick={pickPatternColour} />
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={(['original', 'flat', 'standing'] as BookForm[]).map(f => ({
              id: f, label: t(`book.form.name.${f}`), selected: form === f, onPick: () => pickForm(f),
              locked: !bookStylesFree && f !== 'flat',
            }))} />
            <PerspectiveControls persp={persp} idPrefix={`book-${bookId}`} />
          </div>
        ) },
      ]} />
   </>
  );
};


// --- Calendar widget: front / left-wall / right-wall hanging perspective, colour picker ---
type CalendarShape = 'front' | 'left-wall' | 'right-wall';
const CALENDAR_CYCLE: CalendarShape[] = ['front', 'left-wall', 'right-wall'];

const CalendarWidget = ({ roomId, state, isDragging, onOpen, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string; state: ComponentState; isDragging: boolean;
  onOpen: () => void;
  onMouseDown: (e: React.MouseEvent) => void; onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void; onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t, language } = useTranslation();
  const [date] = useState(() => new Date());
  const key = widgetStyleKey('calendar', roomId);
  const load = () => loadWidgetStyle('calendar', roomId, 'calendar-style-v1');
  const [shape, setShape] = useState<CalendarShape>(() => { const v = load(); return CALENDAR_CYCLE.includes(v.shape as CalendarShape) ? v.shape as CalendarShape : 'front'; });
  const [colour, setColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : '#b91c1c'; });
  const [pattern, setPattern] = useState<WidgetPattern>(() => { const v = load(); return WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none'; });
  const [patternColour, setPatternColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0'; });
  const [showSettings, setShowSettings] = useState(false);
  const shop = useGameShop();
  const calPatternsFree = patternsUnlocked(shop, 'calendars');
  useEffect(() => {
    if (!calPatternsFree) {
      if (pattern !== 'none') setPattern('none');
      if (colour.toLowerCase() !== '#b91c1c') setColour('#b91c1c');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calPatternsFree, pattern, colour]);
  const persp = useWidgetPerspective('calendar', roomId);
  const save = (sh: CalendarShape, c: string, pat: WidgetPattern = pattern, pc: string = patternColour) => { try { localStorage.setItem(key, JSON.stringify({ shape: sh, colour: c, pattern: pat, patternColour: pc, __persp: persp.saved })); } catch { /* ignore */ } };
  const applyStyle = (v: WidgetStyle) => {
    const sh = CALENDAR_CYCLE.includes(v.shape as CalendarShape) ? v.shape as CalendarShape : 'front';
    const c = /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : '#b91c1c';
    const pat = WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none';
    const pc = /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0';
    setShape(sh); setColour(c); setPattern(pat); setPatternColour(pc);
    const pp = v.__persp as { pov?: WidgetPov; depth?: number; rotX?: number; rotY?: number } | undefined;
    if (pp && WIDGET_POVS.includes(pp.pov as WidgetPov)) persp.apply(pp.pov as WidgetPov, typeof pp.depth === 'number' ? pp.depth : 55, pp.rotX, pp.rotY);
    try { localStorage.setItem(key, JSON.stringify({ shape: sh, colour: c, pattern: pat, patternColour: pc, __persp: pp })); } catch { /* ignore */ }
  };
  const cycleShape = () => {
    const next = CALENDAR_CYCLE[(CALENDAR_CYCLE.indexOf(shape) + 1) % CALENDAR_CYCLE.length];
    setShape(next); save(next, colour);
  };
  const pickColour = (c: string) => { if (!calPatternsFree && c.toLowerCase() !== '#b91c1c') return; setColour(c); save(shape, c); };
  const pickShape = (sh: CalendarShape) => { setShape(sh); save(sh, colour); };
  const pickPattern = (pat: WidgetPattern) => { if (!calPatternsFree && pat !== 'none') return; setPattern(pat); save(shape, colour, pat, patternColour); };
  const pickPatternColour = (c: string) => { if (!calPatternsFree) return; setPatternColour(c); save(shape, colour, pattern, c); };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  const dark = luminance(colour) < 0.55;
  const headerText = dark ? '#ffffff' : mix(colour, 0, 0.62);
  const accent = dark ? mix(colour, 0, 0.18) : mix(colour, 0, 0.45);
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const nextShape = CALENDAR_CYCLE[(CALENDAR_CYCLE.indexOf(shape) + 1) % CALENDAR_CYCLE.length];
  // True 3D perspective: on the left wall the near (left) edge is
  // full-height and the far (right) edge recedes smaller; mirrored
  // for the right wall. Layered page backs + a soft wall shadow
  // sit behind the front page in the same 3D space.
  const tilt = shape === 'left-wall' ? 40 : shape === 'right-wall' ? -40 : 0;
  const plane = (z: number, extra = '') => ({
    transform: `perspective(460px) rotateY(${tilt}deg) translateZ(${z}px) ${extra}`,
    transformOrigin: 'center center',
    transition: 'transform 0.35s ease',
  } as React.CSSProperties);
  const icon = (
  <div className="relative w-14 h-[68px] sm:w-20 sm:h-24" style={{ transformStyle: 'preserve-3d' }}>
    <svg viewBox="0 0 80 96" className="absolute inset-0 w-full h-full" style={plane(0)} role="img" aria-label={date.toLocaleDateString(language)}>
      <defs>
        <linearGradient id="cal-header" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={mix(colour, 255, 0.24)} /><stop offset="55%" stopColor={colour} /><stop offset="100%" stopColor={mix(colour, 0, 0.42)} />
        </linearGradient>
        <linearGradient id="cal-paper" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fffdf6" /><stop offset="70%" stopColor="#f7f1e2" /><stop offset="100%" stopColor="#e9dfc9" />
        </linearGradient>
        <linearGradient id="cal-ring" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6b7280" /><stop offset="45%" stopColor="#e5e7eb" /><stop offset="100%" stopColor="#4b5563" />
        </linearGradient>
        {/* side shading so the receding edge reads darker, like a real wall hanging */}
        <linearGradient id="cal-shade" x1="0" y1="0" x2="1" y2="0">
          {shape === 'left-wall'
            ? <><stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" /><stop offset="55%" stopColor="#000000" stopOpacity="0" /><stop offset="100%" stopColor="#000000" stopOpacity="0.34" /></>
            : shape === 'right-wall'
            ? <><stop offset="0%" stopColor="#000000" stopOpacity="0.34" /><stop offset="45%" stopColor="#000000" stopOpacity="0" /><stop offset="100%" stopColor="#ffffff" stopOpacity="0.14" /></>
            : <><stop offset="0%" stopColor="#000000" stopOpacity="0.06" /><stop offset="50%" stopColor="#ffffff" stopOpacity="0.05" /><stop offset="100%" stopColor="#000000" stopOpacity="0.08" /></>}
        </linearGradient>
      </defs>
      {/* page thickness: thin edge peeking at bottom/right only, no sticker frame */}
      <path d="M10 12 L70 12 Q74 12 74 17 L74 84 Q74 90 68 90 L16 90 Q10 90 10 84 Z" fill="#d9cfb4" />
      <path d="M9 11 L69 11 Q73 11 73 16 L73 83 Q73 89 67 89 L15 89 Q9 89 9 83 Z" fill="#e7dec8" />
      {/* main page */}
      <path d="M8 10 L68 10 Q72 10 72 15 L72 82 Q72 88 66 88 L14 88 Q8 88 8 82 Z" fill="url(#cal-paper)" stroke="rgba(60,45,20,0.25)" strokeWidth="0.5" />
      {/* coloured header */}
      <path d="M8 15 Q8 10 14 10 L66 10 Q72 10 72 15 L72 34 L8 34 Z" fill="url(#cal-header)" />
      <path d="M14 10 L40 10 L26 34 L10 34 Z" fill="#fff" opacity="0.13" />
      <line x1="8" y1="34" x2="72" y2="34" stroke={mix(colour, 0, 0.45)} strokeWidth="1.4" />
      <line x1="8" y1="35.6" x2="72" y2="35.6" stroke="#d8c9a3" strokeWidth="0.8" />
      {/* spiral rings + holes */}
      {[16, 28, 40, 52, 64].map(cx => (
        <g key={cx}>
          <circle cx={cx} cy="15" r="2.4" fill={mix(colour, 0, 0.55)} />
          <path d={`M${cx - 3.4} 15 Q${cx - 3.4} 3 ${cx} 3 Q${cx + 3.4} 3 ${cx + 3.4} 15`} fill="none" stroke="url(#cal-ring)" strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M${cx - 3.4} 15 Q${cx - 3.4} 3 ${cx} 3`} fill="none" stroke="#fff" strokeWidth="0.8" opacity="0.65" strokeLinecap="round" />
        </g>
      ))}
      <text x="40" y="29" textAnchor="middle" fontSize="11" fontWeight="bold" letterSpacing="2" fill={headerText} style={{ textShadow: dark ? '0 1px 2px rgba(0,0,0,.6)' : 'none' }}>
        {date.toLocaleDateString(language, { month: 'short' }).toUpperCase()}
      </text>
      {/* faint week grid */}
      {[76, 81].map(y => <line key={y} x1="14" y1={y} x2="66" y2={y} stroke="#d9cdb0" strokeWidth="0.7" />)}
      {[24, 34, 44, 54].map(x => <line key={x} x1={x} y1="72" x2={x} y2="84" stroke="#e2d6ba" strokeWidth="0.6" />)}
      <text x="40" y="47" textAnchor="middle" fontSize="8.5" fill={accent} letterSpacing="1.5">
        {date.toLocaleDateString(language, { weekday: 'short' }).toUpperCase()}
      </text>
      <text x="40" y="70" textAnchor="middle" fontSize="30" fontWeight="bold" fill="#292524">{date.getDate()}</text>
      <text x="40" y="84" textAnchor="middle" fontSize="8.5" fill={accent}>{date.getFullYear()}</text>
      {/* curled corner */}
      <path d="M72 76 L60 88 L72 88 Z" fill="#e3d5b4" stroke="rgba(60,45,20,0.2)" strokeWidth="0.5" />
      <path d="M72 76 L60 88 L66 82 Q70 79 72 76 Z" fill="#fffdf6" opacity="0.8" />
      {/* perspective shading over the whole page */}
      <path d="M8 10 L68 10 Q72 10 72 15 L72 82 Q72 88 66 88 L14 88 Q8 88 8 82 Z" fill="url(#cal-shade)" />
    </svg>
    <div aria-hidden className="pointer-events-none absolute inset-0" style={plane(1)}>
      <PatternOverlay pattern={pattern} colour={patternColour}
        clipPath="polygon(11% 11%, 90% 11%, 90% 92%, 11% 92%)" />
    </div>
  </div>
  );
  return (
   <>
    <div data-info-label={t('component.calendar.tooltip')} className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: state.position.x, top: state.position.y, transform: `scale(${state.scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={onOpen}>
     <div className="relative" style={{ transform: `rotate(${state.rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={t(`calendar.shape.${nextShape}`)} className={`${btn} -top-2 -left-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleShape(); }}>
        {nextShape === 'left-wall' ? <PanelLeft className="w-3 h-3" /> : nextShape === 'right-wall' ? <PanelRight className="w-3 h-3" /> : <Square className="w-3 h-3" />}
      </button>
      <button type="button" aria-label={t('widget.settings')} className={`${btn} -top-2 -right-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      <PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>
      <PerspectiveHandle persp={persp} btn={btn} />
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      example={<PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>}
      caption={`${t(`calendar.shape.${shape}`)}\n${t(`widget.pattern.${pattern}`)}${persp.pov !== 'above' ? `\n${t(`mat.pov.${persp.pov}`)} · ${persp.depth}%` : ''}`}
      preset={{ iconId: 'calendar', roomId, applyStyle, getStyle: () => ({ shape, colour, pattern, patternColour, __persp: persp.saved }) }}
      sections={[
        { kind: 'patterns', children: (
          <PatternOptions value={pattern} baseColour={colour} patternColour={patternColour} allowed={calPatternsFree ? undefined : ['none']} onPick={pickPattern} />
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
            <ColourSwatches label={t('calendar.colour')} value={colour} allowed={calPatternsFree ? undefined : (c) => c.toLowerCase() === '#b91c1c'} onPick={pickColour} />
            <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={calPatternsFree ? undefined : () => false} onPick={pickPatternColour} />
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={CALENDAR_CYCLE.map(sh => ({
              id: sh, label: t(`calendar.shape.${sh}`), selected: shape === sh, onPick: () => pickShape(sh),
            }))} />
            <PerspectiveControls persp={persp} idPrefix="calendar" />
          </div>
        ) },
      ]} />
   </>
  );
};

// --- Prayer mat widget: 3 reference designs, colour picker (patterns always visible) ---
type MatDesign = 'ornate' | 'quilted' | 'rolled';
const MAT_CYCLE: MatDesign[] = ['ornate', 'quilted', 'rolled'];
const MAT_DEFAULTS: Record<MatDesign, string> = { ornate: '#5e1224', quilted: '#1450c8', rolled: '#e8dcc8' };
const MAT_PATTERN_DEFAULTS: Record<MatDesign, string> = { ornate: '#f0dfc0', quilted: '#d8b45a', rolled: '#d96f9e' };

// Rolled-mat pattern choices: the existing flowers, every pattern from
// Iman's two reference sheets (16 + 14 minus the paw prints, which
// Iman removed as animal symbols, recreated as recolourable SVG
// tiles), and a plain patternless option. Mat colour is the tile
// background, pattern colour draws the motif, so both pickers always work.
type RolledPattern = 'flowers' | 'squiggle-a' | 'big-dots' | 'waves-a' | 'polka' | 'grid-a'
  | 'diagonal-a' | 'donuts' | 'contour-a' | 'chevron-a' | 'wavy-bands'
  | 'diamond-sparkle' | 'striped-checker' | 'contour-b' | 'dot-gradient' | 'plus-grid'
  | 'circles-star' | 'diamond-rows' | 'chevron-b' | 'fine-grid' | 'waves-b' | 'sunburst'
  | 'diagonal-b' | 'squiggle-b' | 'checkerboard' | 'square-dots' | 'lattice' | 'large-grid'
  | 'contour-c' | 'cross-lattice' | 'none';
const ROLLED_PATTERNS: RolledPattern[] = ['flowers', 'squiggle-a', 'big-dots', 'waves-a', 'polka',
  'grid-a', 'diagonal-a', 'donuts', 'contour-a', 'chevron-a', 'wavy-bands',
  'diamond-sparkle', 'striped-checker', 'contour-b', 'dot-gradient', 'plus-grid',
  'circles-star', 'diamond-rows', 'chevron-b', 'fine-grid', 'waves-b', 'sunburst',
  'diagonal-b', 'squiggle-b', 'checkerboard', 'square-dots', 'lattice', 'large-grid',
  'contour-c', 'cross-lattice', 'none'];

// Unrolled-mat styles from Iman's reference sheets: the vertical
// rectangle mat takes the border patterns without the mihrab middle
// (plain centre), the arch/mihrab-shaped mat takes stylish versions of
// the figure inside the reference mats. Mat + pattern colours drive all.
type RectPattern = 'classic' | 'circles' | 'vine' | 'triangles' | 'floral' | 'diamonds'
  | 'dots' | 'stars' | 'stripes' | 'checker' | 'lattice' | 'plain';
const RECT_PATTERNS: RectPattern[] = ['classic', 'circles', 'vine', 'triangles', 'floral',
  'diamonds', 'dots', 'stars', 'stripes', 'checker', 'lattice', 'plain'];
type ArchPattern = 'classic' | 'triangles' | 'floral' | 'stars' | 'crescent' | 'diamonds'
  | 'medallion' | 'vine' | 'dots' | 'mosque' | 'geometric' | 'plain';

// Ground perspective for the unrolled mats (rectangle + arch), like a
// mat lying on the floor in Iman's photo: seen from above (flat, the
// original look), from behind (foot end, looking along its length), or
// from the left / right side (long side across the view, head end
// pointing left / right). Depth (0-100) is how strongly the ground
// plane tilts away; it is draggable in the settings screen and by
// dragging the mat's bottom-left handle (first movement locks the
// axis: sideways = viewpoint only, up/down = depth only).
type MatPov = 'above' | 'behind' | 'left' | 'right';
const MAT_POVS: MatPov[] = ['above', 'behind', 'left', 'right'];
const MAT_POV_AROUND: MatPov[] = ['left', 'behind', 'right'];
const ARCH_PATTERNS: ArchPattern[] = ['classic', 'triangles', 'floral', 'stars', 'crescent',
  'diamonds', 'medallion', 'vine', 'dots', 'mosque', 'geometric', 'plain'];

const PrayerMatWidget = ({ roomId, state, isDragging, tooltip, onOpen, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string; state: ComponentState; isDragging: boolean; tooltip: string;
  onOpen: () => void;
  onMouseDown: (e: React.MouseEvent) => void; onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void; onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  const key = widgetStyleKey('prayer-mat', roomId);
  const load = () => loadWidgetStyle('prayer-mat', roomId, 'prayer-mat-style-v1');
  const [design, setDesign] = useState<MatDesign>(() => { const v = load(); return MAT_CYCLE.includes(v.design as MatDesign) ? v.design as MatDesign : 'ornate'; });
  const [colour, setColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : MAT_DEFAULTS[MAT_CYCLE.includes(v.design as MatDesign) ? v.design as MatDesign : 'ornate']; });
  const [custom, setCustom] = useState<boolean>(() => load().custom === true);
  const [patternColour, setPatternColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : MAT_PATTERN_DEFAULTS[MAT_CYCLE.includes(v.design as MatDesign) ? v.design as MatDesign : 'ornate']; });
  const [patternCustom, setPatternCustom] = useState<boolean>(() => load().patternCustom === true);
  const [rolledPattern, setRolledPattern] = useState<RolledPattern>(() => { const v = load(); return ROLLED_PATTERNS.includes(v.rolledPattern as RolledPattern) ? v.rolledPattern as RolledPattern : 'flowers'; });
  const [rectPattern, setRectPattern] = useState<RectPattern>(() => { const v = load(); return RECT_PATTERNS.includes(v.rectPattern as RectPattern) ? v.rectPattern as RectPattern : 'classic'; });
  const [archPattern, setArchPattern] = useState<ArchPattern>(() => { const v = load(); return ARCH_PATTERNS.includes(v.archPattern as ArchPattern) ? v.archPattern as ArchPattern : 'classic'; });
  const [matPov, setMatPov] = useState<MatPov>(() => { const v = load(); return MAT_POVS.includes(v.matPov as MatPov) ? v.matPov as MatPov : 'above'; });
  const [matDepth, setMatDepth] = useState<number>(() => { const v = load(); return typeof v.matDepth === 'number' && Number.isFinite(v.matDepth) ? Math.min(100, Math.max(0, Math.round(v.matDepth as number))) : 55; });
  const [showSettings, setShowSettings] = useState(false);
  const shop = useGameShop();
  const matStylesFree = stylesUnlocked(shop, 'mats');
  const matPatternsFree = patternsUnlocked(shop, 'mats');
  useEffect(() => {
    if (!matStylesFree && design !== 'quilted') setDesign('quilted');
    if (!matPatternsFree) {
      if (!isBrown(colour)) setColour('#7c4a21');
      if (archPattern !== 'plain') setArchPattern('plain');
      if (rectPattern !== 'plain') setRectPattern('plain');
      if (rolledPattern !== 'none') setRolledPattern('none');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matStylesFree, matPatternsFree, design, colour, archPattern, rectPattern, rolledPattern]);
  const save = (d: MatDesign, c: string, cu: boolean, pc: string, pcu: boolean, rp: RolledPattern = rolledPattern, rect: RectPattern = rectPattern, arch: ArchPattern = archPattern, pov: MatPov = matPov, depth: number = matDepth) => { try { localStorage.setItem(key, JSON.stringify({ design: d, colour: c, custom: cu, patternColour: pc, patternCustom: pcu, rolledPattern: rp, rectPattern: rect, archPattern: arch, matPov: pov, matDepth: depth })); } catch { /* ignore */ } };
  const applyStyle = (v: WidgetStyle) => {
    const d = MAT_CYCLE.includes(v.design as MatDesign) ? v.design as MatDesign : 'ornate';
    const c = /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : MAT_DEFAULTS[d];
    const pc = /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : MAT_PATTERN_DEFAULTS[d];
    const rp = ROLLED_PATTERNS.includes(v.rolledPattern as RolledPattern) ? v.rolledPattern as RolledPattern : 'flowers';
    const rect = RECT_PATTERNS.includes(v.rectPattern as RectPattern) ? v.rectPattern as RectPattern : 'classic';
    const arch = ARCH_PATTERNS.includes(v.archPattern as ArchPattern) ? v.archPattern as ArchPattern : 'classic';
    const pov = MAT_POVS.includes(v.matPov as MatPov) ? v.matPov as MatPov : 'above';
    const depth = typeof v.matDepth === 'number' && Number.isFinite(v.matDepth) ? Math.min(100, Math.max(0, Math.round(v.matDepth as number))) : 55;
    setDesign(d); setColour(c); setCustom(v.custom === true); setPatternColour(pc); setPatternCustom(v.patternCustom === true);
    setRolledPattern(rp); setRectPattern(rect); setArchPattern(arch); setMatPov(pov); setMatDepth(depth);
    save(d, c, v.custom === true, pc, v.patternCustom === true, rp, rect, arch, pov, depth);
  };
  const pickDesign = (next: MatDesign) => {
    if (!matStylesFree && next !== 'quilted') return;
    const c = !matPatternsFree ? '#7c4a21' : custom ? colour : MAT_DEFAULTS[next];
    const pc = patternCustom ? patternColour : MAT_PATTERN_DEFAULTS[next];
    setDesign(next); setColour(c); setPatternColour(pc); save(next, c, custom, pc, patternCustom);
  };
  const cycleDesign = () => { if (matStylesFree) pickDesign(MAT_CYCLE[(MAT_CYCLE.indexOf(design) + 1) % MAT_CYCLE.length]); };
  const pickColour = (c: string) => { if (!matPatternsFree && !isBrown(c)) return; setColour(c); setCustom(true); save(design, c, true, patternColour, patternCustom); };
  const pickPatternColour = (c: string) => { if (!matPatternsFree && !isBrown(c)) return; setPatternColour(c); setPatternCustom(true); save(design, colour, custom, c, true); };
  const pickRolledPattern = (rp: RolledPattern) => { if (!matPatternsFree && rp !== 'none') return; setRolledPattern(rp); save(design, colour, custom, patternColour, patternCustom, rp); };
  const pickRectPattern = (rp: RectPattern) => { if (!matPatternsFree && rp !== 'plain') return; setRectPattern(rp); save(design, colour, custom, patternColour, patternCustom, rolledPattern, rp); };
  const pickArchPattern = (ap: ArchPattern) => { if (!matPatternsFree && ap !== 'plain') return; setArchPattern(ap); save(design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, ap); };
  const pickPov = (pov: MatPov) => { setMatPov(pov); save(design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, archPattern, pov, matDepth); };
  const pickDepth = (depth: number, pov: MatPov = matPov) => {
    const d = Math.min(100, Math.max(0, Math.round(depth)));
    if (pov !== matPov) setMatPov(pov);
    setMatDepth(d); save(design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, archPattern, pov, d);
  };
  // Draggable perspective handle (bottom-left of an unrolled mat).
  // The FIRST movement of each press locks the drag to one axis for
  // the whole press: sideways first = viewpoint only
  // (left <-> behind <-> right), up/down first = depth only. The
  // other axis is ignored completely until release, even if the
  // pointer then wanders or circles, so a tall depth drag can never
  // jump into a side view (and vice versa).
  const povDragRef = useRef<{ x: number; y: number; depth: number; around: number; pov: MatPov; axis: 'x' | 'y' | null } | null>(null);
  const povDragStart = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    povDragRef.current = { x: e.clientX, y: e.clientY, depth: matDepth, pov: matPov, axis: null,
      around: Math.max(0, MAT_POV_AROUND.indexOf(matPov === 'above' ? 'behind' : matPov)) };
    revealControls(e.currentTarget as HTMLElement);
  };
  const povDragMove = (e: React.PointerEvent) => {
    const start = povDragRef.current;
    if (!start) return;
    e.stopPropagation(); e.preventDefault();
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.axis) {
      // Wait for a clear first movement, then lock to its dominant axis.
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= 6) return;
      start.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (start.axis === 'x') {
      // Sideways only: viewpoint changes, depth stays exactly as it was.
      const pov = MAT_POV_AROUND[Math.min(2, Math.max(0, Math.round(start.around + dx / 18)))];
      setMatPov(pov);
      save(design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, archPattern, pov, start.depth);
    } else {
      // Up/down only: depth changes, viewpoint stays as it was
      // ('above' becomes 'behind' so the depth is visible at all).
      const pov = start.pov === 'above' ? 'behind' : start.pov;
      const depth = Math.min(100, Math.max(0, Math.round(start.depth - dy * 0.5)));
      setMatPov(pov); setMatDepth(depth);
      save(design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, archPattern, pov, depth);
    }
  };
  const povDragEnd = (e: React.PointerEvent) => { e.stopPropagation(); povDragRef.current = null; };
  const povKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); e.stopPropagation();
      pickDepth(matDepth + (e.key === 'ArrowUp' ? 5 : -5), matPov === 'above' ? 'behind' : matPov);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); e.stopPropagation();
      const around = Math.max(0, MAT_POV_AROUND.indexOf(matPov === 'above' ? 'behind' : matPov));
      pickPov(MAT_POV_AROUND[Math.min(2, Math.max(0, around + (e.key === 'ArrowRight' ? 1 : -1)))]);
    }
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  // Pattern colour is user-chosen; keep it visible against the mat base by
  // nudging it toward white/black only when it would clash with the base.
  const patBase = Math.abs(luminance(patternColour) - luminance(colour)) < 0.18
    ? mix(patternColour, luminance(colour) < 0.5 ? 255 : 0, 0.45) : patternColour;
  const pat = patBase;
  const patSoft = mix(patternColour, luminance(colour) < 0.5 ? 255 : 0, 0.35);
  const lace = mix(patternColour, 255, 0.82);
  const petalShades = [mix(patternColour, 0, 0.12), patternColour, mix(patternColour, 255, 0.3)];
  const deep = mix(colour, 0, 0.38);
  const light = mix(colour, 255, 0.22);
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const nextDesign = MAT_CYCLE[(MAT_CYCLE.indexOf(design) + 1) % MAT_CYCLE.length];
  const fringe = (x0: number, x1: number, y: number, len: number, c: string) =>
    Array.from({ length: Math.floor((x1 - x0) / 4) + 1 }, (_, i) => (
      <line key={i} x1={x0 + i * 4} y1={y} x2={x0 + i * 4} y2={y + len} stroke={c} strokeWidth="1.6" strokeLinecap="round" />
    ));
  // Live fringe: the same Verlet strand system as the tassel
  // (makeRopeStrands), many short strands pinned along each end of
  // the rectangle mat. Gravity in mat-local space points outward
  // from each end (the mat lies flat; the ground-perspective
  // transform then tilts it with the mat). Picker previews keep
  // the static ticks above.
  const fringeSimsRef = useRef(new Map<string, RopeStrands>());
  const [, setFringeTick] = useState(0);
  const fringeRoots = (y: number): Vec3[] =>
    Array.from({ length: 14 }, (_, i) => [6 + i * 4 - 32, -(y - 64), 0] as Vec3);
  const fringeBounds: RopeBounds = { min: [-40, -72, -20], max: [40, 72, 20] };
  const getFringeSim = (surface: string, end: 'top' | 'bottom'): RopeStrands => {
    const key = `${surface}-${end}`;
    let sim = fringeSimsRef.current.get(key);
    if (!sim) {
      sim = makeRopeStrands({ strandCount: 14, strandLength: 7, segmentsPerStrand: 4,
        thickness: 0.7, particleRadius: 0.5, damping: 0.94, spreadAmount: 0.5,
        gravityDir: end === 'top' ? [0, 1, 0] : [0, -1, 0], seed: end === 'top' ? 53 : 59 });
      fringeSimsRef.current.set(key, sim);
    }
    return sim;
  };
  const liveFringe = (surface: string, end: 'top' | 'bottom', c: string) => {
    const sim = getFringeSim(surface, end);
    sim.step(0, fringeRoots(end === 'top' ? 2 : 120), fringeBounds, []);
    return sim.points().map((strand, k) => (
      <path key={`${end}-${k}`} fill="none" stroke={c} strokeWidth="1.6" strokeLinecap="round"
        d={smoothPath(strand.map(pt => ({ x: pt[0] + 32, y: 64 - pt[1] })))} />
    ));
  };
  useEffect(() => {
    if (design !== 'ornate') return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let awake = false;
      for (const surface of ['room', 'example']) {
        for (const end of ['top', 'bottom'] as const) {
          const sim = getFringeSim(surface, end);
          const roots = fringeRoots(end === 'top' ? 2 : 120);
          sim.step(0, roots, fringeBounds, []);
          if (sim.awake()) { sim.step(dt, roots, fringeBounds, []); awake = true; }
        }
      }
      if (awake) setFringeTick(t => t + 1);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design]);

  // One recolourable SVG tile per reference pattern. The tile itself is
  // transparent: the mat colour (gradient on the roll, flat in previews)
  // shows through as the background and the pattern colour draws the
  // motif, with soft/lace shades of it for the two-tone sheets.
  const rolledPatternDef = (id: RolledPattern, uid: string) => {
    const F = pat, S = patSoft, L = lace;
    const tile = (w: number, h: number, body: React.ReactNode, transform?: string) => (
      <pattern key={uid} id={uid} width={w} height={h} patternUnits="userSpaceOnUse" patternTransform={transform}>{body}</pattern>
    );
    switch (id) {
      case 'squiggle-a': return tile(26, 26, <path d="M-2 8 Q5 1 12 8 T26 8 M-2 20 Q5 13 12 20 T26 20 M6 26 Q3 20 8 16" fill="none" stroke={F} strokeWidth="2.4" strokeLinecap="round" />);
      case 'big-dots': return tile(16, 16, <><circle cx="8" cy="8" r="7" fill={F} /><circle cx="0" cy="0" r="3" fill={S} /><circle cx="16" cy="0" r="3" fill={S} /><circle cx="0" cy="16" r="3" fill={S} /><circle cx="16" cy="16" r="3" fill={S} /></>);
      case 'waves-a': return tile(20, 12, <path d="M0 3 Q5 0 10 3 T20 3 M0 9 Q5 6 10 9 T20 9" fill="none" stroke={F} strokeWidth="3" strokeLinecap="round" />);
      case 'polka': return tile(20, 20, <><circle cx="5" cy="5" r="4.6" fill={F} /><circle cx="15" cy="15" r="4.6" fill={F} /><circle cx="15" cy="5" r="2" fill={S} /><circle cx="5" cy="15" r="2" fill={S} /></>);
      case 'grid-a': return tile(10, 10, <path d="M0 0 H10 M0 0 V10" stroke={F} strokeWidth="1.6" />);
      case 'diagonal-a': return tile(14, 14, <rect width="7" height="14" fill={F} />, 'rotate(45)');
      case 'donuts': return tile(18, 18, <><circle cx="9" cy="9" r="6.4" fill="none" stroke={F} strokeWidth="4.6" /><circle cx="9" cy="9" r="1.7" fill={S} /><circle cx="0" cy="0" r="3.4" fill="none" stroke={F} strokeWidth="3" /><circle cx="18" cy="0" r="3.4" fill="none" stroke={F} strokeWidth="3" /><circle cx="0" cy="18" r="3.4" fill="none" stroke={F} strokeWidth="3" /><circle cx="18" cy="18" r="3.4" fill="none" stroke={F} strokeWidth="3" /></>);
      case 'contour-a': return tile(24, 24, <path d="M4 -2 Q10 6 4 12 Q-1 18 5 26 M16 -2 Q22 6 16 12 Q11 18 17 26" fill="none" stroke={F} strokeWidth="2.2" strokeLinecap="round" />);
      case 'chevron-a': return tile(20, 14, <path d="M0 7 L5 2 L10 7 L15 2 L20 7 M0 14 L5 9 L10 14 L15 9 L20 14" fill="none" stroke={F} strokeWidth="3.4" strokeLinejoin="round" />);
      case 'wavy-bands': return tile(24, 28, <path d="M6 -2 Q14 7 6 14 Q-1 21 6 30 M19 -2 Q27 7 19 14 Q12 21 19 30" fill="none" stroke={F} strokeWidth="4.6" strokeLinecap="round" />);
      case 'diamond-sparkle': return tile(18, 18, <><path d="M9 1 L17 9 L9 17 L1 9 Z" fill={F} /><path d="M0 0 l2.4 0 M0 0 l0 2.4 M18 0 l-2.4 0 M18 0 l0 2.4 M0 18 l2.4 0 M0 18 l0 -2.4 M18 18 l-2.4 0 M18 18 l0 -2.4" stroke={S} strokeWidth="1.8" strokeLinecap="round" /><circle cx="9" cy="9" r="1.8" fill={L} /></>);
      case 'striped-checker': return tile(24, 24, <><rect width="12" height="12" fill={F} /><rect x="12" y="12" width="12" height="12" fill={F} /><path d="M15 0 V12 M18 0 V12 M21 0 V12 M3 12 V24 M6 12 V24 M9 12 V24" stroke={F} strokeWidth="1.7" /></>);
      case 'contour-b': return tile(30, 30, <path d="M-2 10 Q8 2 16 9 Q25 16 32 8 M-2 24 Q7 16 15 22 Q23 28 32 21 M12 -2 Q18 6 12 13" fill="none" stroke={F} strokeWidth="3" strokeLinecap="round" />);
      case 'dot-gradient': return tile(24, 24, <>{[3, 9, 15, 21].map((y, r) => [3, 9, 15, 21].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r={1 + r * 0.75} fill={F} />))}</>);
      case 'plus-grid': return tile(16, 16, <path d="M8 3 V13 M3 8 H13" stroke={F} strokeWidth="2.6" strokeLinecap="round" />);
      case 'circles-star': return tile(18, 18, <><circle cx="9" cy="9" r="8" fill={F} /><path d="M0 -3 L1.6 0 L0 3 L-1.6 0 Z M18 -3 L19.6 0 L18 3 L16.4 0 Z M0 15 L1.6 18 L0 21 L-1.6 18 Z M18 15 L19.6 18 L18 21 L16.4 18 Z" fill={S} /><circle cx="9" cy="9" r="2" fill={L} /></>);
      case 'diamond-rows': return tile(22, 14, <><path d="M0 7 L5.5 2 L11 7 L5.5 12 Z M11 7 L16.5 2 L22 7 L16.5 12 Z" fill="none" stroke={F} strokeWidth="1.8" /><circle cx="5.5" cy="7" r="1.5" fill={S} /><circle cx="16.5" cy="7" r="1.5" fill={S} /><path d="M0 0 H22 M0 14 H22" stroke={F} strokeWidth="1" opacity="0.6" /></>);
      case 'chevron-b': return tile(18, 12, <path d="M0 4 L4.5 1 L9 4 L13.5 1 L18 4 M0 10 L4.5 7 L9 10 L13.5 7 L18 10" fill="none" stroke={F} strokeWidth="2" strokeLinejoin="round" />);
      case 'fine-grid': return tile(6, 6, <path d="M0 0 H6 M0 0 V6" stroke={F} strokeWidth="0.9" />);
      case 'waves-b': return tile(22, 12, <path d="M0 3 Q5.5 0 11 3 T22 3 M0 9 Q5.5 6 11 9 T22 9" fill="none" stroke={F} strokeWidth="2" strokeLinecap="round" />);
      case 'sunburst': return tile(36, 36, <g stroke={F} strokeWidth="3">{Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return <line key={i} x1="18" y1="18" x2={18 + 26 * Math.cos(a)} y2={18 + 26 * Math.sin(a)} />; })}</g>);
      case 'diagonal-b': return tile(11, 11, <rect width="4.4" height="11" fill={F} />, 'rotate(-45)');
      case 'squiggle-b': return tile(28, 28, <path d="M-2 14 Q6 4 13 13 Q20 22 30 12 M4 30 Q2 22 9 19 M20 -2 Q25 5 20 11" fill="none" stroke={F} strokeWidth="2.6" strokeLinecap="round" />);
      case 'checkerboard': return tile(20, 20, <><rect width="10" height="10" fill={F} /><rect x="10" y="10" width="10" height="10" fill={F} /></>);
      case 'square-dots': return tile(16, 16, <><rect x="1" y="1" width="14" height="14" fill="none" stroke={F} strokeWidth="2.2" /><circle cx="8" cy="8" r="2.2" fill={S} /></>);
      case 'lattice': return tile(18, 18, <path d="M9 0 L18 9 L9 18 L0 9 Z M9 4.5 L13.5 9 L9 13.5 L4.5 9 Z" fill="none" stroke={F} strokeWidth="1.7" />);
      case 'large-grid': return tile(20, 20, <path d="M0 0 H20 M0 0 V20" stroke={F} strokeWidth="2.4" />);
      case 'contour-c': return tile(26, 26, <path d="M-2 7 Q7 1 14 7 Q21 13 28 6 M-2 19 Q7 13 14 19 Q21 25 28 18" fill="none" stroke={F} strokeWidth="2.4" strokeLinecap="round" />);
      case 'cross-lattice': return tile(18, 18, <path d="M9 0 V18 M0 9 H18 M4.5 4.5 h9 v9 h-9 Z" fill="none" stroke={F} strokeWidth="2.6" />);
      default: return null;
    }
  };
  const rolledPatternPreview = (id: RolledPattern) => (
    <svg viewBox="0 0 32 32" className="w-full h-full block" aria-hidden="true">
      <defs>{rolledPatternDef(id, `mat-prev-${id}`)}</defs>
      <rect width="32" height="32" fill={colour} />
      {id === 'flowers' ? (
        <g>{[[9, 10], [23, 10], [16, 22], [5, 25], [27, 25]].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            {[0, 72, 144, 216, 288].map(a => <circle key={a} cx={cx + 3 * Math.cos(a * Math.PI / 180)} cy={cy + 3 * Math.sin(a * Math.PI / 180)} r="2.7" fill={patternColour} />)}
            <circle cx={cx} cy={cy} r="1.6" fill={lace} />
          </g>
        ))}</g>
      ) : id !== 'none' && <rect width="32" height="32" fill={`url(#mat-prev-${id})`} />}
    </svg>
  );
  // --- Unrolled mat artwork (rectangle + arch), recolourable ---
  const star5 = (cx: number, cy: number, r: number, fill: string, key?: string) => (
    <path key={key} fill={fill} d={Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
      return `${i ? 'L' : 'M'}${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
    }).join(' ') + ' Z'} />
  );
  const star8 = (cx: number, cy: number, r: number, fill: string, key?: string) => (
    <path key={key} fill={fill} d={`M${cx} ${cy - r} L${cx + r * 0.32} ${cy - r * 0.32} L${cx + r} ${cy} L${cx + r * 0.32} ${cy + r * 0.32} L${cx} ${cy + r} L${cx - r * 0.32} ${cy + r * 0.32} L${cx - r} ${cy} L${cx - r * 0.32} ${cy - r * 0.32} Z`} />
  );
  const flowerAt = (cx: number, cy: number, r: number, key?: string) => (
    <g key={key}>
      {[0, 72, 144, 216, 288].map(a => (
        <circle key={a} cx={cx + r * 0.62 * Math.cos(a * Math.PI / 180)} cy={cy + r * 0.62 * Math.sin(a * Math.PI / 180)}
          r={r * 0.55} fill={patternColour} stroke={lace} strokeWidth="0.5" />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.38} fill={lace} />
    </g>
  );
  const crescentAt = (cx: number, cy: number, r: number, fill: string) => (
    <path fill={fill} d={`M${cx + r * 0.75} ${cy - r} A${r} ${r} 0 1 0 ${cx + r * 0.75} ${cy + r} A${r * 0.8} ${r * 0.8} 0 1 1 ${cx + r * 0.75} ${cy - r} Z`} />
  );
  // Border/interior tile for an unrolled style; transparent so the mat
  // colour shows through, pattern colour draws the motif.
  const unrolledTile = (style: string, uid: string) => {
    const F = pat, S = patSoft, L = lace;
    const tile = (w: number, h: number, body: React.ReactNode, transform?: string) => (
      <pattern key={uid} id={uid} width={w} height={h} patternUnits="userSpaceOnUse" patternTransform={transform}>{body}</pattern>
    );
    switch (style) {
      case 'circles': return tile(10, 10, <><circle cx="5" cy="5" r="3.6" fill="none" stroke={L} strokeWidth="1.6" /><circle cx="5" cy="5" r="1.5" fill={F} /></>);
      case 'vine': return tile(14, 14, <><path d="M0 11 Q3.5 3 7 7 Q10.5 11 14 3 M0 3 Q3.5 11 7 7 Q10.5 3 14 11" fill="none" stroke={F} strokeWidth="1.5" /><circle cx="7" cy="7" r="1.3" fill={S} /></>);
      case 'triangles': return tile(12, 10.4, <path d="M0 10.4 L6 0 L12 10.4 Z M-6 0 L0 10.4 L6 0 M6 0 L12 10.4 L18 0" fill="none" stroke={F} strokeWidth="1.1" />);
      case 'floral': return tile(16, 16, <g>{[0, 72, 144, 216, 288].map(a => <circle key={a} cx={8 + 2.6 * Math.cos(a * Math.PI / 180)} cy={8 + 2.6 * Math.sin(a * Math.PI / 180)} r="2.3" fill={patternColour} stroke={L} strokeWidth="0.5" />)}<circle cx="8" cy="8" r="1.6" fill={L} /><circle cx="0" cy="0" r="1.2" fill={S} /><circle cx="16" cy="0" r="1.2" fill={S} /><circle cx="0" cy="16" r="1.2" fill={S} /><circle cx="16" cy="16" r="1.2" fill={S} /></g>);
      case 'diamonds': return tile(12, 12, <><path d="M6 0.8 L11.2 6 L6 11.2 L0.8 6 Z" fill="none" stroke={F} strokeWidth="1.2" /><circle cx="6" cy="6" r="1.3" fill={S} /></>);
      case 'dots': return tile(9, 9, <><circle cx="2.2" cy="2.2" r="1.5" fill={F} /><circle cx="6.7" cy="6.7" r="1.5" fill={S} /></>);
      case 'stars': return tile(16, 16, <>{star8(8, 8, 5, F)}<circle cx="8" cy="8" r="1.4" fill={L} /><circle cx="0" cy="0" r="1.1" fill={S} /><circle cx="16" cy="16" r="1.1" fill={S} /></>);
      case 'stripes': return tile(12, 12, <rect width="5" height="12" fill={F} />, 'rotate(45)');
      case 'checker': return tile(16, 16, <><rect width="8" height="8" fill={F} fillOpacity="0.85" /><rect x="8" y="8" width="8" height="8" fill={F} fillOpacity="0.85" /><circle cx="4" cy="4" r="1.2" fill={L} /><circle cx="12" cy="12" r="1.2" fill={L} /></>);
      case 'lattice': return tile(14, 14, <path d="M7 0 L14 7 L7 14 L0 7 Z M7 3.5 L10.5 7 L7 10.5 L3.5 7 Z" fill="none" stroke={F} strokeWidth="1.3" />);
      case 'geometric': return tile(18, 18, <><path d="M9 2.6 L15.4 9 L9 15.4 L2.6 9 Z" fill="none" stroke={F} strokeWidth="1.3" /><circle cx="9" cy="9" r="1.8" fill={S} /><path d="M0 9 H3 M15 9 H18 M9 0 V3 M9 15 V18" stroke={F} strokeWidth="1.3" /></>);
      case 'quilt': return tile(15, 12, <path d="M0 8 Q3.75 1.5 7.5 5.5 Q11.25 1.5 15 8 Q11.25 12 7.5 9.5 Q3.75 12 0 8 Z" fill={S} fillOpacity="0.35" stroke={F} strokeWidth="1" />);
      default: return null;
    }
  };

  // Vertical rectangle mat. New styles: reference border pattern around
  // a plain centre (no mihrab middle, as Iman asked); classic unchanged.
  const rectMat = (style: RectPattern, uid: string, liveSurface?: string) => (
    <svg viewBox="0 0 64 128" className="w-full h-full block overflow-visible" aria-hidden="true">
      <defs>{unrolledTile(style === 'classic' ? 'diamonds' : style, uid)}</defs>
      <rect x="3" y="2" width="58" height="118" rx="3" fill={colour} stroke={deep} strokeWidth="2" />
      {style === 'classic' ? (<>
        <rect x="7" y="6" width="50" height="110" fill={`url(#${uid})`} opacity="0.95" />
        <rect x="7" y="6" width="50" height="110" fill="none" stroke={pat} strokeWidth="1.4" />
        {/* No mihrab figure in the rectangle mat: the middle is plain
            open space in the mat colour, framed by the border only */}
        <rect x="15" y="14" width="34" height="94" fill={colour} stroke={pat} strokeWidth="1.5" />
        <rect x="18" y="17" width="28" height="88" fill={deep} fillOpacity="0.22" stroke={patSoft} strokeWidth="0.9" />
      </>) : style === 'plain' ? (<>
        <rect x="8" y="7" width="48" height="108" fill="none" stroke={pat} strokeWidth="1.6" />
        <rect x="12" y="11" width="40" height="100" fill="none" stroke={patSoft} strokeWidth="1" />
        {/* No star in the middle: plain centre stays completely flat */}
      </>) : (<>
        {/* Best fit to Iman's image 3 (9-mat sheet): thick ornate border,
            fringe ticks at both ends, plain centre (middle removed) */}
        <rect x="6" y="5" width="52" height="112" fill={deep} fillOpacity="0.5" />
        <rect x="6" y="5" width="52" height="112" fill={`url(#${uid})`} />
        <rect x="6" y="5" width="52" height="112" fill="none" stroke={pat} strokeWidth="1.5" />
        <rect x="9.5" y="8.5" width="45" height="105" fill="none" stroke={lace} strokeOpacity="0.75" strokeWidth="0.9" />
        {star8(11, 10, 2.8, lace)}{star8(53, 10, 2.8, lace)}{star8(11, 112, 2.8, lace)}{star8(53, 112, 2.8, lace)}
        {/* Plain centre — pattern is the border only, no middle figure */}
        <rect x="17" y="16" width="30" height="90" fill={colour} stroke={pat} strokeWidth="1.5" />
        <rect x="20" y="19" width="24" height="84" fill={deep} fillOpacity="0.28" stroke={patSoft} strokeWidth="0.9" />
        {style === 'circles' && <>{star8(11, 61, 3.6, lace)}{star8(53, 61, 3.6, lace)}{star8(32, 10, 3.6, lace)}{star8(32, 112, 3.6, lace)}</>}
        {style === 'vine' && <>{star5(32, 10, 3.4, pat)}{star5(21, 10, 2.2, patSoft)}{star5(43, 10, 2.2, patSoft)}</>}
        {style === 'floral' && <>{flowerAt(11, 61, 4.4, 'fl')}{flowerAt(53, 61, 4.4, 'fr')}</>}
      </>)}
      {/* Fringe threads at both ends: same threads below, mirrored on top
          (negative length draws upward; overflow-visible lets them show) */}
      {liveSurface ? liveFringe(liveSurface, 'top', deep) : fringe(6, 58, 2, -6, deep)}
      {liveSurface ? liveFringe(liveSurface, 'bottom', deep) : fringe(6, 58, 120, 6, deep)}
    </svg>
  );

  // Arch mat: the mat itself IS the middle mihrab figure from the
  // reference mats (pointed dome top, stepped shoulders, straight
  // sides); stylish interiors inside that figure, mat + pattern colours.
  const archMat = (style: ArchPattern, uid: string) => {
    const arch = 'M8 120 L8 50 L13 50 Q13 32 21 21 Q27 13 32 4 Q37 13 43 21 Q51 32 51 50 L56 50 L56 120 Z';
    const inner = 'M12.5 116 L12.5 54.5 L17 54.5 Q17 37 24 27 Q29 20 32 13 Q35 20 40 27 Q47 37 47 54.5 L51.5 54.5 L51.5 116';
    const tileStyle = style === 'classic' ? 'quilt' : style === 'stars' ? 'floral' : style;
    const archFlowers: [number, number][] = [[13, 104], [13, 84], [13, 64], [15, 48], [20, 31], [26, 19], [32, 14], [38, 19], [44, 31], [49, 48], [51, 64], [51, 84], [51, 104]];
    return (
      <svg viewBox="0 0 64 128" className="w-full h-full block" aria-hidden="true">
        <defs>
          {unrolledTile(tileStyle, uid)}
          <clipPath id={`${uid}-clip`}><path d={arch} /></clipPath>
        </defs>
        <path d={arch} fill={colour} stroke={deep} strokeWidth="2" />
        <g clipPath={`url(#${uid}-clip)`}>
          {style !== 'plain' && style !== 'crescent' && style !== 'medallion' && style !== 'mosque' && (
            <rect x="4" y="0" width="56" height="122" fill={`url(#${uid})`} opacity={style === 'floral' || style === 'vine' || style === 'dots' ? 0.55 : 1} />
          )}
          {(style === 'floral' || style === 'vine' || style === 'dots') && (
            <path d="M18 114 L18 56 L21.5 56 Q21.5 41 27 33 Q30 28 32 24 Q34 28 37 33 Q42.5 41 42.5 56 L46 56 L46 114 Z" fill={colour} fillOpacity="0.88" stroke={pat} strokeWidth="1.2" />
          )}
          {style === 'floral' && archFlowers.map(([cx, cy], i) => flowerAt(cx, cy, 4.2, `af${i}`))}
          {style === 'vine' && archFlowers.map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="3" fill="none" stroke={pat} strokeWidth="1.4" />
          ))}
          {style === 'triangles' && <>{crescentAt(30, 20, 5, pat)}{star5(38, 15, 2.6, pat)}</>}
          {style === 'stars' && <>{star5(32, 18, 4.6, pat)}{star5(21, 24, 3, patSoft)}{star5(43, 24, 3, patSoft)}</>}
          {/* No stars on this one: flat centre, crescent only */}
          {style === 'crescent' && crescentAt(29, 26, 8, pat)}
          {style === 'medallion' && (<>
            {flowerAt(32, 52, 13, 'med')}
            {star8(32, 52, 4.4, lace)}
            {flowerAt(18, 96, 5, 'ml')}{flowerAt(46, 96, 5, 'mr')}{flowerAt(32, 24, 5, 'mt')}
            <path d="M18 96 Q24 76 32 66 Q40 76 46 96" fill="none" stroke={patSoft} strokeWidth="1.4" />
          </>)}
          {style === 'mosque' && (<>
            {star5(20, 30, 2.8, patSoft)}{star5(44, 30, 2.8, patSoft)}{star5(32, 20, 3.4, pat)}
            <g fill={patSoft} fillOpacity="0.9">
              <path d="M14 116 L14 96 Q14 86 20 84 Q20 76 24 74 L24 116 Z" />
              <path d="M50 116 L50 96 Q50 86 44 84 Q44 76 40 74 L40 116 Z" />
              <path d="M24 116 L24 92 Q24 78 32 72 Q40 78 40 92 L40 116 Z" />
              <rect x="31.2" y="62" width="1.6" height="10" />
            </g>
            {crescentAt(31, 58, 3.4, pat)}
            <path d="M29 116 L29 104 Q29 98 32 96 Q35 98 35 104 L35 116 Z" fill={deep} />
          </>)}
          {style === 'plain' && <path d="M17 114 L17 57 L20.5 57 Q20.5 42 26 34 Q29.5 29 32 25 Q34.5 29 38 34 Q43.5 42 43.5 57 L47 57 L47 114" fill="none" stroke={patSoft} strokeWidth="1.1" />}
        </g>
        <path d={inner} fill="none" stroke={pat} strokeWidth="1.4" />
        <circle cx="32" cy="4" r="2.2" fill={deep} />
        {/* No fringe threads under the arch mat */}
      </svg>
    );
  };

  // Rolled mat artwork, reusable for the room widget and for the
  // example in the centred pattern/colour screen (unique SVG ids).
  const rolledMat = (uid: string, className: string) => (
    <svg viewBox="0 0 128 64" className={className} role="img" aria-label={tooltip}>
      <defs>
        <linearGradient id={`${uid}-roll`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={light} /><stop offset="45%" stopColor={colour} /><stop offset="100%" stopColor={deep} />
        </linearGradient>
        <linearGradient id={`${uid}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="32%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="78%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.20" />
        </linearGradient>
        <clipPath id={`${uid}-body`}><path d="M16 8 L112 8 Q124 8 124 32 Q124 56 112 56 L16 56 Z" /></clipPath>
        {rolledPatternDef(rolledPattern, `${uid}-pattern`)}
      </defs>
      {/* Rolled mat: oval cylinder fully covered in pink flowers + white
          lace arabesque like the reference — no empty middle, no bow/strings.
          The colour picker recolours the base; flowers/lace stay visible. */}
      <path d="M16 8 L112 8 Q124 8 124 32 Q124 56 112 56 L16 56 Z" fill={`url(#${uid}-roll)`} stroke={deep} strokeWidth="1.6" />
      <g clipPath={`url(#${uid}-body)`}>
        {rolledPattern === 'flowers' && (<>
        {/* Dusty-pink floral bands at both ends, as in the reference */}
        <rect x="22" y="8" width="18" height="48" fill={patSoft} fillOpacity="0.55" />
        <rect x="102" y="8" width="20" height="48" fill={patSoft} fillOpacity="0.55" />
        {/* White lace arabesque medallions spanning the whole roll */}
        {[40, 66, 92].map(cx => (
          <g key={cx} fill={lace} fillOpacity="0.16" stroke={lace} strokeOpacity="0.95" style={{ filter: '(0 0 1.2px rgba(90,40,60,0.55))' }}>
            <path d={`M${cx} 9 Q${cx + 13} 16 ${cx + 12} 32 Q${cx + 13} 48 ${cx} 55 Q${cx - 13} 48 ${cx - 12} 32 Q${cx - 13} 16 ${cx} 9 Z`} strokeWidth="1.7" />
            <path d={`M${cx} 14 Q${cx + 9} 20 ${cx + 8.5} 32 Q${cx + 9} 44 ${cx} 50 Q${cx - 9} 44 ${cx - 8.5} 32 Q${cx - 9} 20 ${cx} 14 Z`} fill="none" strokeWidth="1" strokeOpacity="0.8" />
            <circle cx={cx} cy="32" r="2.4" fillOpacity="0.35" strokeWidth="0.9" />
            {[18, 25, 39, 46].map(cy => <circle key={cy} cx={cx} cy={cy} r="1.5" fillOpacity="0.3" strokeWidth="0.8" />)}
          </g>
        ))}
        {/* Scalloped lace seams between the medallions */}
        {[53, 79].map(x => (
          <path key={x} d={`M${x} 8 q4 6 0 12 q-4 6 0 12 q4 6 0 12 q-4 6 0 12`} fill="none" stroke={lace} strokeOpacity="0.85" strokeWidth="1.3" />
        ))}
        {/* Dense pink flowers + sage leaves over every part of the roll */}
        {[16, 32, 48].map((cy, row) =>
          [28, 44, 60, 76, 92, 108].map((baseX, col) => {
            const cx = baseX + (row % 2 ? 8 : 0);
            const petal = petalShades[(row + col) % 3];
            return (
              <g key={`${row}-${col}`}>
                <ellipse cx={cx - 6} cy={cy + 4} rx="4.4" ry="2" fill="#8fae94" fillOpacity="0.9" transform={`rotate(-32 ${cx - 6} ${cy + 4})`} />
                <ellipse cx={cx + 6} cy={cy - 4} rx="4.4" ry="2" fill="#a7c2a4" fillOpacity="0.9" transform={`rotate(-32 ${cx + 6} ${cy - 4})`} />
                {[0, 72, 144, 216, 288].map(a => (
                  <circle key={a} cx={cx + 3.4 * Math.cos(a * Math.PI / 180)} cy={cy + 3.4 * Math.sin(a * Math.PI / 180)}
                    r="3.1" fill={petal} stroke="#ffffff" strokeOpacity="0.65" strokeWidth="0.7" />
                ))}
                <circle cx={cx} cy={cy} r="1.9" fill={lace} stroke="#ffffff" strokeOpacity="0.8" strokeWidth="0.6" />
              </g>
            );
          })
        )}
        {/* Tiny buds + cute gold sparkle stars in the gaps */}
        {[[36, 24], [52, 40], [68, 24], [84, 40], [100, 24], [116, 40], [36, 40], [100, 40]].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="2" fill={patternColour} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.6" />
            <circle cx={cx} cy={cy} r="0.8" fill="#fff3f8" />
          </g>
        ))}
        {[[47, 15], [73, 49], [99, 15], [60, 32], [86, 32]].map(([cx, cy]) => (
          <path key={`${cx}-${cy}`} d={`M${cx} ${cy - 3.4} Q${cx + 0.9} ${cy - 0.9} ${cx + 3.4} ${cy} Q${cx + 0.9} ${cy + 0.9} ${cx} ${cy + 3.4} Q${cx - 0.9} ${cy + 0.9} ${cx - 3.4} ${cy} Q${cx - 0.9} ${cy - 0.9} ${cx} ${cy - 3.4} Z`}
            fill={pat} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="0.5" />
        ))}
        </>)}
        {rolledPattern !== 'flowers' && rolledPattern !== 'none' && (
          <rect x="16" y="8" width="108" height="48" fill={`url(#${uid}-pattern)`} />
        )}
        {/* Cylindrical shading over the pattern */}
        <rect x="16" y="8" width="108" height="48" fill={`url(#${uid}-shade)`} />
      </g>
      <path d="M16 8 L112 8 Q124 8 124 32 Q124 56 112 56 L16 56 Z" fill="none" stroke={deep} strokeWidth="1.6" />
      {/* Oval rolled end with spiral + floral dots */}
      <ellipse cx="16" cy="32" rx="9" ry="24" fill={light} stroke={deep} strokeWidth="1.6" />
      {rolledPattern !== 'flowers' && rolledPattern !== 'none' && (
        <ellipse cx="16" cy="32" rx="9" ry="24" fill={`url(#${uid}-pattern)`} />
      )}
      <ellipse cx="16" cy="32" rx="6" ry="17" fill="none" stroke={rolledPattern === 'none' ? deep : patternColour} strokeOpacity="0.85" strokeWidth="1.6" />
      <ellipse cx="16" cy="32" rx="3" ry="9.5" fill="none" stroke={deep} strokeWidth="1.4" />
      <ellipse cx="16" cy="32" rx="1.2" ry="4" fill={rolledPattern === 'none' ? deep : patternColour} />
      {rolledPattern === 'flowers' && [[13, 16], [19, 24], [13, 40], [19, 48]].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" fill={patternColour} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.5" />
      ))}
    </svg>
  );

  // Ground perspective for an unrolled mat: the flat artwork is laid
  // on the floor plane. Behind = foot end towards the viewer, far end
  // receding; left/right = long side across the view with the head
  // end pointing left/right (the mat is turned sideways, then the
  // ground plane tilts away). Depth drives the tilt angle and the
  // perspective distance, so dragging it visibly deepens the floor.
  const groundMat = (content: React.ReactNode, variant: 'room' | 'example') => {
    const side = matPov === 'left' || matPov === 'right';
    const angle = 8 + matDepth * 0.6;
    const persp = Math.round(460 - matDepth * 2.6);
    const grow = 1 + matDepth / 500;
    const transform = matPov === 'above' ? undefined
      : matPov === 'behind' ? `perspective(${persp}px) rotateX(${angle}deg) scale(${grow})`
      : `translate(-50%, -50%) perspective(${persp}px) rotateX(${angle}deg) rotate(${matPov === 'right' ? 90 : -90}deg) scale(${grow})`;
    const outer = variant === 'room'
      ? (side ? 'relative w-[88px] h-11 sm:w-32 sm:h-16' : 'relative w-11 h-[88px] sm:w-16 sm:h-32')
      : (side ? 'relative w-32 h-16 sm:w-40 sm:h-20' : 'relative w-20 h-40 sm:w-24 sm:h-48');
    const inner = side
      ? (variant === 'room' ? 'absolute left-1/2 top-1/2 w-11 h-[88px] sm:w-16 sm:h-32' : 'absolute left-1/2 top-1/2 w-16 h-32 sm:w-20 sm:h-40')
      : 'absolute inset-0';
    return (
      <div className={outer} role={variant === 'room' ? 'img' : undefined} aria-label={variant === 'room' ? tooltip : undefined}>
        {/* No shadow around the mat (Iman asked for it removed) */}
        <div className={inner} style={{ transform, transformOrigin: 'center center' }}>
          {content}
        </div>
      </div>
    );
  };

  // Live example for the left of the centred settings screen:
  // exactly how the mat in the room looks with the current choices.
  const matExample = design === 'ornate' ? groundMat(rectMat(rectPattern, 'mat-example-rect', 'example'), 'example')
    : design === 'quilted' ? groundMat(archMat(archPattern, 'mat-example-arch'), 'example')
    : rolledMat('mat-example', 'w-32 h-16 sm:w-48 sm:h-24');
  const patternName = design === 'rolled' ? t(`mat.pattern.${rolledPattern}`)
    : design === 'ornate' ? t(`mat.pattern.rect.${rectPattern}`) : t(`mat.pattern.arch.${archPattern}`);

  return (
   <>
    <div data-info-label={tooltip} className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: state.position.x, top: state.position.y, transform: `scale(${state.scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={onOpen}>
     <div className="relative" style={{ transform: `rotate(${state.rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={t(`mat.design.${nextDesign}`)} className={`${btn} -top-2 -left-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleDesign(); }}>
        <Layers className="w-3 h-3" />
      </button>
      <button type="button" aria-label={t('widget.settings')} className={`${btn} -top-2 -right-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      {design === 'ornate' && groundMat(rectMat(rectPattern, 'mat-rect-main', 'room'), 'room')}
      {design === 'quilted' && groundMat(archMat(archPattern, 'mat-arch-main'), 'room')}
      {design === 'rolled' && rolledMat('mat-rolled-main', 'w-[88px] h-11 sm:w-32 sm:h-16')}
      {design !== 'rolled' && (
        <button type="button" aria-label={t('mat.perspective.drag')} title={t('mat.perspective.drag')}
          className={`${btn} -bottom-2 -left-2 cursor-grab active:cursor-grabbing`}
          style={{ touchAction: 'none' }}
          onMouseDown={stop} onTouchStart={touchStop} onClick={stop}
          onPointerDown={povDragStart} onPointerMove={povDragMove}
          onPointerUp={povDragEnd} onPointerCancel={povDragEnd} onKeyDown={povKeyDown}>
          <Move3d className="w-3 h-3" />
        </button>
      )}
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      example={matExample}
      caption={`${t(`mat.design.${design}`)}\n${patternName}${design !== 'rolled' && matPov !== 'above' ? `\n${t(`mat.pov.${matPov}`)} · ${matDepth}%` : ''}`}
      preset={{ iconId: 'prayer-mat', roomId, applyStyle, getStyle: () => ({ design, colour, custom, patternColour, patternCustom, rolledPattern, rectPattern, archPattern, matPov, matDepth }) }}
      sections={[
        { kind: 'patterns', children: (
    design === 'rolled' ? (
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {ROLLED_PATTERNS.map(id => (
          <button key={id} type="button" aria-label={t(`mat.pattern.${id}`)} aria-pressed={rolledPattern === id} disabled={!matPatternsFree && id !== 'none'} title={!matPatternsFree && id !== 'none' ? t('game.locked') : undefined} onClick={() => pickRolledPattern(id)}
            className={`flex h-14 flex-col overflow-hidden rounded-md border ${rolledPattern === id ? 'ring-2 ring-white border-white' : 'border-white/40'}`}>
            <span className="block min-h-0 w-full flex-1">{rolledPatternPreview(id)}</span>
            <span className="w-full truncate px-0.5 pb-0.5 text-[10px] leading-tight text-white">{t(`mat.pattern.${id}`)}</span>
          </button>
        ))}
      </div>
    ) : design === 'ornate' ? (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {RECT_PATTERNS.map(id => (
          <button key={id} type="button" aria-label={t(`mat.pattern.rect.${id}`)} aria-pressed={rectPattern === id} disabled={!matPatternsFree && id !== 'plain'} title={!matPatternsFree && id !== 'plain' ? t('game.locked') : undefined} onClick={() => pickRectPattern(id)}
            className={`flex h-28 flex-col items-center gap-1 overflow-hidden rounded-md border bg-white/5 p-1 ${rectPattern === id ? 'ring-2 ring-white border-white' : 'border-white/40'}`}>
            <span className="block h-20 w-10">{rectMat(id, `mat-rect-prev-${id}`)}</span>
            <span className="line-clamp-2 text-center text-[10px] leading-tight text-white">{t(`mat.pattern.rect.${id}`)}</span>
          </button>
        ))}
      </div>
    ) : (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {ARCH_PATTERNS.map(id => (
          <button key={id} type="button" aria-label={t(`mat.pattern.arch.${id}`)} aria-pressed={archPattern === id} disabled={!matPatternsFree && id !== 'plain'} title={!matPatternsFree && id !== 'plain' ? t('game.locked') : undefined} onClick={() => pickArchPattern(id)}
            className={`flex h-28 flex-col items-center gap-1 overflow-hidden rounded-md border bg-white/5 p-1 ${archPattern === id ? 'ring-2 ring-white border-white' : 'border-white/40'}`}>
            <span className="block h-20 w-10">{archMat(id, `mat-arch-prev-${id}`)}</span>
            <span className="line-clamp-2 text-center text-[10px] leading-tight text-white">{t(`mat.pattern.arch.${id}`)}</span>
          </button>
        ))}
      </div>
    )
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
            <ColourSwatches label={t('mat.colour.mat')} value={colour} allowed={matPatternsFree ? undefined : isBrown} onPick={pickColour} />
            <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={matPatternsFree ? undefined : isBrown} onPick={pickPatternColour} />
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={MAT_CYCLE.map(d => ({
              id: d, label: t(`mat.design.${d}`), selected: design === d, onPick: () => pickDesign(d),
              locked: !matStylesFree && d !== 'quilted',
            }))} />
            {design !== 'rolled' && (
              <div>
                <div className="mb-2 text-sm font-medium text-white">{t('mat.perspective')}</div>
                <StyleOptions options={MAT_POVS.map(pov => ({
                  id: pov, label: t(`mat.pov.${pov}`), selected: matPov === pov, onPick: () => pickPov(pov),
                }))} />
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-sm font-medium text-white">
                    <label htmlFor="mat-depth">{t('mat.perspective.depth')}</label>
                    <span className="font-mono text-xs text-white/60">{matDepth}%</span>
                  </div>
                  <input id="mat-depth" type="range" min={0} max={100} step={1} value={matDepth}
                    aria-label={t('mat.perspective.depth')}
                    onChange={e => pickDepth(Number(e.target.value), matPov === 'above' ? 'behind' : matPov)}
                    className="w-full accent-white" />
                  <p className="mt-1 text-xs leading-tight text-white/60">{t('mat.perspective.hint')}</p>
                </div>
              </div>
            )}
          </div>
        ) },
      ]} />
   </>
  );
};

// --- Dhikr counter widget: poseable prayer beads / digital finger counter ---
// The oval stone-bead style was removed at Iman's request. The beads
// are a doll: 27 balls on a string plus a tail (imam bead, ornate cap,
// two chain ends with leaf charms), and EVERY part is its own body
// part. In the settings window the example is draggable ball by ball
// with a fluid follow (near parts move with the held part, far parts
// lag and sag). The strings / long tassel / chains are NOT a rigid
// fan shape: they are Verlet hair strands (ropePhysics.ts) pinned
// under the cap/pendant, hanging straight down under gravity,
// lagging and swinging when the gold piece is dragged, bending at
// every contact and laying flat / spreading on the floor of the
// posing canvas when lowered onto it. The bead pose stays as left
// on release, in the room and after refresh, until rearranged.
type DhikrDesign = 'beads' | 'digital';
const DHIKR_CYCLE: DhikrDesign[] = ['beads', 'digital'];
const DHIKR_DEFAULTS: Record<DhikrDesign, string> = { beads: '#15803d', digital: '#1d4ed8' };
type DhikrPattern = 'plain' | 'wood' | 'marble' | 'dots' | 'stripes' | 'sparkle';
const DHIKR_PATTERNS: DhikrPattern[] = ['plain', 'wood', 'marble', 'dots', 'stripes', 'sparkle'];
// Bead styles from Iman's photos: shiny glass beads, woody beads,
// marble, matte stone (round — the removed oval style stays removed),
// and a small + big ball combo with turquoise barrel beads.
type DhikrMaterial = 'shiny' | 'woody' | 'marble' | 'stone' | 'combo';
const DHIKR_MATERIALS: DhikrMaterial[] = ['shiny', 'woody', 'marble', 'stone', 'combo'];
const DHIKR_MATERIAL_DEFAULTS: Record<DhikrMaterial, string> = {
  shiny: '#15803d', woody: '#b07a3f', marble: '#0f766e', stone: '#6b7280', combo: '#14b8a6',
};
const DHIKR_MATERIAL_PATTERNS: Record<DhikrMaterial, DhikrPattern> = {
  shiny: 'plain', woody: 'wood', marble: 'marble', stone: 'dots', combo: 'plain',
};
// Tail extras: feathers with end balls, plain strings, balls only,
// feathers without balls, a long tassel of hanging strings (the
// blue bundle in Iman's photo), or no extras at all. The existing
// feather options stay; the tassel is an extra choice beside them.
type DhikrExtras = 'feather' | 'strings' | 'balls' | 'feather-no-balls' | 'tassel' | 'none';
const DHIKR_EXTRAS: DhikrExtras[] = ['feather', 'strings', 'balls', 'feather-no-balls', 'tassel', 'none'];
type DhikrHolder = 'gold' | 'silver';
// Digital counter styles from Iman's photos: diamond/pearl frame,
// coloured rim+buttons with black inside, one-colour with different
// shade buttons (+ strap), phone with separate interface colour,
// smart ring with counter / plain ring without, handheld with tassel.
type DhikrDigitalStyle = 'diamond' | 'colour-buttons' | 'same-colour' | 'phone' | 'ring' | 'ring-plain' | 'handheld';
const DHIKR_DIGITAL_STYLES: DhikrDigitalStyle[] = ['diamond', 'colour-buttons', 'same-colour', 'phone', 'ring', 'ring-plain', 'handheld'];
const DHIKR_DIGITAL_DEFAULTS: Record<DhikrDigitalStyle, { colour: string; extra: string; iface: string; tassel: string }> = {
  diamond: { colour: '#f8f3e7', extra: '#d4af37', iface: '#111111', tassel: '#d4af37' },
  'colour-buttons': { colour: '#06b6d4', extra: '#06b6d4', iface: '#111111', tassel: '#06b6d4' },
  'same-colour': { colour: '#0ea5e9', extra: '#0369a1', iface: '#111111', tassel: '#0ea5e9' },
  phone: { colour: '#111827', extra: '#22d3ee', iface: '#22d3ee', tassel: '#22d3ee' },
  ring: { colour: '#111111', extra: '#d4af37', iface: '#111111', tassel: '#d4af37' },
  'ring-plain': { colour: '#b76e79', extra: '#f9a8d4', iface: '#111111', tassel: '#b76e79' },
  handheld: { colour: '#7f1d1d', extra: '#dc2626', iface: '#111111', tassel: '#dc2626' },
};
const DHIKR_EXAMPLES = [
  { ar: 'سبحان الله', tr: 'Subhan Allah' },
  { ar: 'الحمد لله', tr: 'Alhamdu-lil-lah' },
  { ar: 'لا إله إلا الله', tr: 'La ilaha illallah' },
  { ar: 'الله أكبر', tr: 'Allahu Akbar' },
  { ar: 'أستغفر الله', tr: 'Astaghfirullah' },
  { ar: 'لا حول ولا قوة إلا بالله', tr: 'La hawla wala quwwata illa billah' },
  { ar: 'سبحان الله وبحمده', tr: 'Subhan Allahi wa bi hamdihi' },
  { ar: 'سبحان الله العظيم', tr: 'Subhan Allahil Azim' },
];

// Pose nodes: the balls first, then imam bead, cap, two chain end
// beads and two leaf charms (the tail). Canvas is 360 x 160: much
// wider than the old 190 box, so the beads can lie flat at full
// length (27 balls x 10.4 spacing = ~270 plus the tail) without a
// wall forcing them to bend. There is still a wall/floor all round
// for the strand physics — just a bigger box. Six balls were
// removed (33 -> 27) so the string fits the posing space.
const DHIKR_CANVAS_W = 360;
const DHIKR_CANVAS_H = 160;
const DHIKR_CX = DHIKR_CANVAS_W / 2;
const DHIKR_CY = DHIKR_CANVAS_H / 2;
interface PoseNode { x: number; y: number }
const DHIKR_BEADS = 27;
const DHIKR_IMAM = DHIKR_BEADS;
const DHIKR_CAP = DHIKR_BEADS + 1;
const DHIKR_END1 = DHIKR_BEADS + 2;
const DHIKR_END2 = DHIKR_BEADS + 3;
const DHIKR_LEAF1 = DHIKR_BEADS + 4;
const DHIKR_LEAF2 = DHIKR_BEADS + 5;
const DHIKR_NODES = DHIKR_BEADS + 6;
// Centre-to-centre distance of neighbouring balls: the ball diameter
// (2 x 4.9) plus a hair of string, so balls sit against each other
// with no empty string showing between them.
const DHIKR_SPACING = 10.4;
// Keep every part inside the canvas with room for the extras that
// hang below their node (feather tips, tassel bundle), so the bottom
// of the extras is always visible and grabbable, never clipped off
// at the edge of the example.
const clampNode = (n: PoseNode): PoseNode => ({
  x: Math.min(DHIKR_CANVAS_W - 14, Math.max(14, n.x)), y: Math.min(144, Math.max(10, n.y)),
});
// Saved poses from the old 190-wide canvas are shifted to the centre
// of the wider canvas once (marked by poseCanvas in the saved style),
// so a pose keeps its shape with empty room either side.
const dhikrShiftOldPose = (nodes: PoseNode[], poseCanvas: unknown): PoseNode[] =>
  poseCanvas === DHIKR_CANVAS_W ? nodes
    : nodes.map(n => ({ x: n.x + (DHIKR_CANVAS_W - 190) / 2, y: n.y }));
// Smooth curve through points (Catmull-Rom -> cubic Bezier), used to
// render each simulated hair strand through its particles.
const smoothPath = (pts: PoseNode[]): string => {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0].x} ${pts[0].y} L${pts[1].x} ${pts[1].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6} ${p2.x} ${p2.y}`;
  }
  return d;
};
// Spread `count` balls evenly along a path (by arc length), so every
// gap between neighbours is the same instead of some balls bunching
// up while empty string shows elsewhere.
const dhikrResample = (pts: PoseNode[], count: number, loop: boolean): PoseNode[] => {
  const path = loop ? [...pts, pts[0]] : pts;
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  }
  const total = cum[cum.length - 1];
  if (!(total > 0)) return pts.slice(0, count);
  const out: PoseNode[] = [];
  let seg = 1;
  for (let i = 0; i < count; i++) {
    const target = total * i / (loop ? count : count - 1);
    while (seg < cum.length - 1 && cum[seg] < target) seg++;
    const len = cum[seg] - cum[seg - 1] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[seg - 1]) / len));
    out.push({
      x: path[seg - 1].x + (path[seg].x - path[seg - 1].x) * f,
      y: path[seg - 1].y + (path[seg].y - path[seg - 1].y) * f,
    });
  }
  return out;
};
// Close any empty-string gaps in a pose: redistribute the balls
// evenly along the string they already follow, then shrink the whole
// arrangement (tail included, around the balls' centre) until
// neighbours sit at DHIKR_SPACING. The shape/pose is kept, only the
// gaps where removed balls used to be are closed. Poses that are
// already tight are returned untouched.
const dhikrTighten = (nodes: PoseNode[], loop: boolean): PoseNode[] => {
  const beads = nodes.slice(0, DHIKR_BEADS);
  const segLen = (a: PoseNode, b: PoseNode) => Math.hypot(b.x - a.x, b.y - a.y);
  let maxSeg = 0;
  for (let i = 0; i < DHIKR_BEADS - 1; i++) maxSeg = Math.max(maxSeg, segLen(beads[i], beads[i + 1]));
  if (loop) maxSeg = Math.max(maxSeg, segLen(beads[DHIKR_BEADS - 1], beads[0]));
  if (maxSeg <= DHIKR_SPACING * 1.06) return nodes.map(clampNode);
  const even = dhikrResample(beads, DHIKR_BEADS, loop);
  let chord = 0;
  for (let i = 0; i < DHIKR_BEADS - 1; i++) chord += segLen(even[i], even[i + 1]);
  if (loop) chord += segLen(even[DHIKR_BEADS - 1], even[0]);
  chord /= loop ? DHIKR_BEADS : DHIKR_BEADS - 1;
  const scale = chord > 0 ? Math.min(1, DHIKR_SPACING / chord) : 1;
  const cx = even.reduce((s, n) => s + n.x, 0) / DHIKR_BEADS;
  const cy = even.reduce((s, n) => s + n.y, 0) / DHIKR_BEADS;
  return [...even, ...nodes.slice(DHIKR_BEADS)].map(n => clampNode({
    x: cx + (n.x - cx) * scale, y: cy + (n.y - cy) * scale,
  }));
};
type DhikrPoseKind = 'draped' | 'hanging' | 'lying';
const dhikrDefaultPose = (kind: DhikrPoseKind): { nodes: PoseNode[]; loop: boolean } => {
  // Sample the curve densely, then place the balls evenly along it
  // (arc length) so neighbours are equally spaced with no empty
  // string between them.
  const curve: PoseNode[] = [];
  if (kind === 'lying') {
    // S-curve lying across a surface, tail hanging off the right end
    for (let i = 0; i <= 200; i++) {
      const f = i / 200;
      curve.push({ x: 105 + f * 124, y: 58 + 36 * Math.sin(f * Math.PI * 2.6 - 0.4) + f * 10 });
    }
    const beads = dhikrResample(curve, DHIKR_BEADS, false);
    const end = beads[DHIKR_BEADS - 1];
    return { loop: false, nodes: dhikrLengthenTail(dhikrTighten([...beads,
      { x: end.x + 9, y: end.y + 7 }, { x: end.x + 12, y: end.y + 16 },
      { x: end.x + 1, y: end.y + 29 }, { x: end.x + 20, y: end.y + 31 },
      { x: end.x - 1, y: end.y + 39 }, { x: end.x + 22, y: end.y + 41 }], false), 'feather') };
  }
  // Draped loop (like Iman's photos: part lying higher, the rest
  // falling with gravity, tail hanging from the low junction) or a
  // hanging loop seen from the front.
  const cx = DHIKR_CX, cy = kind === 'draped' ? 54 : 48;
  const rx = kind === 'draped' ? 62 : 44, ry = kind === 'draped' ? 36 : 40;
  const rot = kind === 'draped' ? -17 * Math.PI / 180 : 0;
  const start = kind === 'draped' ? 2.0 : Math.PI / 2;
  for (let i = 0; i < 200; i++) {
    const a = start + i / 200 * Math.PI * 2;
    const ex = rx * Math.cos(a), ey = ry * Math.sin(a);
    curve.push({ x: cx + ex * Math.cos(rot) - ey * Math.sin(rot), y: cy + ex * Math.sin(rot) + ey * Math.cos(rot) });
  }
  const beads = dhikrResample(curve, DHIKR_BEADS, true);
  const j = beads[0];
  return { loop: true, nodes: dhikrLengthenTail(dhikrTighten([...beads,
    { x: j.x - 4, y: j.y + 13 }, { x: j.x - 6, y: j.y + 23 },
    { x: j.x - 18, y: j.y + 35 }, { x: j.x + 5, y: j.y + 37 },
    { x: j.x - 20, y: j.y + 45 }, { x: j.x + 8, y: j.y + 47 }], true), 'feather') };
};
const dhikrEdges = (loop: boolean): [number, number][] => {
  const edges: [number, number][] = [];
  for (let i = 0; i < DHIKR_BEADS - 1; i++) edges.push([i, i + 1]);
  if (loop) edges.push([DHIKR_BEADS - 1, 0]);
  edges.push([0, DHIKR_IMAM], [DHIKR_BEADS - 1, DHIKR_IMAM], [DHIKR_IMAM, DHIKR_CAP], [DHIKR_CAP, DHIKR_END1], [DHIKR_CAP, DHIKR_END2], [DHIKR_END1, DHIKR_LEAF1], [DHIKR_END2, DHIKR_LEAF2]);
  return edges;
};

// Feather/string tails hang on much longer strings (like Iman's
// photos): push the end balls / feathers away from the cap to a
// minimum string length, keeping the direction they were posed in.
const dhikrLengthenTail = (nodes: PoseNode[], extras: DhikrExtras): PoseNode[] => {
  if (extras === 'none' || extras === 'balls') return nodes;
  const out = nodes.map(n => ({ ...n }));
  const stretch = (from: number, to: number, min: number, fallback: PoseNode) => {
    const a = out[from], b = out[to];
    let vx = b.x - a.x, vy = b.y - a.y;
    const len = Math.hypot(vx, vy);
    if (len >= min) return;
    if (len < 0.01) { vx = fallback.x; vy = fallback.y; }
    const l = Math.hypot(vx, vy) || 1;
    out[to] = clampNode({ x: a.x + vx / l * min, y: a.y + vy / l * min });
  };
  if (extras === 'feather') {
    stretch(DHIKR_CAP, DHIKR_END1, 30, { x: -0.5, y: 1 });
    stretch(DHIKR_CAP, DHIKR_END2, 30, { x: 0.5, y: 1 });
    stretch(DHIKR_END1, DHIKR_LEAF1, 30, { x: -0.3, y: 1 });
    stretch(DHIKR_END2, DHIKR_LEAF2, 30, { x: 0.3, y: 1 });
  } else if (extras === 'feather-no-balls') {
    stretch(DHIKR_CAP, DHIKR_LEAF1, 54, { x: -0.5, y: 1 });
    stretch(DHIKR_CAP, DHIKR_LEAF2, 54, { x: 0.5, y: 1 });
  } else if (extras === 'strings') {
    stretch(DHIKR_CAP, DHIKR_END1, 34, { x: -0.5, y: 1 });
    stretch(DHIKR_CAP, DHIKR_END2, 34, { x: 0.5, y: 1 });
    // The leaf nodes are the bottom tips of the string strands, so
    // the strands hang long and their bottom ends can be dragged.
    stretch(DHIKR_END1, DHIKR_LEAF1, 30, { x: -0.3, y: 1 });
    stretch(DHIKR_END2, DHIKR_LEAF2, 30, { x: 0.3, y: 1 });
  } else if (extras === 'tassel') {
    // One long bundle: the first leaf node becomes the tassel tip,
    // hanging far below the cap/pendant like the photo.
    stretch(DHIKR_CAP, DHIKR_LEAF1, 58, { x: 0, y: 1 });
  }
  return out;
};

const DhikrWidget = ({ roomId, state, isDragging, isOpen, onOpen, onClose, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string; state: ComponentState; isDragging: boolean; isOpen: boolean;
  onOpen: () => void; onClose: () => void;
  onMouseDown: (e: React.MouseEvent) => void; onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void; onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  // Beads and digital counter are customised separately and saved
  // per room: switching to the digital counter (or another room)
  // never changes the beads as adjusted here, and vice versa. The
  // count/record stay global, in their own key.
  const key = widgetStyleKey('dhikr', roomId);
  const load = () => loadWidgetStyle('dhikr', roomId, 'dhikr-counter-v1');
  const loadCount = () => {
    try {
      const raw = localStorage.getItem('dhikr-count-v1');
      if (raw) return JSON.parse(raw);
      const legacy = JSON.parse(localStorage.getItem('dhikr-counter-v1') || '{}');
      return { count: legacy.count, record: legacy.record };
    } catch { return {}; }
  };
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  const [design, setDesign] = useState<DhikrDesign>(() => { const v = load(); return DHIKR_CYCLE.includes(v.design as DhikrDesign) ? v.design as DhikrDesign : 'beads'; });
  const hexOk = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null;
  const [beadsColour, setBeadsColour] = useState<string>(() => {
    const v = load();
    // A saved oval-stone style (removed) falls back to the round beads
    // and their default colour, unless the colour was chosen by hand.
    if (!DHIKR_CYCLE.includes(v.design as DhikrDesign) && v.custom !== true) return DHIKR_DEFAULTS.beads;
    return hexOk(v.beadsColour) ?? (v.design !== 'digital' ? hexOk(v.colour) : null) ?? DHIKR_DEFAULTS.beads;
  });
  const [digitalColour, setDigitalColour] = useState<string>(() => {
    const v = load();
    return hexOk(v.digitalColour) ?? (v.design === 'digital' ? hexOk(v.colour) : null)
      ?? DHIKR_DIGITAL_DEFAULTS[DHIKR_DIGITAL_STYLES.includes(v.digitalStyle as DhikrDigitalStyle) ? v.digitalStyle as DhikrDigitalStyle : 'colour-buttons'].colour;
  });
  const [custom, setCustom] = useState<boolean>(() => load().custom === true);
  const [pattern, setPattern] = useState<DhikrPattern>(() => { const v = load(); return DHIKR_PATTERNS.includes(v.pattern as DhikrPattern) ? v.pattern as DhikrPattern : 'plain'; });
  const [patternColour, setPatternColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f5e6c8'; });
  const [material, setMaterial] = useState<DhikrMaterial>(() => { const v = load(); return DHIKR_MATERIALS.includes(v.material as DhikrMaterial) ? v.material as DhikrMaterial : 'shiny'; });
  const [extras, setExtras] = useState<DhikrExtras>(() => { const v = load(); return DHIKR_EXTRAS.includes(v.extras as DhikrExtras) ? v.extras as DhikrExtras : 'feather'; });
  const [beadsExtra, setBeadsExtra] = useState<string>(() => {
    const v = load();
    return hexOk(v.beadsExtra) ?? (v.design !== 'digital' ? hexOk(v.extraColour) : null) ?? '#15803d';
  });
  const [digitalExtra, setDigitalExtra] = useState<string>(() => {
    const v = load();
    return hexOk(v.digitalExtra) ?? (v.design === 'digital' ? hexOk(v.extraColour) : null) ?? '#06b6d4';
  });
  // Feathers / strings have their own colour, separate from the
  // extras (imam bead + end balls) and from the holder (gold/silver).
  const [featherColour, setFeatherColour] = useState<string>(() => {
    const v = load();
    return hexOk(v.featherColour) ?? hexOk(v.beadsExtra) ?? (v.design !== 'digital' ? hexOk(v.extraColour) : null) ?? '#15803d';
  });
  const [holder, setHolder] = useState<DhikrHolder>(() => load().holder === 'gold' ? 'gold' : 'silver');
  const [digitalStyle, setDigitalStyle] = useState<DhikrDigitalStyle>(() => { const v = load(); return DHIKR_DIGITAL_STYLES.includes(v.digitalStyle as DhikrDigitalStyle) ? v.digitalStyle as DhikrDigitalStyle : 'colour-buttons'; });
  const hex = (v: unknown, fb: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fb;
  const [interfaceColour, setInterfaceColour] = useState<string>(() => hex(load().interfaceColour, '#22d3ee'));
  const [tasselColour, setTasselColour] = useState<string>(() => hex(load().tasselColour, '#dc2626'));
  const [pose, setPose] = useState<PoseNode[]>(() => {
    const v = load();
    const valid = Array.isArray(v.pose)
      && (v.pose as PoseNode[]).every((n: PoseNode) => n && Number.isFinite(n.x) && Number.isFinite(n.y));
    if (valid && (v.pose as PoseNode[]).length === DHIKR_NODES) {
      // A saved pose reloads exactly as left: no tightening or tail
      // lengthening may move a ball/extra the user placed by hand.
      // (Old-canvas poses are only re-centred in the wider box.)
      return dhikrShiftOldPose(v.pose as PoseNode[], v.poseCanvas).map(n => clampNode({ ...n }));
    }
    if (valid && (v.pose as PoseNode[]).length === 39) {
      // Migrate a saved 33-ball pose: re-space the remaining balls
      // evenly along the same string (not just drop six, which left
      // empty string where they were), keep the tail, and tighten.
      const old = dhikrShiftOldPose(v.pose as PoseNode[], v.poseCanvas);
      const beads = dhikrResample(old.slice(0, 33), DHIKR_BEADS, v.poseLoop !== false);
      return dhikrLengthenTail(dhikrTighten([...beads, ...old.slice(33)], v.poseLoop !== false), 'feather');
    }
    return dhikrDefaultPose('draped').nodes;
  });
  const [poseLoop, setPoseLoop] = useState<boolean>(() => load().poseLoop !== false);
  const [count, setCount] = useState<number>(() => num(loadCount().count));
  const [record, setRecord] = useState<number>(() => Math.max(num(loadCount().record), num(loadCount().count)));
  const [showSettings, setShowSettings] = useState(false);
  const shop = useGameShop();
  const dhikrStylesFree = stylesUnlocked(shop, 'dhikr');
  const dhikrPatternsFree = patternsUnlocked(shop, 'dhikr');
  // Shop defaults: digital counter (plain pattern, all blue colours)
  // and beads (plain, silver holder, no tail extras, all green).
  useEffect(() => {
    if (!dhikrStylesFree) {
      if (digitalStyle !== 'colour-buttons') setDigitalStyle('colour-buttons');
      if (extras !== 'none') setExtras('none');
      if (holder !== 'silver') setHolder('silver');
      if (material !== 'shiny') setMaterial('shiny');
    }
    if (!dhikrPatternsFree) {
      if (pattern !== 'plain') setPattern('plain');
      if (!isGreen(beadsColour)) setBeadsColour('#15803d');
      if (!isGreen(beadsExtra)) setBeadsExtra('#15803d');
      if (!isGreen(featherColour)) setFeatherColour('#15803d');
      if (!isBlue(digitalColour)) setDigitalColour('#1d4ed8');
      if (!isBlue(digitalExtra)) setDigitalExtra('#06b6d4');
      if (!isBlue(interfaceColour)) setInterfaceColour('#22d3ee');
      if (!isBlue(tasselColour)) setTasselColour('#1d4ed8');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dhikrStylesFree, dhikrPatternsFree, digitalStyle, extras, holder, material, pattern, beadsColour, beadsExtra, featherColour, digitalColour, digitalExtra, interfaceColour, tasselColour]);
  const [showExamples, setShowExamples] = useState(false);
  const [showRecord, setShowRecord] = useState(false);
  const persp = useWidgetPerspective('dhikr', roomId);
  const colour = design === 'beads' ? beadsColour : digitalColour;
  const extraColour = design === 'beads' ? beadsExtra : digitalExtra;
  const saveAll = (patch: Record<string, unknown>) => {
    try {
      localStorage.setItem(key, JSON.stringify({
        design, beadsColour, digitalColour, custom, pattern, patternColour, material, extras,
        beadsExtra, digitalExtra, featherColour, holder, digitalStyle, interfaceColour,
        tasselColour, pose, poseLoop, poseCanvas: DHIKR_CANVAS_W, __persp: persp.saved, ...patch,
      }));
    } catch { /* ignore */ }
  };
  // Switching beads <-> digital only changes which one is shown in
  // this room; both keep their own colours/pose/style untouched.
  const pickDesign = (next: DhikrDesign) => { setDesign(next); saveAll({ design: next }); };
  const cycleDesign = () => pickDesign(DHIKR_CYCLE[(DHIKR_CYCLE.indexOf(design) + 1) % DHIKR_CYCLE.length]);
  const pickColour = (c: string) => {
    if (!dhikrPatternsFree && !(design === 'beads' ? isGreen(c) : isBlue(c))) return;
    if (design === 'beads') { setBeadsColour(c); setCustom(true); saveAll({ beadsColour: c, custom: true }); }
    else { setDigitalColour(c); saveAll({ digitalColour: c }); }
  };
  const pickPattern = (pat: DhikrPattern) => { if (!dhikrPatternsFree && pat !== 'plain') return; setPattern(pat); saveAll({ pattern: pat }); };
  const pickPatternColour = (c: string) => { if (!dhikrPatternsFree) return; setPatternColour(c); saveAll({ patternColour: c }); };
  const pickMaterial = (m: DhikrMaterial) => {
    if (!dhikrStylesFree && m !== 'shiny') return;
    const c = custom ? beadsColour : DHIKR_MATERIAL_DEFAULTS[m];
    const pat = DHIKR_MATERIAL_PATTERNS[m];
    setMaterial(m); setBeadsColour(c); setPattern(pat);
    saveAll({ material: m, beadsColour: c, pattern: pat });
  };
  const pickExtras = (ex: DhikrExtras) => {
    if (!dhikrStylesFree && ex !== 'none') return;
    const nextPose = dhikrLengthenTail(pose, ex);
    // The tassel in Iman's photo is royal blue: if the feathers /
    // strings / tassel colour is still the untouched default green,
    // start the tassel blue. The colour stays changeable in B.
    const fc = ex === 'tassel' && featherColour === '#15803d' ? '#1d4ed8' : featherColour;
    if (fc !== featherColour) setFeatherColour(fc);
    setExtras(ex); setPose(nextPose); saveAll({ extras: ex, pose: nextPose, featherColour: fc });
  };
  const pickExtraColour = (c: string) => {
    if (!dhikrPatternsFree && !(design === 'beads' ? isGreen(c) : isBlue(c))) return;
    if (design === 'beads') { setBeadsExtra(c); saveAll({ beadsExtra: c }); }
    else { setDigitalExtra(c); saveAll({ digitalExtra: c }); }
  };
  const pickFeatherColour = (c: string) => { if (!dhikrPatternsFree && !isGreen(c)) return; setFeatherColour(c); saveAll({ featherColour: c }); };
  const pickHolder = (h: DhikrHolder) => { if (!dhikrStylesFree && h !== 'silver') return; setHolder(h); saveAll({ holder: h }); };
  const pickDigitalStyle = (st: DhikrDigitalStyle) => {
    if (!dhikrStylesFree && st !== 'colour-buttons') return;
    const d = DHIKR_DIGITAL_DEFAULTS[st];
    // Switching style shows that style's photo colours; colours can
    // then be changed separately in B (body/buttons/interface/tassel).
    setDigitalStyle(st); setDigitalColour(d.colour); setDigitalExtra(d.extra);
    setInterfaceColour(d.iface); setTasselColour(d.tassel);
    saveAll({ digitalStyle: st, digitalColour: d.colour, digitalExtra: d.extra, interfaceColour: d.iface, tasselColour: d.tassel });
  };
  const pickInterfaceColour = (c: string) => { if (!dhikrPatternsFree && !isBlue(c)) return; setInterfaceColour(c); saveAll({ interfaceColour: c }); };
  const pickTasselColour = (c: string) => { if (!dhikrPatternsFree && !isBlue(c)) return; setTasselColour(c); saveAll({ tasselColour: c }); };
  const pickPosePreset = (kind: DhikrPoseKind) => {
    const next = dhikrDefaultPose(kind);
    const nodes = dhikrLengthenTail(next.nodes, extras);
    setPose(nodes); setPoseLoop(next.loop);
    saveAll({ pose: nodes, poseLoop: next.loop });
  };
  const saveCount = (n: number, r: number) => {
    try { localStorage.setItem('dhikr-count-v1', JSON.stringify({ count: n, record: r })); } catch { /* ignore */ }
  };
  const increment = () => {
    const n = count + 1, r = Math.max(record, n);
    setCount(n); setRecord(r); saveCount(n, r);
    // Every dhikr counted also earns 1 point in the total dhikr
    // bank (spent on game checkpoints, e.g. Sirat).
    addDhikrPoints(1);
  };
  const reset = () => { setCount(0); saveCount(0, record); };
  const getStyle = (): WidgetStyle => ({
    design, beadsColour, digitalColour, custom, pattern, patternColour, material, extras,
    beadsExtra, digitalExtra, featherColour, holder, digitalStyle, interfaceColour,
    tasselColour, pose, poseLoop, poseCanvas: DHIKR_CANVAS_W, __persp: persp.saved,
  });
  const applyStyle = (v: WidgetStyle) => {
    const d = DHIKR_CYCLE.includes(v.design as DhikrDesign) ? v.design as DhikrDesign : 'beads';
    const ex = DHIKR_EXTRAS.includes(v.extras as DhikrExtras) ? v.extras as DhikrExtras : 'feather';
    const validPose = Array.isArray(v.pose) && (v.pose as PoseNode[]).length === DHIKR_NODES
      && (v.pose as PoseNode[]).every(n => n && Number.isFinite(n.x) && Number.isFinite(n.y));
    const nextPose = validPose
      ? dhikrShiftOldPose(v.pose as PoseNode[], v.poseCanvas).map(n => clampNode({ ...n }))
      : dhikrDefaultPose('draped').nodes;
    setDesign(d);
    setBeadsColour(hexOk(v.beadsColour) ?? DHIKR_DEFAULTS.beads);
    setDigitalColour(hexOk(v.digitalColour) ?? DHIKR_DEFAULTS.digital);
    setCustom(v.custom === true);
    setPattern(DHIKR_PATTERNS.includes(v.pattern as DhikrPattern) ? v.pattern as DhikrPattern : 'plain');
    setPatternColour(hexOk(v.patternColour) ?? '#f5e6c8');
    setMaterial(DHIKR_MATERIALS.includes(v.material as DhikrMaterial) ? v.material as DhikrMaterial : 'shiny');
    setExtras(ex);
    setBeadsExtra(hexOk(v.beadsExtra) ?? '#15803d');
    setDigitalExtra(hexOk(v.digitalExtra) ?? '#06b6d4');
    setFeatherColour(hexOk(v.featherColour) ?? hexOk(v.beadsExtra) ?? '#15803d');
    setHolder(v.holder === 'gold' ? 'gold' : 'silver');
    setDigitalStyle(DHIKR_DIGITAL_STYLES.includes(v.digitalStyle as DhikrDigitalStyle) ? v.digitalStyle as DhikrDigitalStyle : 'colour-buttons');
    setInterfaceColour(hexOk(v.interfaceColour) ?? '#22d3ee');
    setTasselColour(hexOk(v.tasselColour) ?? '#dc2626');
    setPose(nextPose); setPoseLoop(v.poseLoop !== false);
    const pp = v.__persp as { pov?: WidgetPov; depth?: number; rotX?: number; rotY?: number } | undefined;
    if (pp && WIDGET_POVS.includes(pp.pov as WidgetPov)) persp.apply(pp.pov as WidgetPov, typeof pp.depth === 'number' ? pp.depth : 55, pp.rotX, pp.rotY);
    try {
      localStorage.setItem(key, JSON.stringify({
        design: d, beadsColour: hexOk(v.beadsColour) ?? DHIKR_DEFAULTS.beads,
        digitalColour: hexOk(v.digitalColour) ?? DHIKR_DEFAULTS.digital, custom: v.custom === true,
        pattern: v.pattern, patternColour: hexOk(v.patternColour) ?? '#f5e6c8', material: v.material,
        extras: ex, beadsExtra: hexOk(v.beadsExtra) ?? '#15803d', digitalExtra: hexOk(v.digitalExtra) ?? '#06b6d4',
        featherColour: hexOk(v.featherColour) ?? hexOk(v.beadsExtra) ?? '#15803d',
        holder: v.holder === 'gold' ? 'gold' : 'silver', digitalStyle: v.digitalStyle,
        interfaceColour: hexOk(v.interfaceColour) ?? '#22d3ee', tasselColour: hexOk(v.tasselColour) ?? '#dc2626',
        pose: nextPose, poseLoop: v.poseLoop !== false, poseCanvas: DHIKR_CANVAS_W, __persp: pp,
      }));
    } catch { /* ignore */ }
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  const deep = mix(colour, 0, 0.4), light = mix(colour, 255, 0.35);
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const nextDesign = DHIKR_CYCLE[(DHIKR_CYCLE.indexOf(design) + 1) % DHIKR_CYCLE.length];

  // --- Pose dragging: each ball / tail part is its own body part ---
  const poseDragRef = useRef<{ index: number; start: PoseNode[] } | null>(null);
  const moveNode = (index: number, target: PoseNode, start: PoseNode[]) => {
    const edges = dhikrEdges(poseLoop);
    // Graph distance from the dragged part, along the string / tail
    const dist = new Array(DHIKR_NODES).fill(Infinity);
    dist[index] = 0;
    for (let pass = 0; pass < DHIKR_NODES; pass++) {
      for (const [a, b] of edges) {
        if (dist[a] + 1 < dist[b]) dist[b] = dist[a] + 1;
        if (dist[b] + 1 < dist[a]) dist[a] = dist[b] + 1;
      }
    }
    const origin = start[index];
    const dx = target.x - origin.x, dy = target.y - origin.y;
    // Fluid follow (restored at Iman's request — parts staying put
    // made posing harder): near parts move almost with the dragged
    // part, far parts lag behind; the in-between parts sag with
    // gravity while dragging. Computed from the press-start pose,
    // so nothing accumulates or collapses — on release the pose
    // stays as left.
    const nodes = start.map((pt, j) => {
      if (j === index) return clampNode(target);
      // The extras (tail) follow as strongly as the balls, so
      // adjusting a bead always moves the extras with it instead of
      // leaving them behind at the bottom.
      const falloff = 6;
      const inf = Math.exp(-dist[j] / falloff);
      return clampNode({
        x: pt.x + dx * inf,
        y: pt.y + dy * inf + inf * (1 - inf) * 16,
      });
    });
    // String constraints: ball-to-ball segments always return to
    // DHIKR_SPACING (a real string doesn't stretch, so no empty
    // string can open up between balls while posing); tail segments
    // keep their starting length but are free to bend at any angle.
    const rest = edges.map(([a, b]) => a < DHIKR_BEADS && b < DHIKR_BEADS
      ? DHIKR_SPACING
      : Math.hypot(start[a].x - start[b].x, start[a].y - start[b].y));
    for (let iter = 0; iter < 48; iter++) {
      edges.forEach(([a, b], ei) => {
        const pa = nodes[a], pb = nodes[b];
        let vx = pb.x - pa.x, vy = pb.y - pa.y;
        const len = Math.hypot(vx, vy) || 0.001;
        const diff = (len - rest[ei]) / len;
        vx *= diff; vy *= diff;
        const wa = a === index ? 0 : b === index ? 1 : 0.5;
        const wb = b === index ? 0 : a === index ? 1 : 0.5;
        nodes[a] = clampNode({ x: pa.x + vx * wa * 0.7, y: pa.y + vy * wa * 0.7 });
        nodes[b] = clampNode({ x: pb.x - vx * wb * 0.7, y: pb.y - vy * wb * 0.7 });
      });
      nodes[index] = clampNode(target);
    }
    setPose(nodes);
    saveAll({ pose: nodes });
  };
  // --- True camera perspective for the beads ---
  // The pose is a string of beads lying on a flat surface, drawn
  // top-down in pose coordinates (x right, y towards the south /
  // viewer edge). The viewpoint + depth move a real pinhole camera
  // around that surface — above = top-down photo; behind / left /
  // right = standing on that side looking across it; depth lowers
  // the camera from a steep 68° down to a grazing 26°. Every ball,
  // string and extra is projected through the camera, so the far
  // side of the string genuinely foreshortens, converges and
  // shrinks while the near side grows — depth is the viewing
  // angle, never a shadow trick. (Studied from photos of tasbih
  // beads lying on a table taken from above / behind / the side:
  // near beads overlap and hide far ones, the loop flattens into
  // an ellipse as the camera drops, the tassel hangs towards the
  // near edge.)
  const beadCam = () => {
    const D = 520, F = 455;
    const elev = (68 - 42 * persp.depth / 100) * Math.PI / 180;
    const sinE = Math.sin(elev), cosE = Math.cos(elev);
    // Pose point -> ground coordinates: u across the view,
    // v towards the camera.
    const ground = (pt: PoseNode) => persp.pov === 'left'
      ? { u: pt.y - DHIKR_CY, v: -(pt.x - DHIKR_CX) }
      : persp.pov === 'right'
        ? { u: -(pt.y - DHIKR_CY), v: pt.x - DHIKR_CX }
        : { u: pt.x - DHIKR_CX, v: pt.y - DHIKR_CY };
    const project = (pt: PoseNode): PoseNode & { s: number } => {
      if (persp.pov === 'above') return { x: pt.x, y: pt.y, s: 1 };
      const { u, v } = ground(pt);
      // Camera at (0, D sinE, D cosE) looking at the centre; bead
      // centres sit one radius above the surface.
      const relY = 4.9 - D * sinE, relZ = v - D * cosE;
      const dep = -relY * sinE - relZ * cosE;
      const yc = relY * cosE - relZ * sinE;
      return { x: DHIKR_CX + F * u / dep, y: DHIKR_CY - F * yc / dep, s: F / dep };
    };
    // Screen point -> pose point (ray through the camera meeting
    // the bead-centre plane), so dragging in the example / room
    // still grabs the ball under the finger at any angle.
    const unproject = (sx: number, sy: number): PoseNode => {
      if (persp.pov === 'above') return { x: sx, y: sy };
      const a = (sx - DHIKR_CX) / F, b = -(sy - DHIKR_CY) / F;
      // rel = dep * (a, b cosE - sinE, -b sinE - cosE); solve dep
      // from relY = 4.9 - D sinE.
      const dep = (4.9 - D * sinE) / (b * cosE - sinE);
      const u = a * dep;
      const v = D * cosE + dep * (-b * sinE - cosE);
      return persp.pov === 'left'
        ? { x: DHIKR_CX - v, y: DHIKR_CY + u }
        : persp.pov === 'right'
          ? { x: DHIKR_CX + v, y: DHIKR_CY - u }
          : { x: DHIKR_CX + u, y: DHIKR_CY + v };
    };
    return { project, unproject };
  };
  const posePoint = (e: React.PointerEvent): PoseNode => {
    const svg = (e.currentTarget as Element).closest('svg');
    const rect = svg?.getBoundingClientRect();
    if (!rect || rect.width === 0) return pose[0];
    const vb = (svg?.getAttribute('data-vb') || `0 0 ${DHIKR_CANVAS_W} ${DHIKR_CANVAS_H}`).split(' ').map(Number);
    const sx = vb[0] + (e.clientX - rect.left) / rect.width * vb[2];
    const sy = vb[1] + (e.clientY - rect.top) / rect.height * vb[3];
    return clampNode(beadCam().unproject(sx, sy));
  };
  const nodeDragStart = (index: number) => (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    poseDragRef.current = { index, start: pose.map(n => ({ ...n })) };
  };
  const nodeDragMove = (e: React.PointerEvent) => {
    const drag = poseDragRef.current;
    if (!drag) return;
    e.stopPropagation(); e.preventDefault();
    moveNode(drag.index, posePoint(e), drag.start);
  };
  const nodeDragEnd = (e: React.PointerEvent) => { e.stopPropagation(); poseDragRef.current = null; };
  // --- Extras are movable too: grab the tassel bundle / strings /
  // feather / end balls themselves and pull. Held particles follow
  // the finger, the rest hangs and bends under gravity; on release
  // they swing and settle. (Before, only balls + gold piece could
  // be touched and every extra was stuck in one place.)
  const extraDragRef = useRef<{ sim: RopeStrands } | null>(null);
  const extraDragStart = (sim: RopeStrands | null, radius: number, onlyStrand?: number) => (e: React.PointerEvent) => {
    if (!sim) return;
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (sim.grabAt(poseToSim(posePoint(e)), radius, onlyStrand)) {
      extraDragRef.current = { sim };
      setSimTick(t => t + 1);
    }
  };
  const extraDragMove = (e: React.PointerEvent) => {
    const drag = extraDragRef.current;
    if (!drag) return;
    e.stopPropagation(); e.preventDefault();
    drag.sim.moveGrab(poseToSim(posePoint(e)));
    setSimTick(t => t + 1);
  };
  const extraDragEnd = (e: React.PointerEvent) => {
    if (!extraDragRef.current) return;
    e.stopPropagation();
    extraDragRef.current.sim.releaseGrab();
    extraDragRef.current = null;
    setSimTick(t => t + 1);
  };
  // Leaving the editor ends any pose/extra drag outright, so a
  // half-finished grab can never carry over into the room.
  useEffect(() => {
    if (showSettings) return;
    poseDragRef.current = null;
    if (extraDragRef.current) {
      extraDragRef.current.sim.releaseGrab();
      extraDragRef.current = null;
    }
  }, [showSettings]);
  const nodeKeyDown = (index: number) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 8 : 3;
    const cur = pose[index];
    const target = e.key === 'ArrowLeft' ? { x: cur.x - step, y: cur.y }
      : e.key === 'ArrowRight' ? { x: cur.x + step, y: cur.y }
      : e.key === 'ArrowUp' ? { x: cur.x, y: cur.y - step }
      : e.key === 'ArrowDown' ? { x: cur.x, y: cur.y + step } : null;
    if (!target) return;
    e.preventDefault(); e.stopPropagation();
    moveNode(index, target, pose.map(n => ({ ...n })));
  };


  // --- Verlet hair physics for the tail extras + handheld tassel ---
  // The tassel is 40 separate strands (makeTassel), the plain
  // strings 24, the feather/ball endings 2 chain strands — same
  // makeRopeStrands system, only parameters change. Each surface
  // (room icon, settings example) owns its sim so they never
  // double-step each other. The sim runs in y-up world units mapped
  // from the pose canvas; gravity is always screen-down, the root
  // is pinned under the cap / gold pendant, and every particle
  // collides with the canvas floor/walls/ceiling and with the beads
  // and gold piece themselves. Animation runs only while a sim is
  // awake (swinging / root moving); settled strands cost nothing.
  const extrasSimsRef = useRef(new Map<string, RopeStrands>());
  const [, setSimTick] = useState(0);
  const simPoseRef = useRef({ pose, extras, design, digitalStyle, pov: persp.pov, depth: persp.depth });
  simPoseRef.current = { pose, extras, design, digitalStyle, pov: persp.pov, depth: persp.depth };
  const makeExtrasSim = (ex: DhikrExtras): RopeStrands | null => ex === 'tassel'
    ? makeTassel({ strandLength: 44, thickness: 0.85, rootSpread: 4, particleRadius: 0.85, seed: 11 })
    : ex === 'strings' ? makeRopeStrands({ strandCount: 24, strandLength: 48, segmentsPerStrand: 12, thickness: 0.8, rootSpread: 7, particleRadius: 0.8, spreadAmount: 0.8, seed: 23 })
    : ex === 'feather' ? makeRopeStrands({ strandCount: 2, strandLength: 19, segmentsPerStrand: 8, thickness: 0.9, particleRadius: 0.9, damping: 0.95, spreadAmount: 0.4, seed: 37 })
    : ex === 'feather-no-balls' ? makeRopeStrands({ strandCount: 2, strandLength: 23, segmentsPerStrand: 9, thickness: 0.9, particleRadius: 0.9, damping: 0.95, spreadAmount: 0.4, seed: 41 })
    : ex === 'balls' ? makeRopeStrands({ strandCount: 2, strandLength: 24, segmentsPerStrand: 8, thickness: 0.9, particleRadius: 0.9, damping: 0.95, spreadAmount: 0.4, seed: 43 })
    : null;
  const getExtrasSim = (surface: string, ex: DhikrExtras): RopeStrands | null => {
    const key = `${surface}-${ex}`;
    let sim = extrasSimsRef.current.get(key);
    if (!sim) {
      const made = makeExtrasSim(ex);
      if (!made) return null;
      sim = made;
      extrasSimsRef.current.set(key, sim);
    }
    return sim;
  };
  const getDigitalSim = (surface: string): RopeStrands => {
    const key = `${surface}-handheld`;
    let sim = extrasSimsRef.current.get(key);
    if (!sim) {
      sim = makeTassel({ strandLength: 34, thickness: 1.1, rootSpread: 5, particleRadius: 0.9, seed: 31 });
      extrasSimsRef.current.set(key, sim);
    }
    return sim;
  };
  const poseToSim = (pt: PoseNode): Vec3 => [pt.x - DHIKR_CX, -(pt.y - DHIKR_CY), 0];
  const simToPose = (pt: Vec3): PoseNode => ({ x: pt[0] + DHIKR_CX, y: DHIKR_CY - pt[1] });
  // Root + colliders for the bead extras, from the current pose.
  // The gold piece direction is imam -> cap; the tassel root is the
  // bottom of the pendant/knot along that direction, so flipping
  // the gold piece moves the root and the strands fold over the
  // pendant (a collider) and still fall down.
  const extrasFrame = (poseNow: PoseNode[], ex: DhikrExtras) => {
    const imamPt = poseNow[DHIKR_IMAM], capPt = poseNow[DHIKR_CAP];
    let dx = capPt.x - imamPt.x, dy = capPt.y - imamPt.y;
    const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const at = (along: number, side = 0): PoseNode => ({
      x: capPt.x + dx * along - dy * side, y: capPt.y + dy * along + dx * side,
    });
    const roots: Vec3 | Vec3[] = ex === 'tassel' ? poseToSim(at(16))
      : ex === 'strings' ? poseToSim(at(7))
      : [poseToSim(at(6, 3.5)), poseToSim(at(6, -3.5))];
    const colliders: SphereCollider[] = [
      ...poseNow.slice(0, DHIKR_BEADS).map(pt => ({ center: poseToSim(pt), radius: 5 })),
      { center: poseToSim(imamPt), radius: 7.5 },
      { center: poseToSim(at(5)), radius: ex === 'tassel' ? 9 : 7 },
    ];
    const bounds: RopeBounds = { min: [-(DHIKR_CX - 4), -76, -45], max: [DHIKR_CX - 4, 76, 45] };
    return { roots, colliders, bounds, dir: { x: dx, y: dy }, knot: at(16), pendant: at(5) };
  };
  const digitalFrame = (pov: WidgetPov, depth: number) => {
    const frontSy = pov === 'behind' ? 1 - 0.3 * depth / 100 : 1;
    return {
      // Knot under the handheld body, svg (32, 113) in a 64x150 box
      root: [0, -38 * frontSy, 0] as Vec3,
      bounds: { min: [-30, -73, -30], max: [30, 73, 30] } as RopeBounds,
      colliders: [{ center: [0, 25, 0] as Vec3, radius: 28 }],
    };
  };
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const cur = simPoseRef.current;
      let awake = false;
      const stepSim = (sim: RopeStrands | null, roots: Vec3 | Vec3[], bounds: RopeBounds, colliders: SphereCollider[]) => {
        if (!sim) return;
        sim.step(0, roots, bounds, colliders); // re-pin + detect root movement
        if (sim.awake()) { sim.step(dt, roots, bounds, colliders); awake = true; }
      };
      if (cur.design === 'beads' && cur.extras !== 'none') {
        const f = extrasFrame(cur.pose, cur.extras);
        stepSim(getExtrasSim('room', cur.extras), f.roots, f.bounds, f.colliders);
        stepSim(getExtrasSim('editor', cur.extras), f.roots, f.bounds, f.colliders);
      } else if (cur.design === 'digital' && cur.digitalStyle === 'handheld') {
        const f = digitalFrame(cur.pov, cur.depth);
        stepSim(getDigitalSim('room'), f.root, f.bounds, f.colliders);
        stepSim(getDigitalSim('example'), f.root, f.bounds, f.colliders);
      }
      if (awake) setSimTick(t => t + 1);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const beadDefs = (variant: string) => {
    // Shiny/combo are glossy, woody/stone matte, marble in between.
    const gloss = material === 'shiny' || material === 'combo' ? 0.85
      : material === 'marble' ? 0.6 : 0.38;
    return (
    <defs>
      <radialGradient id={`dh-${variant}-bead`} cx="0.32" cy="0.26" r="0.95">
        <stop offset="0%" stopColor={mix(colour, 255, gloss)} />
        <stop offset="22%" stopColor={mix(colour, 255, gloss * 0.5)} />
        <stop offset="52%" stopColor={colour} />
        <stop offset="82%" stopColor={mix(colour, 0, 0.32)} />
        <stop offset="100%" stopColor={mix(colour, 0, 0.58)} />
      </radialGradient>
      <radialGradient id={`dh-${variant}-extra`} cx="0.32" cy="0.26" r="0.95">
        <stop offset="0%" stopColor={mix(extraColour, 255, 0.8)} />
        <stop offset="30%" stopColor={mix(extraColour, 255, 0.35)} />
        <stop offset="60%" stopColor={extraColour} />
        <stop offset="100%" stopColor={mix(extraColour, 0, 0.5)} />
      </radialGradient>
      <radialGradient id={`dh-${variant}-feather`} cx="0.32" cy="0.26" r="0.95">
        <stop offset="0%" stopColor={mix(featherColour, 255, 0.8)} />
        <stop offset="30%" stopColor={mix(featherColour, 255, 0.35)} />
        <stop offset="60%" stopColor={featherColour} />
        <stop offset="100%" stopColor={mix(featherColour, 0, 0.5)} />
      </radialGradient>
      <linearGradient id={`dh-${variant}-metal`} x1="0" y1="0" x2="1" y2="0">
        {holder === 'gold'
          ? <><stop offset="0%" stopColor="#92600a" /><stop offset="40%" stopColor="#fde68a" />
            <stop offset="65%" stopColor="#d4af37" /><stop offset="100%" stopColor="#7c4a03" /></>
          : <><stop offset="0%" stopColor="#6b7280" /><stop offset="40%" stopColor="#f3f4f6" />
            <stop offset="65%" stopColor="#c7ccd4" /><stop offset="100%" stopColor="#565d68" /></>}
      </linearGradient>
    </defs>
    );
  };
  // Pattern drawn on each ball, clipped to the ball
  const beadPattern = (cx: number, cy: number, r: number, i: number, variant: string, pat: DhikrPattern = pattern) => {
    if (pat === 'plain') return null;
    const clipId = `dh-${variant}-clip-${i}`;
    const pc = patternColour;
    const body = pat === 'wood' ? (
      <g fill="none" stroke={pc} strokeWidth={r * 0.16} opacity="0.55" strokeLinecap="round">
        <path d={`M${cx - r} ${cy - r * 0.45} Q${cx} ${cy - r * 0.85} ${cx + r} ${cy - r * 0.4}`} />
        <path d={`M${cx - r} ${cy + r * 0.05} Q${cx} ${cy - r * 0.35} ${cx + r} ${cy + r * 0.1}`} />
        <path d={`M${cx - r} ${cy + r * 0.55} Q${cx} ${cy + r * 0.2} ${cx + r} ${cy + r * 0.6}`} />
      </g>
    ) : pat === 'marble' ? (
      <g fill="none" stroke={pc} strokeLinecap="round">
        <path d={`M${cx - r} ${cy - r * 0.2} Q${cx - r * 0.3} ${cy - r * 0.7} ${cx + r * 0.2} ${cy - r * 0.25} Q${cx + r * 0.6} ${cy + r * 0.1} ${cx + r} ${cy - r * 0.3}`} strokeWidth={r * 0.18} opacity="0.6" />
        <path d={`M${cx - r * 0.7} ${cy + r * 0.6} Q${cx} ${cy + r * 0.15} ${cx + r * 0.7} ${cy + r * 0.55}`} strokeWidth={r * 0.13} opacity="0.45" />
      </g>
    ) : pat === 'dots' ? (
      <g fill={pc} opacity="0.8">
        {[[-0.45, -0.4], [0.1, -0.55], [0.55, -0.15], [-0.15, 0.05], [0.4, 0.4], [-0.5, 0.45], [0.05, 0.65]].map(([ox, oy], k) => (
          <circle key={k} cx={cx + ox * r} cy={cy + oy * r} r={r * 0.16} />
        ))}
      </g>
    ) : pat === 'stripes' ? (
      <g stroke={pc} strokeWidth={r * 0.24} opacity="0.65">
        {[-0.8, -0.35, 0.1, 0.55, 1].map((o, k) => (
          <line key={k} x1={cx + (o - 0.7) * r} y1={cy + r} x2={cx + (o + 0.7) * r} y2={cy - r} />
        ))}
      </g>
    ) : (
      <g fill={pc}>
        <path d={`M${cx + r * 0.35} ${cy - r * 0.75} L${cx + r * 0.47} ${cy - r * 0.42} L${cx + r * 0.8} ${cy - r * 0.3} L${cx + r * 0.47} ${cy - r * 0.18} L${cx + r * 0.35} ${cy + r * 0.15} L${cx + r * 0.23} ${cy - r * 0.18} L${cx - r * 0.1} ${cy - r * 0.3} L${cx + r * 0.23} ${cy - r * 0.42} Z`} opacity="0.9" />
        <circle cx={cx - r * 0.45} cy={cy + r * 0.4} r={r * 0.13} opacity="0.8" />
      </g>
    );
    return (
      <g key={`pat-${i}`}>
        <clipPath id={clipId}><circle cx={cx} cy={cy} r={r} /></clipPath>
        <g clipPath={`url(#${clipId})`}>{body}</g>
      </g>
    );
  };
  const ball = (pt: PoseNode, r: number, i: number, variant: string, extra = false, angle = 0) => {
    const fill = `url(#dh-${variant}-${extra ? 'extra' : 'bead'})`;
    const stroke = extra ? mix(extraColour, 0, 0.4) : deep;
    const matte = material === 'woody' || material === 'stone';
    // Small + big combo: big turquoise barrel beads alternating with
    // small round ones, barrels turned along the string.
    if (!extra && material === 'combo' && i % 2 === 0) {
      const w = r * 2.5, h = r * 1.85;
      return (
        <g key={i} transform={`rotate(${angle} ${pt.x} ${pt.y})`}>
          <rect x={pt.x - w / 2} y={pt.y - h / 2} width={w} height={h} rx={h * 0.42}
            fill={fill} stroke={stroke} strokeWidth="0.7" />
          {beadPattern(pt.x, pt.y, r * 1.05, i, variant)}
          <path d={`M${pt.x - w * 0.32} ${pt.y - h / 2} L${pt.x - w * 0.32} ${pt.y + h / 2} M${pt.x + w * 0.32} ${pt.y - h / 2} L${pt.x + w * 0.32} ${pt.y + h / 2}`}
            stroke={stroke} strokeWidth="1" opacity="0.45" />
          <ellipse cx={pt.x - w * 0.22} cy={pt.y - h * 0.3} rx={w * 0.2} ry={h * 0.16} fill="#fff" opacity="0.9"
            transform={`rotate(-18 ${pt.x - w * 0.22} ${pt.y - h * 0.3})`} />
        </g>
      );
    }
    const rr = !extra && material === 'combo' ? r * 0.72 : r;
    // A bead is a sphere: from any camera angle it stays round.
    // The perspective lives in where the camera projection puts it
    // and how big it is there (near beads bigger, far beads
    // smaller, near ones hiding far ones) — never in squashing
    // the ball or growing its shadow with the depth slider.
    const side = persp.pov === 'left' ? -1 : persp.pov === 'right' ? 1 : 0;
    const hx = pt.x + rr * (-0.36 + side * 0.2);
    const hy = pt.y - rr * 0.44;
    return (
    <g key={i}>
      <circle cx={pt.x} cy={pt.y} r={rr} fill={fill} stroke={stroke} strokeWidth="0.6" />
      {beadPattern(pt.x, pt.y, rr, i, variant)}
      <path d={`M${pt.x - rr * 0.72} ${pt.y + rr * 0.55} A${rr} ${rr} 0 0 0 ${pt.x + rr * 0.72} ${pt.y + rr * 0.55}`} fill="none" stroke="#fff" strokeWidth={rr * 0.14} opacity={matte ? 0.14 : 0.3} strokeLinecap="round" />
      <ellipse cx={hx} cy={hy} rx={rr * 0.34} ry={rr * 0.2} fill="#fff" opacity={matte ? 0.45 : 0.92} transform={`rotate(${-28 + side * 14} ${hx} ${hy})`} />
      {!matte && <circle cx={hx - rr * 0.16} cy={hy - rr * 0.18} r={rr * 0.1} fill="#fff" />}
    </g>
    );
  };
  // Smooth string through points, sagging a little between balls
  const stringPath = (pts: PoseNode[], close: boolean) => {
    if (pts.length < 2) return '';
    const mid = (a: PoseNode, b: PoseNode) => ({
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + Math.min(3.5, Math.hypot(b.x - a.x, b.y - a.y) * 0.1),
    });
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const m = mid(pts[i - 1], pts[i]);
      d += ` Q${m.x} ${m.y} ${pts[i].x} ${pts[i].y}`;
    }
    if (close) {
      const m = mid(pts[pts.length - 1], pts[0]);
      d += ` Q${m.x} ${m.y} ${pts[0].x} ${pts[0].y}`;
    }
    return d;
  };
  // Editor only: every ball + the imam bead + cap + extras are
  // draggable in the settings example. In the room nothing inside
  // the beads moves — no gold piece, no strings — pressing there
  // only moves/opens the whole icon like every other widget.
  const poseSvg = (variant: string, editor: boolean) => {
    const draggable = editor;
    // Everything is drawn where the camera sees it: pose points
    // projected through beadCam (above = identity). pp[i].s is the
    // perspective scale there — near parts bigger, far parts
    // smaller. Drag handles sit on the projected parts and
    // posePoint unprojects the finger back to the surface.
    const cam = beadCam();
    const pp = pose.map(pt => cam.project(pt));
    const beads = pp.slice(0, DHIKR_BEADS);
    const imam = pp[DHIKR_IMAM], cap = pp[DHIKR_CAP];
    const angleTo = (a: PoseNode, b: PoseNode) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    // Simulated strands for this surface, re-pinned to the current
    // root so a drag already shows them attached; the rAF loop
    // steps the physics while they swing / settle / spread.
    const sim = extras !== 'none' ? getExtrasSim(editor ? 'editor' : 'room', extras) : null;
    const frameNow = extrasFrame(pose, extras);
    if (sim) sim.step(0, frameNow.roots, frameNow.bounds, frameNow.colliders);
    const strandPts = sim ? sim.points() : [];
    const projectSim = (p: Vec3) => cam.project(simToPose(p));
    const strandPaths = strandPts
      .map((strand, k) => ({
        k,
        z: strand.reduce((s, p) => s + p[2], 0) / strand.length,
        pts: strand.map(p => projectSim(p)),
      }))
      .sort((a, b) => a.z - b.z)
      .map(({ k, pts }) => {
        const chain = extras === 'feather' || extras === 'feather-no-balls' || extras === 'balls';
        return (
          <path key={`strand-${k}`} d={smoothPath(pts)} fill="none" strokeLinecap="round"
            stroke={chain ? `url(#dh-${variant}-metal)`
              : k % 3 === 0 ? mix(featherColour, 255, 0.3) : k % 3 === 1 ? featherColour : mix(featherColour, 0, 0.3)}
            strokeWidth={(extras === 'tassel' ? 1.65 : extras === 'strings' ? 1.45 : 1.7) * pts[0].s}
            strokeDasharray={chain ? '2.6 1.7' : undefined}
            opacity="0.95" />
        );
      });
    // A point on a chain strand (end ball / feather tip), projected
    const chainPoint = (strand: number, index: number) => {
      if (!sim) return cap;
      return projectSim(sim.pointAt(strand, index));
    };
    const chainAngle = (strand: number) => {
      // Feathers hang VERTICAL (tip down) like real feather charms,
      // never horizontal when the chain tip rests sideways: only a
      // slight tilt towards the chain direction is allowed.
      if (!sim) return 90;
      const tip = sim.tip(strand);
      const prev = sim.pointAt(strand, 99);
      const a = projectSim(prev), b = projectSim(tip);
      let dev = angleTo(a, b) - 90;
      dev = ((dev + 540) % 360) - 180;
      return 90 + Math.max(-22, Math.min(22, dev * 0.4));
    };
    const leaf = (pt: PoseNode & { s: number }, angle: number, i: number) => (
      <g key={i} transform={`translate(${pt.x} ${pt.y}) scale(${pt.s}) translate(${-pt.x} ${-pt.y}) rotate(${angle - 90} ${pt.x} ${pt.y})`}>
        <path d={`M${pt.x} ${pt.y - 13} Q${pt.x + 7} ${pt.y - 1} ${pt.x} ${pt.y + 16} Q${pt.x - 7} ${pt.y - 1} ${pt.x} ${pt.y - 13} Z`}
          fill={`url(#dh-${variant}-feather)`} stroke={holder === 'gold' ? '#92600a' : '#565d68'} strokeWidth="0.9" />
        <path d={`M${pt.x} ${pt.y - 12} L${pt.x} ${pt.y + 15}`} stroke={mix(featherColour, 0, 0.35)} strokeWidth="0.8" />
        <path d={`M${pt.x} ${pt.y - 5} L${pt.x + 4} ${pt.y - 8} M${pt.x} ${pt.y + 1} L${pt.x - 4} ${pt.y - 2} M${pt.x} ${pt.y + 7} L${pt.x + 3.6} ${pt.y + 4}`}
          stroke={mix(featherColour, 0, 0.35)} strokeWidth="0.6" fill="none" />
      </g>
    );
    // Ornate gold/silver pendant + knot (Iman's photo). The 40
    // tassel strands are pinned at the knot (the root) and hang
    // from there under gravity — see strandPaths. The pendant
    // itself tilts with the gold piece direction; the strands do
    // not rotate with it.
    const tasselHead = () => {
      const pendant = cam.project(frameNow.pendant);
      const knot = cam.project(frameNow.knot);
      const dirAngle = Math.atan2(frameNow.dir.y, frameNow.dir.x) * 180 / Math.PI;
      const dark = holder === 'gold' ? '#7c4a03' : '#565d68';
      const cx = pendant.x, cy = pendant.y;
      return (
        <g key="tassel-head">
          <g transform={`translate(${knot.x} ${knot.y}) scale(${knot.s}) translate(${-knot.x} ${-knot.y}) rotate(${dirAngle - 90} ${knot.x} ${knot.y})`}>
            <rect x={knot.x - 4.6} y={knot.y - 3.4} width="9.2" height="7" rx="3"
              fill={mix(featherColour, 0, 0.18)} stroke={mix(featherColour, 0, 0.45)} strokeWidth="0.8" />
            <path d={`M${knot.x - 4.6} ${knot.y - 0.6} L${knot.x + 4.6} ${knot.y - 0.6} M${knot.x - 4.6} ${knot.y + 1.6} L${knot.x + 4.6} ${knot.y + 1.6}`}
              stroke={mix(featherColour, 255, 0.35)} strokeWidth="0.9" opacity="0.8" />
          </g>
          <g transform={`translate(${cx} ${cy}) scale(${pendant.s}) translate(${-cx} ${-cy}) rotate(${dirAngle - 90} ${cx} ${cy})`}>
            <path d={`M${cx} ${cy - 12} C${cx + 8.5} ${cy - 7} ${cx + 9} ${cy + 3} ${cx} ${cy + 12} C${cx - 9} ${cy + 3} ${cx - 8.5} ${cy - 7} ${cx} ${cy - 12} Z`}
              fill={`url(#dh-${variant}-metal)`} stroke={dark} strokeWidth="0.9" />
            <path d={`M${cx} ${cy - 8.5} C${cx + 5} ${cy - 5} ${cx + 5.4} ${cy + 2} ${cx} ${cy + 8} C${cx - 5.4} ${cy + 2} ${cx - 5} ${cy - 5} ${cx} ${cy - 8.5} Z`}
              fill="none" stroke={dark} strokeWidth="0.9" opacity="0.75" />
            <circle cx={cx - 3.4} cy={cy - 2} r="1.7" fill="none" stroke={dark} strokeWidth="0.8" opacity="0.8" />
            <circle cx={cx + 3.4} cy={cy - 2} r="1.7" fill="none" stroke={dark} strokeWidth="0.8" opacity="0.8" />
            <path d={`M${cx} ${cy} L${cx + 2.4} ${cy + 3.4} L${cx} ${cy + 6.8} L${cx - 2.4} ${cy + 3.4} Z`}
              fill="none" stroke={dark} strokeWidth="0.9" opacity="0.85" />
            <circle cx={cx} cy={cy - 12} r="2" fill={`url(#dh-${variant}-metal)`} stroke={dark} strokeWidth="0.7" />
          </g>
        </g>
      );
    };
    // Editor shows the whole wide posing box (walls at its edges).
    // The room icon crops to the pose itself, so a compact loop
    // stays big in the room and only a flat full-length pose shows
    // smaller, whole, instead of being cut off.
    const cropPts = [...pp, ...strandPts.flat().map(p => projectSim(p))];
    let vbX = 0, vbY = 0, vbW = DHIKR_CANVAS_W, vbH = DHIKR_CANVAS_H;
    if (!editor && cropPts.length) {
      const pad = 18;
      let x0 = Math.min(...cropPts.map(p => p.x)) - pad, x1 = Math.max(...cropPts.map(p => p.x)) + pad;
      let y0 = Math.min(...cropPts.map(p => p.y)) - pad, y1 = Math.max(...cropPts.map(p => p.y)) + pad;
      // Keep at least the old room framing so compact poses don't zoom huge
      if (x1 - x0 < 170) { const c = (x0 + x1) / 2; x0 = c - 85; x1 = c + 85; }
      if (y1 - y0 < 130) { const c = (y0 + y1) / 2; y0 = c - 65; y1 = c + 65; }
      vbW = Math.min(DHIKR_CANVAS_W, x1 - x0); vbH = Math.min(DHIKR_CANVAS_H, y1 - y0);
      vbX = Math.min(DHIKR_CANVAS_W - vbW, Math.max(0, x0));
      vbY = Math.min(DHIKR_CANVAS_H - vbH, Math.max(0, y0));
    }
    return (
      <svg viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`} data-vb={`${vbX} ${vbY} ${vbW} ${vbH}`}
        role="img" aria-label={t('dhikr.tooltip')}
        className={editor ? 'block h-auto w-full' : 'h-[94px] w-auto max-w-[212px] sm:h-[121px] sm:max-w-[272px]'}
        style={draggable ? { touchAction: 'none' } : undefined}
        onPointerMove={draggable ? (e) => { if (extraDragRef.current) extraDragMove(e); else nodeDragMove(e); } : undefined}
        onPointerUp={draggable ? (e) => { extraDragEnd(e); nodeDragEnd(e); } : undefined}
        onPointerCancel={draggable ? (e) => { extraDragEnd(e); nodeDragEnd(e); } : undefined}>
        {beadDefs(variant)}
        {/* Editor only: the surface the beads lie on, seen from the
            camera — its far edge recedes and narrows as depth
            lowers the viewpoint. Never in the room: there it read
            as a faint square outline around the beads even with no
            hover (Iman, 2026-12-31). */}
        {editor && persp.pov !== 'above' && (
          <polygon points={[[6, 6], [DHIKR_CANVAS_W - 6, 6], [DHIKR_CANVAS_W - 6, 154], [6, 154]]
            .map(([x, y]) => { const q = cam.project({ x, y }); return `${q.x},${q.y}`; }).join(' ')}
            fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
        )}
        {/* string + simulated strands under the balls */}
        <path d={stringPath(beads, poseLoop)} fill="none" stroke={deep} strokeWidth="1.6" opacity="0.85" />
        <path d={stringPath([beads[0], imam, ...(extras === 'none' ? [] : [cap])], false)} fill="none" stroke={`url(#dh-${variant}-metal)`} strokeWidth="2" />
        <path d={stringPath([beads[DHIKR_BEADS - 1], imam], false)} fill="none" stroke={deep} strokeWidth="1.6" opacity="0.85" />
        {strandPaths}
        {/* the balls, each its own body part */}
        {beads.map((pt, i) => i)
          .sort((a, b) => {
            const v = (j: number) => persp.pov === 'left' ? -pose[j].x
              : persp.pov === 'right' ? pose[j].x : pose[j].y;
            return v(a) - v(b);
          })
          .map(i => ball(beads[i], 4.9 * beads[i].s, i, variant, false,
            angleTo(beads[Math.max(0, i - 1)], beads[Math.min(DHIKR_BEADS - 1, i + 1)])))}
        {/* tail: imam bead, ornate cap / pendant, chain end beads,
            feathers riding on the simulated chain tips */}
        <g transform={`translate(${imam.x} ${imam.y}) scale(${imam.s}) translate(${-imam.x} ${-imam.y}) rotate(${angleTo(imam, cap) - 90} ${imam.x} ${imam.y})`}>
          <ellipse cx={imam.x} cy={imam.y} rx="5.6" ry="9.5" fill={`url(#dh-${variant}-extra)`} stroke={mix(extraColour, 0, 0.4)} strokeWidth="0.7" />
          <path d={`M${imam.x - 5} ${imam.y - 3} Q${imam.x} ${imam.y - 6} ${imam.x + 5} ${imam.y - 3} M${imam.x - 5.4} ${imam.y + 2.5} Q${imam.x} ${imam.y} ${imam.x + 5.4} ${imam.y + 2.5}`}
            fill="none" stroke={patternColour} strokeWidth="1.1" opacity="0.75" />
          <ellipse cx={imam.x - 2} cy={imam.y - 4.5} rx="1.8" ry="3" fill="#fff" opacity="0.85" transform={`rotate(-18 ${imam.x - 2} ${imam.y - 4.5})`} />
        </g>
        {extras === 'tassel' && tasselHead()}
        {extras !== 'none' && extras !== 'tassel' && (
        <g transform={`translate(${cap.x} ${cap.y}) scale(${cap.s}) translate(${-cap.x} ${-cap.y}) rotate(${angleTo(imam, cap) - 90} ${cap.x} ${cap.y})`}>
          <path d={`M${cap.x - 7} ${cap.y - 6} L${cap.x + 7} ${cap.y - 6} L${cap.x + 4.6} ${cap.y + 6} L${cap.x - 4.6} ${cap.y + 6} Z`}
            fill={`url(#dh-${variant}-metal)`} stroke="#565d68" strokeWidth="0.8" />
          <path d={`M${cap.x} ${cap.y - 4.4} L${cap.x + 3} ${cap.y} L${cap.x} ${cap.y + 4.4} L${cap.x - 3} ${cap.y} Z`}
            fill="none" stroke="#565d68" strokeWidth="0.9" />
          <circle cx={cap.x} cy={cap.y} r="1.3" fill={holder === 'gold' ? '#7c4a03' : '#565d68'} />
        </g>
        )}
        {extras === 'feather' && ball(chainPoint(0, 4), 4.6 * chainPoint(0, 4).s, DHIKR_END1, variant, true)}
        {extras === 'feather' && ball(chainPoint(1, 4), 4.6 * chainPoint(1, 4).s, DHIKR_END2, variant, true)}
        {extras === 'balls' && ball(chainPoint(0, 99), 4.6 * chainPoint(0, 99).s, DHIKR_END1, variant, true)}
        {extras === 'balls' && ball(chainPoint(1, 99), 4.6 * chainPoint(1, 99).s, DHIKR_END2, variant, true)}
        {(extras === 'feather' || extras === 'feather-no-balls') && leaf(chainPoint(0, 99), chainAngle(0), DHIKR_LEAF1)}
        {(extras === 'feather' || extras === 'feather-no-balls') && leaf(chainPoint(1, 99), chainAngle(1), DHIKR_LEAF2)}
        {/* Grab handles on the extras themselves: every strand tip,
            the bundle centre, feather leaves and end balls. Pulling
            one moves that extra (physics + gravity do the rest). */}
        {draggable && sim && extras !== 'none' && (() => {
          const chain = extras === 'feather' || extras === 'feather-no-balls' || extras === 'balls';
          const tips = strandPts.map((strand, k) => ({ k, pt: projectSim(strand[strand.length - 1]) }));
          const mid = strandPts.length
            ? projectSim(strandPts[Math.floor(strandPts.length / 2)][Math.floor(strandPts[0].length / 2)])
            : cap;
          const grabProps = (radius: number, onlyStrand?: number) => ({
            fill: 'transparent', role: 'button' as const,
            'aria-label': t('dhikr.pose.tail'),
            style: { cursor: 'grab', touchAction: 'none' as const },
            onPointerDown: extraDragStart(sim, radius, onlyStrand),
            onMouseDown: stop, onTouchStart: stop, onClick: stop,
          });
          return (<>
            {!chain && <circle key="extra-bundle" cx={mid.x} cy={mid.y} r={20 * mid.s} {...grabProps(24)} />}
            {tips.map(({ k, pt }) => (
              <circle key={`extra-tip-${k}`} cx={pt.x} cy={pt.y}
                r={(chain ? 13 : 8) * pt.s} {...grabProps(chain ? 13 : 17, chain ? k : undefined)} />
            ))}
          </>);
        })()}
        {/* Draggable handles: balls + imam + cap. The extras hang
            from the cap/pendant by physics, so dragging the gold
            piece is how they are moved — there is no tip to pose. */}
        {draggable && pp.map((pt, i) => {
          if (i > DHIKR_CAP) return null;
          if (extras === 'none' && i >= DHIKR_CAP) return null;
          return (
          <circle key={`hit-${i}`} cx={pt.x} cy={pt.y}
            r={i < DHIKR_BEADS ? 8.5 : 12}
            fill="transparent" tabIndex={0} role="button"
            aria-label={t(i < DHIKR_BEADS ? 'dhikr.pose.ball' : 'dhikr.pose.tail')}
            style={{ cursor: 'grab', touchAction: 'none', outline: 'none' }}
            onPointerDown={nodeDragStart(i)} onKeyDown={nodeKeyDown(i)}
            onMouseDown={stop} onTouchStart={stop} onClick={stop}>
            <title>{t(i < DHIKR_BEADS ? 'dhikr.pose.ball' : 'dhikr.pose.tail')}</title>
          </circle>
          );
        })}
      </svg>
    );
  };
  const digitalIcon = (variant: string) => {
    // Hard object with real thickness (researched from the real
    // objects: iTasbih smart ring, ring width/height diagram, phone
    // from front / left / right / above): the viewpoint shows the
    // object's side, top or bottom face and foreshortens the front —
    // it never just squashes a flat drawing until it disappears.
    const d01 = persp.depth / 100;
    const side = persp.pov === 'left' ? -1 : persp.pov === 'right' ? 1 : 0;
    // Back-face offset = how much side/top face is visible. Even
    // "above" / depth 0 keeps a real edge, like a photo of the object.
    const thick = persp.pov === 'above' ? 2.2 : 2.2 + d01 * 8.5;
    const backDx = side !== 0 ? -side * thick : 0;
    const backDy = persp.pov === 'behind' ? -thick * 0.85 : side !== 0 ? -thick * 0.32 : thick * 0.55;
    const frontSx = 1; // no squash: thickness offset carries perspective
    const frontSy = 1;
    const frontSkew = side * 5 * d01;
    // Extrude a front artwork: darkened copies stepped towards the
    // back face form the object's side/top wall, front stays sharp.
    const extrude = (art: React.ReactNode, cx: number, cy: number) => {
      const steps = 7;
      const layers = Array.from({ length: steps }, (_, i) => {
        const f = (steps - i) / steps;
        return (
          <g key={`ex-${i}`} transform={`translate(${backDx * f} ${backDy * f})`}
            style={{ filter: `brightness(${0.42 + 0.3 * (1 - f)}) saturate(0.85)` }} aria-hidden>
            {art}
          </g>
        );
      });
      return (
        <g transform={`translate(${cx} ${cy}) scale(${frontSx} ${frontSy}) skewY(${frontSkew}) translate(${-cx} ${-cy})`}>
          {layers}
          {art}
        </g>
      );
    };
    const lcd = (x: number, y: number, w: number, h: number, fs = 15) => (
      <g><rect x={x} y={y} width={w} height={h} rx="3" fill="#cfe3d2" stroke="#000" strokeOpacity="0.35" />
      <text x={x + w - 4} y={y + h - 4} textAnchor="end" fontFamily="monospace" fontWeight="bold" fontSize={fs} fill="#1a2b1e">{count}</text></g>
    );
    const bodyPath = "M14 6 Q40 -2 66 6 Q78 10 76 44 Q74 78 58 88 Q40 96 22 88 Q6 78 4 44 Q2 10 14 6 Z";
    const innerPath = "M16 12 Q40 6 64 12 Q72 16 70 44 Q68 72 55 81 Q40 88 25 81 Q12 72 10 44 Q8 16 16 12 Z";
    let vb = '0 0 80 96', cls = 'w-14 h-[68px] sm:w-[72px] sm:h-[86px]', art: React.ReactNode = null;
    if (digitalStyle === 'diamond') {
      // Pearl + diamond frame around a tally counter (image 1)
      const gems: React.ReactNode[] = [];
      for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2;
        const gx = 40 + Math.cos(a) * 34, gy = 48 + Math.sin(a) * 43;
        gems.push(i % 2 === 0
          ? <circle key={i} cx={gx} cy={gy} r="4.6" fill="#fff8ec" stroke="#d8c9a3" />
          : <path key={i} d={`M${gx} ${gy - 4} L${gx + 3.4} ${gy} L${gx} ${gy + 4} L${gx - 3.4} ${gy} Z`} fill="#e0f2fe" stroke={extraColour} strokeWidth="0.8" />);
      }
      art = (<>
        <path d={bodyPath} fill={colour} stroke={extraColour} strokeWidth="2.5" />
        <path d={innerPath} fill="#1c1917" />
        {gems}
        <text x="40" y="17" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{t('dhikr.art.tally').toUpperCase()}</text>
        {lcd(19, 20, 42, 19, 15)}
        <text x="40" y="49" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{`${t('dhikr.art.count')}  ${t('dhikr.art.reset')}`.toUpperCase()}</text>
        <circle cx="40" cy="66" r="12" fill="none" stroke={extraColour} strokeWidth="2" strokeDasharray="3 2.4" />
        <circle cx="40" cy="66" r="8" fill={extraColour} stroke="#fff7d6" strokeWidth="1.5" />
        <circle cx="58" cy="57" r="4" fill="#e5e7eb" stroke={extraColour} />
      </>);
    } else if (digitalStyle === 'same-colour') {
      // All one colour, buttons a different shade of it, clear strap (image 3)
      vb = '0 0 80 128'; cls = 'w-12 h-[78px] sm:w-[62px] sm:h-[99px]';
      art = (<>
        <rect x="31" y="0" width="18" height="34" rx="8" fill="#ffffff" opacity="0.45" stroke="#cbd5e1" />
        <rect x="31" y="94" width="18" height="34" rx="8" fill="#ffffff" opacity="0.45" stroke="#cbd5e1" />
        {[8, 18, 28, 102, 112, 122].map(y => <circle key={y} cx="40" cy={y} r="2.4" fill="#fff" opacity="0.8" />)}
        <g transform="translate(0 16)">
          <path d={bodyPath} fill={colour} stroke={deep} strokeWidth="2" />
          <path d={innerPath} fill={mix(colour, 0, 0.72)} />
          <text x="40" y="17" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{t('dhikr.art.tally').toUpperCase()}</text>
          {lcd(19, 20, 42, 19, 15)}
          <text x="40" y="49" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{`${t('dhikr.art.count')}  ${t('dhikr.art.reset')}`.toUpperCase()}</text>
          <circle cx="40" cy="67" r="11" fill={extraColour} stroke={mix(extraColour, 255, 0.55)} strokeWidth="2" />
          <ellipse cx="36" cy="62" rx="4" ry="2.4" fill="#fff" opacity="0.75" transform="rotate(-25 36 62)" />
          <circle cx="59" cy="58" r="4.4" fill={extraColour} stroke={mix(extraColour, 255, 0.55)} />
        </g>
      </>);
    } else if (digitalStyle === 'phone') {
      // A real phone is a slab: front glass, a metal frame edge with
      // buttons on the side, speaker/charge port on the top/bottom
      // edge. From the left/right you see that frame edge widen and
      // the screen foreshorten; from behind/above you see the top
      // edge and the screen tilt away; from above (front) only the
      // thin bottom edge shows. Phone colour != interface colour.
      vb = '0 0 84 132'; cls = 'w-12 h-[76px] sm:w-[64px] sm:h-[101px]';
      const fx = 14, fy = 6, fw = 56, fh = 118; // front face
      const bx = fx + backDx * 1.15, by = fy + backDy * 1.15; // back face corner
      const frame = mix(colour, 255, 0.18), frameDark = mix(colour, 0, 0.45);
      const front = (
        <g transform={`translate(${fx + fw / 2} ${fy + fh / 2}) scale(${frontSx} ${frontSy}) skewY(${frontSkew * 0.7}) translate(${-(fx + fw / 2)} ${-(fy + fh / 2)})`}>
          <rect x={fx} y={fy} width={fw} height={fh} rx="11" fill={colour} stroke={mix(colour, 255, 0.4)} strokeWidth="1.6" />
          <rect x={fx + 3.5} y={fy + 3.5} width={fw - 7} height={fh - 7} rx="8" fill="#0b1220" />
          <rect x={fx + 3.5} y={fy + 3.5} width={fw - 7} height="13" rx="8" fill={interfaceColour} />
          <rect x={fx + 3.5} y={fy + 11} width={fw - 7} height="5.5" fill={interfaceColour} />
          {/* punch-hole camera + earpiece slit */}
          <circle cx={fx + fw / 2} cy={fy + 10} r="2.6" fill="#0b1220" />
          <circle cx={fx + fw / 2 - 0.8} cy={fy + 9.2} r="0.9" fill="#3b82f6" opacity="0.8" />
          <circle cx={fx + fw / 2} cy={fy + 62} r="23" fill={interfaceColour} />
          <circle cx={fx + fw / 2} cy={fy + 62} r="23" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="108 37" transform={`rotate(-90 ${fx + fw / 2} ${fy + 62})`} />
          <text x={fx + fw / 2} y={fy + 70} textAnchor="middle" fontFamily="monospace" fontWeight="bold" fontSize={count > 999 ? 14 : 20} fill="#0b1220">{count}</text>
          <text x={fx + fw / 2} y={fy + 97} textAnchor="middle" fontSize="7" fontWeight="bold" fill="#e5e7eb">{t('dhikr.count').toUpperCase()}</text>
          <rect x={fx + fw / 2 - 9} y={fy + fh - 9} width="18" height="2.6" rx="1.3" fill="#e5e7eb" opacity="0.75" />
          {/* glass glare sweeping with the viewpoint */}
          <path d={`M${fx + 6 + side * 8 * d01} ${fy + fh - 6} L${fx + fw * 0.52 + side * 10 * d01} ${fy + 6} L${fx + fw * 0.78 + side * 10 * d01} ${fy + 6} L${fx + fw * 0.34 + side * 8 * d01} ${fy + fh - 6} Z`}
            fill="#fff" opacity={0.07 + 0.1 * d01} />
        </g>
      );
      art = (<>
        {/* back panel peeking past the front on the far side */}
        <rect x={bx} y={by} width={fw} height={fh} rx="11" fill={frameDark} />
        {/* side frame face (left/right) with volume + power buttons */}
        {side !== 0 && (<>
          <path d={`M${side < 0 ? fx : fx + fw} ${fy + 10} L${(side < 0 ? fx : fx + fw) + backDx * 1.15} ${fy + 10 + backDy * 1.15} L${(side < 0 ? fx : fx + fw) + backDx * 1.15} ${fy + fh - 10 + backDy * 1.15} L${side < 0 ? fx : fx + fw} ${fy + fh - 10} Z`}
            fill={frame} stroke={frameDark} strokeWidth="0.8" />
          {[34, 48, 66].map((yy, i) => (
            <rect key={yy} x={(side < 0 ? fx : fx + fw) + backDx * 0.58 - 1.1} y={fy + yy + backDy * 0.58}
              width="2.2" height={i === 2 ? 13 : 9} rx="1.1" fill={frameDark} />
          ))}
        </>)}
        {/* top edge (behind/above view) / bottom edge (front view) */}
        {persp.pov === 'behind' && (
          <path d={`M${fx + 9} ${fy} L${fx + 9 + backDx * 1.15} ${fy + backDy * 1.15} L${fx + fw - 9 + backDx * 1.15} ${fy + backDy * 1.15} L${fx + fw - 9} ${fy} Z`}
            fill={frame} stroke={frameDark} strokeWidth="0.8" />
        )}
        {persp.pov === 'above' && (<>
          <path d={`M${fx + 9} ${fy + fh} L${fx + 9} ${fy + fh + thick * 0.55} L${fx + fw - 9} ${fy + fh + thick * 0.55} L${fx + fw - 9} ${fy + fh} Z`}
            fill={frame} stroke={frameDark} strokeWidth="0.8" />
          {/* charge port + speaker holes on the bottom edge */}
          <rect x={fx + fw / 2 - 4} y={fy + fh + thick * 0.55 - 1.6} width="8" height="1.8" rx="0.9" fill="#111" />
          {[-14, -10, 10, 14].map(dx => <circle key={dx} cx={fx + fw / 2 + dx} cy={fy + fh + thick * 0.55 - 0.7} r="0.8" fill="#111" />)}
        </>)}
        {front}
      </>);
    } else if (digitalStyle === 'ring' || digitalStyle === 'ring-plain') {
      // A real ring (iTasbih reference + ring width/height diagram):
      // a band with WIDTH (the flat outer surface the display sits
      // on), a HEIGHT/thickness, an inner wall you see through the
      // hole, and a top rim. Depth tilts the band: the hole closes
      // into an ellipse, the front band face grows taller, the inner
      // wall crescent widens — it is never a flat circle outline.
      vb = '0 0 124 112'; cls = 'w-[84px] h-[76px] sm:w-[104px] sm:h-[94px]';
      const plain = digitalStyle === 'ring-plain';
      const cx = 62, cy = 54;
      const tilt = persp.pov === 'above' ? 0.16 : 0.16 + d01 * 0.72; // 0 = face-on, 1 = edge-on
      const rx = 44 - (side !== 0 ? 11 * d01 : 0);
      const ry = rx * (1 - tilt * 0.58);
      const band = 10 + tilt * 13;              // visible band width (front face height)
      const irx = rx - 11 - tilt * 3;           // hole
      const iry = Math.max(6, ry - 11 + tilt * 4);
      const holeCx = cx + side * tilt * 7;      // hole shifts towards viewer side
      const holeCy = cy - band * 0.42;
      const gid = `dh-${variant}-ring`;
      const gems = Array.from({ length: 15 }, (_, i) => {
        const a = Math.PI * (0.08 + 0.84 * i / 14); // along the FRONT band
        const gx = cx + Math.cos(a) * (rx - 5.5);
        const gy = cy + Math.sin(a) * (ry * 0.8) + band * 0.3;
        return { gx, gy, i };
      });
      // Ellipse as a path, so the band can be one even-odd shape:
      // outer ellipse MINUS inner ellipse = a real hollow hole the
      // room shows through (a ring is for a finger — never paint the
      // middle black).
      const ell = (ex: number, ey: number, erx: number, ery: number) =>
        `M${ex - erx} ${ey} A${erx} ${ery} 0 1 0 ${ex + erx} ${ey} A${erx} ${ery} 0 1 0 ${ex - erx} ${ey} Z`;
      const frontBottom = cy + ry + band * 0.34;
      art = (<>
        <defs>
          <linearGradient id={`${gid}-band`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={mix(colour, 0, 0.55)} />
            <stop offset="22%" stopColor={mix(colour, 255, 0.38)} />
            <stop offset="48%" stopColor={colour} />
            <stop offset="76%" stopColor={mix(colour, 255, 0.22)} />
            <stop offset="100%" stopColor={mix(colour, 0, 0.6)} />
          </linearGradient>
          <linearGradient id={`${gid}-rim`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={mix(colour, 0, 0.35)} />
            <stop offset="30%" stopColor={mix(colour, 255, 0.55)} />
            <stop offset="62%" stopColor={mix(colour, 255, 0.12)} />
            <stop offset="100%" stopColor={mix(colour, 0, 0.45)} />
          </linearGradient>
          <linearGradient id={`${gid}-inner`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={mix(colour, 0, 0.72)} />
            <stop offset="55%" stopColor={mix(colour, 0, 0.38)} />
            <stop offset="100%" stopColor={mix(colour, 255, 0.18)} />
          </linearGradient>
        </defs>
        {/* THE BAND, hollow: outer silhouette minus the finger hole.
            Nothing is drawn inside the hole except the inner-wall
            crescent at its bottom, so the room shows through. */}
        <path d={`${ell(cx, cy + band * 0.17, rx, ry + band * 0.17)} ${ell(holeCx, holeCy, irx, iry)}`}
          fillRule="evenodd" fill={`url(#${gid}-band)`} stroke={mix(colour, 0, 0.55)} strokeWidth="0.9" />
        {/* back rim highlight along the top arc */}
        <path d={`M${cx - rx + 3} ${cy - ry * 0.35} A${rx - 3} ${ry} 0 0 1 ${cx + rx - 3} ${cy - ry * 0.35}`}
          fill="none" stroke={`url(#${gid}-rim)`} strokeWidth={2 + tilt * 2.5} opacity="0.9" strokeLinecap="round" />
        {/* inner wall: only the crescent at the bottom inside the
            hole (the inside surface facing the viewer), rest hollow */}
        <path d={`M${holeCx - irx} ${holeCy} A${irx} ${iry} 0 0 0 ${holeCx + irx} ${holeCy} A${irx} ${iry * 0.62} 0 0 1 ${holeCx - irx} ${holeCy} Z`}
          fill={`url(#${gid}-inner)`} opacity="0.95" />
        {/* front band face (the WIDTH of the ring), near side */}
        <path d={`M${cx - rx} ${cy} A${rx} ${ry + band * 0.34} 0 0 0 ${cx + rx} ${cy} L${holeCx + irx} ${holeCy} A${irx} ${iry} 0 0 1 ${holeCx - irx} ${holeCy} Z`}
          fill={`url(#${gid}-band)`} stroke={mix(colour, 0, 0.55)} strokeWidth="0.9" />
        {/* polished highlight running around the front band */}
        <path d={`M${cx - rx + 6} ${cy + ry * 0.62 + band * 0.3} A${rx - 6} ${ry} 0 0 0 ${cx + rx - 6} ${cy + ry * 0.62 + band * 0.3}`}
          fill="none" stroke="#fff" strokeWidth={2 + tilt * 2} opacity={0.25 + tilt * 0.2} strokeLinecap="round" />
        {/* hole rim light */}
        <ellipse cx={holeCx} cy={holeCy} rx={irx} ry={iry} fill="none"
          stroke={mix(colour, 255, 0.45)} strokeWidth="1.3" opacity="0.75" />
        {plain ? (pattern !== 'plain' && (<>
          {/* pavé diamonds only when a pattern is chosen; plain = blank band set into the FRONT band, like the rose-gold rings */}
          {gems.map(({ gx, gy, i }) => (
            <g key={i}>
              <path d={`M${gx} ${gy - 3.6} L${gx + 2.8} ${gy} L${gx} ${gy + 3.6} L${gx - 2.8} ${gy} Z`}
                fill={extraColour} stroke="#fff" strokeWidth="0.6" />
              <circle cx={gx - 0.8} cy={gy - 1.1} r="0.8" fill="#fff" />
            </g>
          ))}
        </>)) : (<>
          {/* iTasbih display on the FRONT outside of the band (the
              near arc facing the viewer, as in Iman's reference) —
              never on the back arc, never inside the hole. */}
          <g transform={`translate(${cx + side * tilt * 8} ${frontBottom - 10.5}) scale(${1 - Math.abs(side) * tilt * 0.18} 1) skewX(${-side * tilt * 8})`}>
            <path d="M-28 -8 Q0 -13 28 -8 L26 8 Q0 4 -26 8 Z" fill="#050505" stroke={extraColour} strokeWidth="1.7" />
            <path d="M-28 -8 Q0 -13 28 -8" fill="none" stroke="#fff" strokeWidth="1.1" opacity="0.35" />
            <text x="12" y="4.5" textAnchor="end" fontFamily="monospace" fontWeight="bold" fontSize="13" fill="#f8fafc">{count}</text>
            <circle cx="19.5" cy="0" r="3.6" fill="none" stroke={extraColour} strokeWidth="1.5" />
            <path d="M19.5 -2.6 Q21.9 0 19.5 2.6 Q17.1 0 19.5 -2.6 Z" fill={extraColour} />
          </g>
          {/* sensor dots on the inner wall crescent, inside the hole */}
          <circle cx={holeCx - irx * 0.42} cy={holeCy + iry * 0.8} r="1.9" fill={extraColour} opacity="0.9" />
          <circle cx={holeCx + irx * 0.42} cy={holeCy + iry * 0.8} r="1.9" fill={extraColour} opacity="0.9" />
        </>)}
      </>);
    } else if (digitalStyle === 'handheld') {
      // Long handheld counter, tassel/feather its own colour (image 6)
      vb = '0 0 64 150'; cls = 'w-10 h-[94px] sm:w-[52px] sm:h-[122px]';
      art = (<>
        <path d="M18 4 Q32 -2 46 4 Q52 8 50 34 Q48 74 42 92 Q32 99 22 92 Q16 74 14 34 Q12 8 18 4 Z" fill={colour} stroke={deep} strokeWidth="2" />
        <path d="M20 9 Q32 5 44 9 Q48 13 46 32 Q45 48 32 50 Q19 48 18 32 Q16 13 20 9 Z" fill="#111" />
        {lcd(21, 13, 22, 15, 11)}
        <circle cx="25" cy="38" r="3.6" fill={extraColour} /><circle cx="39" cy="38" r="3.6" fill={extraColour} />
        <circle cx="32" cy="58" r="7.5" fill={extraColour} stroke={mix(extraColour, 255, 0.5)} strokeWidth="1.5" />
        <circle cx="32" cy="76" r="5.4" fill={mix(colour, 255, 0.22)} stroke={deep} />
        <path d="M32 96 L32 104" stroke={tasselColour} strokeWidth="2.4" />
        <rect x="26" y="104" width="12" height="9" rx="3" fill={tasselColour} stroke={mix(tasselColour, 0, 0.4)} />
        {/* The tassel itself is 40 Verlet hair strands pinned under
            the knot, drawn as an overlay after the extruded body so
            they hang/swing/spread with real physics, not as a rigid
            fan rotating with the counter. */}
      </>);
    } else {
      // Colour rim + colour buttons, inside always black (image 2)
      art = (<>
        <path d={bodyPath} fill={colour} stroke={deep} strokeWidth="2" />
        <path d={innerPath} fill="#111" />
        {lcd(18, 18, 44, 20, 16)}
        <text x="25" y="48" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{t('dhikr.art.reset').toUpperCase()}</text>
        <text x="55" y="48" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#fff">{t('dhikr.art.led').toUpperCase()}</text>
        <circle cx="25" cy="56" r="4.5" fill={extraColour} stroke={mix(extraColour, 255, 0.5)} />
        <circle cx="55" cy="56" r="4.5" fill={extraColour} stroke={mix(extraColour, 255, 0.5)} />
        <circle cx="40" cy="68" r="10.5" fill={extraColour} stroke={mix(extraColour, 255, 0.55)} strokeWidth="1.6" />
        <ellipse cx="36" cy="63" rx="3.6" ry="2.1" fill="#fff" opacity="0.8" transform="rotate(-25 36 63)" />
        <text x="40" y="87" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#fff">{t('dhikr.art.count').toUpperCase()}</text>
      </>);
    }
    // Phone and rings draw their own side/top faces above; the other
    // counters are extruded so their wall thickness shows too.
    const self3d = digitalStyle === 'phone' || digitalStyle === 'ring' || digitalStyle === 'ring-plain';
    const vbNums = vb.split(' ').map(Number);
    const shown = self3d ? art : extrude(art, vbNums[2] / 2, vbNums[3] / 2);
    return (
    <div className="relative inline-block">
      <svg viewBox={vb} className={cls} role="img" aria-label={t('dhikr.tooltip')} style={{ overflow: 'visible' }}>
        {beadDefs(variant)}
        {shown}
        {digitalStyle === 'handheld' && (() => {
          const sim = getDigitalSim(variant === 'example' ? 'example' : 'room');
          const f = digitalFrame(persp.pov, persp.depth);
          sim.step(0, f.root, f.bounds, f.colliders);
          return sim.points()
            .map((strand, k) => ({ k, z: strand.reduce((s, pt) => s + pt[2], 0) / strand.length,
              pts: strand.map(pt => ({ x: pt[0] + 32, y: 75 - pt[1] })) }))
            .sort((a, b) => a.z - b.z)
            .map(({ k, pts }) => (
              <path key={`hstrand-${k}`} d={smoothPath(pts)} fill="none" strokeLinecap="round"
                stroke={k % 3 === 0 ? mix(tasselColour, 255, 0.3) : k % 3 === 1 ? tasselColour : mix(tasselColour, 0, 0.3)}
                strokeWidth="2.2" opacity="0.95" />
            ));
        })()}
      </svg>
      <PatternOverlay pattern={pattern === 'plain' ? 'none' : pattern === 'wood' ? 'waves' : pattern === 'marble' ? 'waves' : pattern === 'stripes' ? 'diagonal' : pattern}
        colour={patternColour} clipPath="polygon(12% 5%, 88% 5%, 96% 50%, 82% 93%, 18% 93%, 4% 50%)"
        style={{ transform: `skewY(${frontSkew}deg)`, transformOrigin: 'center center',
          ...(digitalStyle === 'ring' || digitalStyle === 'ring-plain'
            ? { WebkitMaskImage: 'radial-gradient(ellipse 36% 32% at 50% 44%, transparent 97%, black 100%)',
                maskImage: 'radial-gradient(ellipse 36% 32% at 50% 44%, transparent 97%, black 100%)' } : {}) }} />
    </div>
    );
  };
  const icon = design === 'digital' ? digitalIcon('room') : poseSvg('room', false);
  // Settings example: the beads themselves, draggable ball by ball on a
  // surface with a shelf line, so a drape over an edge can be posed.
  const example = design === 'digital'
    ? digitalIcon('example')
    : (
      <div className="w-[min(560px,calc(100vw-4rem))] overflow-hidden rounded-xl border border-white/15"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(180deg, #2a2a2a 0 62%, #3a3128 62% 63.5%, #241d16 63.5% 100%)',
          backgroundSize: '22px 22px, 22px 22px, 100% 100%',
        }}>
        {poseSvg('editor', true)}
      </div>
    );

  const actionBtn = "px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold cursor-pointer";
  const examplesBlock = (
    <>
      <button type="button" className={`${actionBtn} w-full mt-2`} onClick={() => setShowExamples(v => !v)}>{t('dhikr.examples')}</button>
      {showRecord && <div className="text-center text-amber-200 text-sm font-semibold mt-2">{t('dhikr.record')}: {record}</div>}
      {showExamples && (
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl bg-black/40 border border-white/15 p-3 space-y-3">
          <div className="text-center text-white font-bold">{t('dhikr.examples.title')}</div>
          {DHIKR_EXAMPLES.map((ex, i) => (
            <div key={ex.tr} className="text-center">
              <div dir="rtl" className="text-teal-100 text-lg leading-snug">{ex.ar}</div>
              <div className="text-teal-200 text-sm font-semibold uppercase tracking-wide">{ex.tr}</div>
              <div className="text-white/75 text-xs">{t(`dhikr.example.${i + 1}`)}</div>
            </div>
          ))}
          <div className="text-center text-white/60 text-xs italic pt-1">{t('dhikr.examples.verse')}</div>
        </div>
      )}
    </>
  );
  const beadControls = (
    <div className="mt-1">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={actionBtn} onClick={reset}>{t('dhikr.reset')}</button>
        <button type="button" className={actionBtn} onClick={() => setShowRecord(v => !v)}>{t('dhikr.record')}</button>
      </div>
      {examplesBlock}
    </div>
  );

  return (
    <>
    <div data-info-label={t('dhikr.title')} className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: state.position.x, top: state.position.y, transform: `scale(${state.scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={onOpen}>
     <div className="relative" style={{ transform: `rotate(${state.rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={t(`dhikr.design.${nextDesign}`)} className={`${btn} -top-2 -left-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleDesign(); }}>
        <Layers className="w-3 h-3" />
      </button>
      <button type="button" aria-label={t('widget.settings')} className={`${btn} -top-2 -right-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      {icon}
      <PerspectiveHandle persp={persp} btn={btn} />
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      wideExample={design === 'beads'}
      example={example}
      caption={`${t(`dhikr.design.${design}`)}${design === 'beads' ? ` · ${t(`dhikr.material.${material}`)}` : ` · ${t(`dhikr.digital.${digitalStyle}`)}`}\n${t(`dhikr.pattern.${pattern}`)}${design === 'beads' ? `\n${t('dhikr.pose.hint')}` : ''}${persp.pov !== 'above' ? `\n${t(`mat.pov.${persp.pov}`)} · ${persp.depth}%` : ''}`}
      preset={{ iconId: 'dhikr', roomId, applyStyle, getStyle }}
      sections={[
        { kind: 'patterns', children: (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {DHIKR_PATTERNS.map(id => (
              <button key={id} type="button" disabled={!dhikrPatternsFree && id !== 'plain'} aria-label={t(`dhikr.pattern.${id}`)} title={!dhikrPatternsFree && id !== 'plain' ? t('game.locked') : t(`dhikr.pattern.${id}`)}
                aria-pressed={pattern === id} onClick={() => pickPattern(id)}
                className={`flex h-20 flex-col items-center gap-1 overflow-hidden rounded-md border bg-white/5 p-1 ${pattern === id ? 'ring-2 ring-white border-white' : 'border-white/40'}`}>
                <svg viewBox="0 0 48 48" className="h-12 w-12" aria-hidden>
                  {beadDefs(`prev-${id}`)}
                  <circle cx="24" cy="24" r="19" fill={`url(#dh-prev-${id}-bead)`} stroke={deep} />
                  {beadPattern(24, 24, 19, 0, `prev-${id}`, id)}
                  <ellipse cx="17" cy="15" rx="6" ry="3.6" fill="#fff" opacity="0.85" transform="rotate(-28 17 15)" />
                </svg>
                <span className="line-clamp-2 text-center text-[10px] leading-tight text-white">{t(`dhikr.pattern.${id}`)}</span>
              </button>
            ))}
          </div>
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
            <ColourSwatches label={t(design === 'beads' ? 'dhikr.colour.balls'
              : digitalStyle === 'phone' ? 'dhikr.colour.phone'
              : digitalStyle === 'ring' || digitalStyle === 'ring-plain' ? 'dhikr.colour.ring' : 'dhikr.colour.body')}
              value={colour} allowed={dhikrPatternsFree ? undefined : design === 'beads' ? isGreen : isBlue} onPick={pickColour} />
            <ColourSwatches label={t(design === 'beads' ? 'dhikr.colour.extras' : 'dhikr.colour.buttons')} value={extraColour} allowed={dhikrPatternsFree ? undefined : design === 'beads' ? isGreen : isBlue} onPick={pickExtraColour} />
            {design === 'beads' && (
              <ColourSwatches label={t('dhikr.colour.feather')} value={featherColour} allowed={dhikrPatternsFree ? undefined : isGreen} onPick={pickFeatherColour} />
            )}
            {design === 'digital' && digitalStyle === 'phone' && (
              <ColourSwatches label={t('dhikr.colour.interface')} value={interfaceColour} allowed={dhikrPatternsFree ? undefined : isBlue} onPick={pickInterfaceColour} />
            )}
            {design === 'digital' && digitalStyle === 'handheld' && (
              <ColourSwatches label={t('dhikr.colour.tassel')} value={tasselColour} allowed={dhikrPatternsFree ? undefined : isBlue} onPick={pickTasselColour} />
            )}
            <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={dhikrPatternsFree ? undefined : () => false} onPick={pickPatternColour} />
            {design === 'beads' && (
            <div>
              <div className="mb-2 text-sm font-medium text-white">{t('dhikr.holder')}</div>
              <div className="flex gap-2">
                {(['gold', 'silver'] as DhikrHolder[]).map(h => (
                  <button key={h} type="button" disabled={!dhikrStylesFree && h !== 'silver'} title={!dhikrStylesFree && h !== 'silver' ? t('game.locked') : undefined} aria-pressed={holder === h} onClick={() => pickHolder(h)}
                    className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm text-white ${holder === h ? 'border-white bg-white/15 font-semibold ring-1 ring-white' : 'border-white/30 bg-white/5'}`}>
                    <span className="h-6 w-6 rounded-full border border-white/40"
                      style={{ background: h === 'gold' ? 'linear-gradient(135deg,#fde68a,#d4af37 55%,#92600a)' : 'linear-gradient(135deg,#f3f4f6,#c7ccd4 55%,#6b7280)' }} />
                    {t(`dhikr.holder.${h}`)}
                  </button>
                ))}
              </div>
            </div>
            )}
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={DHIKR_CYCLE.map(d => ({
              id: d, label: t(`dhikr.design.${d}`), selected: design === d, onPick: () => pickDesign(d),
            }))} />
            {design === 'digital' && (
              <div>
                <div className="mb-2 text-sm font-medium text-white">{t('dhikr.digital.style')}</div>
                <StyleOptions options={DHIKR_DIGITAL_STYLES.map(st => ({
                  id: st, label: t(`dhikr.digital.${st}`), selected: digitalStyle === st, onPick: () => pickDigitalStyle(st),
                  locked: !dhikrStylesFree && st !== 'colour-buttons',
                }))} />
              </div>
            )}
            {design === 'beads' && (
              <div>
                <div className="mb-2 text-sm font-medium text-white">{t('dhikr.material')}</div>
                <StyleOptions options={DHIKR_MATERIALS.map(m => ({
                  id: m, label: t(`dhikr.material.${m}`), selected: material === m, onPick: () => pickMaterial(m),
                  locked: !dhikrStylesFree && m !== 'shiny',
                }))} />
              </div>
            )}
            {design === 'beads' && (
              <div>
                <div className="mb-2 text-sm font-medium text-white">{t('dhikr.extras')}</div>
                <StyleOptions options={DHIKR_EXTRAS.map(ex => ({
                  id: ex, label: t(`dhikr.extras.${ex}`), selected: extras === ex, onPick: () => pickExtras(ex),
                  locked: !dhikrStylesFree && ex !== 'none',
                }))} />
              </div>
            )}
            {design === 'beads' && (
              <div>
                <div className="mb-2 text-sm font-medium text-white">{t('dhikr.pose')}</div>
                <StyleOptions options={(['draped', 'hanging', 'lying'] as DhikrPoseKind[]).map(kind => ({
                  id: kind, label: t(`dhikr.pose.${kind}`), selected: false, onPick: () => pickPosePreset(kind),
                }))} />
                <p className="mt-2 text-xs leading-tight text-white/60">{t('dhikr.pose.hint')}</p>
              </div>
            )}
            <PerspectiveControls persp={persp} idPrefix="dhikr" />
          </div>
        ) },
      ]} />
    {isOpen && (
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('dhikr.title')}>
        <div className="w-full max-w-xs rounded-3xl bg-[#0d2422]/95 border border-teal-200/20 shadow-2xl p-4" onClick={stop}>
          <div className="flex items-center justify-between">
            <div className="text-white font-bold">{t('dhikr.title')}</div>
            <button type="button" aria-label={t('dhikr.close')} onClick={onClose}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer">✕</button>
          </div>
          {design === 'digital' ? (
            <div className="mt-2 mx-auto w-52 rounded-[2.2rem] p-3 shadow-xl" style={{ background: `linear-gradient(160deg, ${light}, ${colour} 45%, ${deep})` }}>
              <div className="rounded-[1.7rem] bg-[#111] px-3 pt-3 pb-4">
                <div className="rounded-md bg-[#cfe3d2] px-2 py-1 text-right font-mono font-bold text-4xl text-[#1a2b1e] leading-none">{count}</div>
                <div className="grid grid-cols-2 text-white text-[10px] font-semibold tracking-wide mt-2 px-1">
                  <span className="truncate">{t('dhikr.reset').toUpperCase()}</span>
                  <span className="truncate text-right">{t('dhikr.record').toUpperCase()}</span>
                </div>
                <div className="flex items-center justify-between mt-1 px-1">
                  <button type="button" aria-label={t('dhikr.reset')} onClick={reset}
                    className="w-9 h-9 rounded-full cursor-pointer border border-white/30"                      style={{ background: extraColour }} />
                  <button type="button" aria-label={t('dhikr.record')} onClick={() => setShowRecord(v => !v)}
                    className="w-9 h-9 rounded-full cursor-pointer border border-white/30" style={{ background: extraColour }} />
                </div>
                <button type="button" aria-label={t('dhikr.count')} onClick={increment}
                  className="mx-auto mt-2 block w-20 h-20 rounded-full cursor-pointer border-2 active:scale-95 transition-transform"
                  style={{ background: `radial-gradient(circle at 35% 30%, ${mix(digitalStyle === 'phone' ? interfaceColour : extraColour, 255, 0.45)}, ${digitalStyle === 'phone' ? interfaceColour : extraColour} 60%, ${mix(digitalStyle === 'phone' ? interfaceColour : extraColour, 0, 0.35)})`, borderColor: light }} />
                <div className="text-center text-white text-xs font-semibold mt-1">{t('dhikr.count').toUpperCase()}</div>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center text-white font-mono font-bold text-5xl mt-2 leading-none">{count}</div>
              {/* Bead string: click the centre bead, it slides left, next comes from the right */}
              <div className="relative h-24 mt-1 overflow-hidden" aria-label={t('dhikr.count')}>
                <div className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-white/25" />
                {Array.from({ length: 6 }, (_, k) => count - 2 + k).map(i => {
                  const rel = i - count;
                  const centre = rel === 0;
                  const size = centre ? 76 : 52;
                  return (
                    <button key={i} type="button" disabled={!centre} aria-label={centre ? t('dhikr.count') : undefined}
                      onClick={centre ? increment : undefined}
                      className={`absolute top-1/2 rounded-full ${centre ? 'cursor-pointer active:scale-95' : 'pointer-events-none'}`}
                      style={{
                        width: size, height: size,
                        left: '50%', top: '50%',
                        transform: `translate(calc(-50% + ${rel * 64}px), -50%)`,
                        transition: 'transform 0.35s ease, width 0.35s ease, height 0.35s ease',
                        opacity: Math.abs(rel) > 2 ? 0 : 1 - Math.abs(rel) * 0.22,
                        background: `radial-gradient(ellipse 36% 22% at 30% 24%, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%), radial-gradient(circle at 32% 28%, ${mix(colour, 255, 0.5)}, ${colour} 55%, ${deep})`,
                        border: `1px solid ${deep}`,
                        boxShadow: 'inset -8px -10px 16px rgba(0,0,0,0.45), inset 4px 6px 10px rgba(255,255,255,0.35), inset 0 -3px 6px rgba(255,255,255,0.25), 0 8px 16px rgba(0,0,0,0.45)',
                        transformOrigin: 'center',
                      }} />
                  );
                })}
              </div>
            </>
          )}
          {design === 'digital' ? examplesBlock : beadControls}
        </div>
      </div>
    )}
    </>
  );
};

// --- Sound controls widget: headphones / earbuds / sport earbuds / speaker / wired ---
type SoundDesign = 'headphones' | 'earbuds' | 'sport' | 'speaker' | 'studio' | 'party' | 'wired';
const SOUND_CYCLE: SoundDesign[] = ['headphones', 'earbuds', 'sport', 'speaker', 'studio', 'party', 'wired'];
const SOUND_DEFAULTS: Record<SoundDesign, string> = { headphones: '#2b3440', earbuds: '#f2f2f2', sport: '#171a21', speaker: '#26282c', studio: '#17181a', party: '#101116', wired: '#f2f2f2' };

const SoundWidget = ({ roomId, state, isDragging, onOpen, onMouseDown, onTouchStart, onResizeMouseDown, onResizeTouchStart }: {
  roomId: string; state: ComponentState; isDragging: boolean;
  onOpen: () => void;
  onMouseDown: (e: React.MouseEvent) => void; onTouchStart: (e: React.TouchEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent) => void; onResizeTouchStart: (e: React.TouchEvent) => void;
}) => {
  const { t } = useTranslation();
  const key = widgetStyleKey('sound', roomId);
  const load = () => loadWidgetStyle('sound', roomId, 'sound-widget-style-v1');
  const [design, setDesign] = useState<SoundDesign>(() => { const v = load(); return SOUND_CYCLE.includes(v.design as SoundDesign) ? v.design as SoundDesign : 'headphones'; });
  const [colour, setColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : SOUND_DEFAULTS[SOUND_CYCLE.includes(v.design as SoundDesign) ? v.design as SoundDesign : 'headphones']; });
  const [custom, setCustom] = useState<boolean>(() => load().custom === true);
  const [pattern, setPattern] = useState<WidgetPattern>(() => { const v = load(); return WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none'; });
  const [patternColour, setPatternColour] = useState<string>(() => { const v = load(); return /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0'; });
  const [showSettings, setShowSettings] = useState(false);
  const shop = useGameShop();
  const soundStylesFree = stylesUnlocked(shop, 'headphones');
  const soundPatternsFree = patternsUnlocked(shop, 'headphones');
  const SOUND_FREE: SoundDesign[] = ['earbuds', 'sport', 'wired'];
  useEffect(() => {
    if (!soundStylesFree && !SOUND_FREE.includes(design)) setDesign('earbuds');
    if (!soundPatternsFree) {
      if (pattern !== 'none') setPattern('none');
      if (!['#ffffff', '#f5f5f4', '#f2f2f2'].includes(colour.toLowerCase())) setColour('#ffffff');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundStylesFree, soundPatternsFree, design, pattern, colour]);
  const persp = useWidgetPerspective('sound', roomId);
  const save = (d: SoundDesign, c: string, cu: boolean, pat: WidgetPattern = pattern, pc: string = patternColour) => { try { localStorage.setItem(key, JSON.stringify({ design: d, colour: c, custom: cu, pattern: pat, patternColour: pc, __persp: persp.saved })); } catch { /* ignore */ } };
  const applyStyle = (v: WidgetStyle) => {
    const d = SOUND_CYCLE.includes(v.design as SoundDesign) ? v.design as SoundDesign : 'headphones';
    const c = /^#[0-9a-f]{6}$/i.test((v.colour as string) || '') ? v.colour as string : SOUND_DEFAULTS[d];
    const pat = WIDGET_PATTERNS.includes(v.pattern as WidgetPattern) ? v.pattern as WidgetPattern : 'none';
    const pc = /^#[0-9a-f]{6}$/i.test((v.patternColour as string) || '') ? v.patternColour as string : '#f0dfc0';
    setDesign(d); setColour(c); setCustom(v.custom === true); setPattern(pat); setPatternColour(pc);
    const pp = v.__persp as { pov?: WidgetPov; depth?: number; rotX?: number; rotY?: number } | undefined;
    if (pp && WIDGET_POVS.includes(pp.pov as WidgetPov)) persp.apply(pp.pov as WidgetPov, typeof pp.depth === 'number' ? pp.depth : 55, pp.rotX, pp.rotY);
    try { localStorage.setItem(key, JSON.stringify({ design: d, colour: c, custom: v.custom === true, pattern: pat, patternColour: pc, __persp: pp })); } catch { /* ignore */ }
  };
  const pickDesign = (next: SoundDesign) => {
    if (!soundStylesFree && !SOUND_FREE.includes(next)) return;
    const c = !soundPatternsFree ? '#ffffff' : custom ? colour : SOUND_DEFAULTS[next];
    setDesign(next); setColour(c); save(next, c, custom);
  };
  const soundCycle = soundStylesFree ? SOUND_CYCLE : SOUND_FREE;
  const cycleDesign = () => pickDesign(soundCycle[(soundCycle.indexOf(design) + 1) % soundCycle.length] ?? 'earbuds');
  const pickColour = (c: string) => { if (!soundPatternsFree && !['#ffffff', '#f5f5f4', '#f2f2f2'].includes(c.toLowerCase())) return; setColour(c); setCustom(true); save(design, c, true); };
  const pickPattern = (pat: WidgetPattern) => { if (!soundPatternsFree && pat !== 'none') return; setPattern(pat); save(design, colour, custom, pat, patternColour); };
  const pickPatternColour = (c: string) => { if (!soundPatternsFree) return; setPatternColour(c); save(design, colour, custom, pattern, c); };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const touchStop = (e: React.TouchEvent) => { stop(e); revealControls(e.currentTarget as HTMLElement); };
  const deep = mix(colour, 0, 0.38), darker = mix(colour, 0, 0.55), light = mix(colour, 255, 0.3), pale = mix(colour, 255, 0.55);
  const dark = luminance(colour) < 0.55;
  const detail = dark ? pale : deep;
  const btn = "widget-ctl absolute z-40 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/30 flex items-center justify-center cursor-pointer";
  const nextDesign = soundCycle[(soundCycle.indexOf(design) + 1) % soundCycle.length] ?? 'earbuds';
  const label = t('sound.controls');

  const hi = mix(colour, 255, 0.72), mid = mix(colour, 255, 0.12), shade = mix(colour, 0, 0.22);
  const sndPatId = `snd-pat-${design}`;
  const sndPat = `url(#${sndPatId})`;
  const sndPatDef = <SoundPatternDef id={sndPatId} pattern={pattern} colour={patternColour} />;
  const hasPat = pattern !== 'none';
  const iconArt = design === 'headphones' ? (
    <svg viewBox="0 0 120 120" className="w-20 h-20 sm:w-24 sm:h-24" role="img" aria-label={label} style={{ filter: '(0 10px 10px rgba(0,0,0,.45))' }}>
      <defs>
        <linearGradient id="hpBand" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={darker} /><stop offset="28%" stopColor={light} /><stop offset="52%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <radialGradient id="hpCup" cx="0.32" cy="0.22" r="0.95"><stop offset="0%" stopColor={hi} /><stop offset="34%" stopColor={light} /><stop offset="68%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></radialGradient>
        <radialGradient id="hpCushion" cx="0.4" cy="0.3" r="0.9"><stop offset="0%" stopColor={light} /><stop offset="55%" stopColor={shade} /><stop offset="100%" stopColor={darker} /></radialGradient>
        <radialGradient id="hpCavity" cx="0.5" cy="0.42" r="0.75"><stop offset="0%" stopColor={shade} /><stop offset="70%" stopColor={darker} /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <linearGradient id="hpMetal" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#6b7280" /><stop offset="45%" stopColor="#e5e7eb" /><stop offset="100%" stopColor="#4b5563" /></linearGradient>
        <pattern id="hpMesh" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><circle cx="1.5" cy="1.5" r="0.75" fill="#000" opacity="0.34" /><circle cx="0" cy="0" r="0.5" fill="#fff" opacity="0.22" /></pattern>
        {sndPatDef}
        <filter id="hpBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.7" /></filter>
      </defs>
      <path d="M22 76 L22 54 Q22 13 60 11 Q98 13 98 54 L98 76" fill="none" stroke={darker} strokeWidth="13" strokeLinecap="round" />
      <path d="M22 76 L22 54 Q22 13 60 11 Q98 13 98 54 L98 76" fill="none" stroke="url(#hpBand)" strokeWidth="10.5" strokeLinecap="round" />
      {/* Chosen pattern on the hard band that holds the cups together
          (AirPods Max / Sony XM5 style) — not the soft cushions */}
      {hasPat && <path d="M22 76 L22 54 Q22 13 60 11 Q98 13 98 54 L98 76" fill="none" stroke={sndPat} strokeWidth="10.5" strokeLinecap="round" opacity="0.85" />}
      <path d="M30 43 Q37 20 60 18 Q83 20 90 43" fill="none" stroke={shade} strokeWidth="8" strokeLinecap="round" />
      <path d="M30 43 Q37 20 60 18 Q83 20 90 43" fill="none" stroke="url(#hpMesh)" strokeWidth="8" strokeLinecap="round" />
      <path d="M31 39 Q39 20 58 17" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.38" filter="url(#hpBlur)" />
      <rect x="17.5" y="63" width="8" height="17" rx="3" fill="url(#hpMetal)" />
      <rect x="94.5" y="63" width="8" height="17" rx="3" fill="url(#hpMetal)" />
      {hasPat && <><rect x="17.5" y="63" width="8" height="17" rx="3" fill={sndPat} opacity="0.85" /><rect x="94.5" y="63" width="8" height="17" rx="3" fill={sndPat} opacity="0.85" /></>}
      <g transform="rotate(13 27 88)">
        <ellipse cx="27" cy="88" rx="15.5" ry="24" fill="url(#hpCup)" />
        <ellipse cx="27" cy="88" rx="15.5" ry="24" fill="none" stroke={darker} strokeWidth="1.4" opacity="0.75" />
        <ellipse cx="34" cy="87" rx="9.5" ry="19" fill="url(#hpCushion)" />
        <ellipse cx="34" cy="87" rx="9.5" ry="19" fill="url(#hpMesh)" />
        <ellipse cx="35.5" cy="87" rx="5.4" ry="13.5" fill="url(#hpCavity)" />
        <ellipse cx="35.5" cy="87" rx="5.4" ry="13.5" fill="url(#hpMesh)" opacity="0.7" />
        <path d="M16 72 Q13 88 17 104" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.42" filter="url(#hpBlur)" />
        <circle cx="18" cy="103" r="1.5" fill={darker} /><circle cx="23" cy="108" r="1.2" fill={darker} />
      </g>
      <g transform="rotate(-13 93 88)">
        <ellipse cx="93" cy="88" rx="15.5" ry="24" fill="url(#hpCup)" />
        <ellipse cx="93" cy="88" rx="15.5" ry="24" fill="none" stroke={darker} strokeWidth="1.4" opacity="0.75" />
        <ellipse cx="86" cy="87" rx="9.5" ry="19" fill="url(#hpCushion)" />
        <ellipse cx="86" cy="87" rx="9.5" ry="19" fill="url(#hpMesh)" />
        <ellipse cx="84.5" cy="87" rx="5.4" ry="13.5" fill="url(#hpCavity)" />
        <ellipse cx="84.5" cy="87" rx="5.4" ry="13.5" fill="url(#hpMesh)" opacity="0.7" />
        <path d="M104 72 Q107 88 103 104" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.42" filter="url(#hpBlur)" />
        <rect x="99" y="70" width="4.5" height="9" rx="2.2" fill={darker} opacity="0.8" />
      </g>
    </svg>
  ) : design === 'earbuds' ? (
    <svg viewBox="0 0 120 120" className="w-20 h-20 sm:w-24 sm:h-24" role="img" aria-label={label} style={{ filter: '(0 10px 10px rgba(0,0,0,.4))' }}>
      <defs>
        <radialGradient id="ebBody" cx="0.3" cy="0.18" r="1"><stop offset="0%" stopColor="#ffffff" /><stop offset="38%" stopColor={hi} /><stop offset="72%" stopColor={colour} /><stop offset="100%" stopColor={deep} /></radialGradient>
        <linearGradient id="ebStem" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={deep} /><stop offset="30%" stopColor={hi} /><stop offset="62%" stopColor={colour} /><stop offset="100%" stopColor={shade} /></linearGradient>
        <radialGradient id="ebGrille" cx="0.42" cy="0.35" r="0.85"><stop offset="0%" stopColor="#4b5563" /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <pattern id="ebDots" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r="0.62" fill="#9ca3af" opacity="0.75" /></pattern>
        <linearGradient id="ebMetal" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#6b7280" /><stop offset="48%" stopColor="#f3f4f6" /><stop offset="100%" stopColor="#4b5563" /></linearGradient>
        {sndPatDef}
        <filter id="ebBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      <path d="M36 46 L34 103 Q34 110 41 110 L45 110 Q51 110 51 103 L50 50 Q43 54 36 46 Z" fill="url(#ebStem)" />
      <path d="M84 46 L86 103 Q86 110 79 110 L75 110 Q69 110 69 103 L70 50 Q77 54 84 46 Z" fill="url(#ebStem)" />
      <rect x="34" y="104" width="17" height="6" rx="3" fill="url(#ebMetal)" />
      <rect x="69" y="104" width="17" height="6" rx="3" fill="url(#ebMetal)" />
      <path d="M13 38 Q11 12 38 8 Q62 9 58 34 Q55 53 38 56 Q17 57 13 38 Z" fill="url(#ebBody)" />
      <path d="M107 38 Q109 12 82 8 Q58 9 62 34 Q65 53 82 56 Q103 57 107 38 Z" fill="url(#ebBody)" />
      <path d="M13 38 Q11 12 38 8 Q62 9 58 34 Q55 53 38 56 Q17 57 13 38 Z" fill="none" stroke={deep} strokeWidth="1.2" opacity="0.55" />
      <path d="M107 38 Q109 12 82 8 Q58 9 62 34 Q65 53 82 56 Q103 57 107 38 Z" fill="none" stroke={deep} strokeWidth="1.2" opacity="0.55" />
      {/* Pattern on the hard AirPods head + stem; grille/sensor stay clean */}
      {hasPat && <g fill={sndPat} opacity="0.85">
        <path d="M36 46 L34 103 Q34 110 41 110 L45 110 Q51 110 51 103 L50 50 Q43 54 36 46 Z" />
        <path d="M84 46 L86 103 Q86 110 79 110 L75 110 Q69 110 69 103 L70 50 Q77 54 84 46 Z" />
        <path d="M13 38 Q11 12 38 8 Q62 9 58 34 Q55 53 38 56 Q17 57 13 38 Z" />
        <path d="M107 38 Q109 12 82 8 Q58 9 62 34 Q65 53 82 56 Q103 57 107 38 Z" />
      </g>}
      <ellipse cx="45" cy="31" rx="8" ry="12.5" fill="url(#ebGrille)" transform="rotate(-16 45 31)" />
      <ellipse cx="45" cy="31" rx="8" ry="12.5" fill="url(#ebDots)" transform="rotate(-16 45 31)" />
      <ellipse cx="75" cy="31" rx="8" ry="12.5" fill="url(#ebGrille)" transform="rotate(16 75 31)" />
      <ellipse cx="75" cy="31" rx="8" ry="12.5" fill="url(#ebDots)" transform="rotate(16 75 31)" />
      <circle cx="25" cy="38" r="3.2" fill="#111827" /><circle cx="24" cy="37" r="1" fill="#6b7280" />
      <circle cx="95" cy="38" r="3.2" fill="#111827" /><circle cx="94" cy="37" r="1" fill="#6b7280" />
      <ellipse cx="28" cy="20" rx="10" ry="5" fill="#fff" opacity="0.75" transform="rotate(-24 28 20)" filter="url(#ebBlur)" />
      <ellipse cx="92" cy="20" rx="10" ry="5" fill="#fff" opacity="0.75" transform="rotate(24 92 20)" filter="url(#ebBlur)" />
      <path d="M39 58 L38 101" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.55" filter="url(#ebBlur)" />
      <path d="M81 58 L82 101" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.55" filter="url(#ebBlur)" />
      <text x="79" y="92" textAnchor="middle" fontSize="10" fontWeight="600" fill={detail} opacity="0.75">R</text>
    </svg>
  ) : design === 'sport' ? (
    <svg viewBox="0 0 120 120" className="w-20 h-20 sm:w-24 sm:h-24" role="img" aria-label={label} style={{ filter: '(0 10px 10px rgba(0,0,0,.45))' }}>
      <defs>
        <radialGradient id="spBody" cx="0.3" cy="0.22" r="0.98"><stop offset="0%" stopColor={hi} /><stop offset="30%" stopColor={light} /><stop offset="66%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></radialGradient>
        <radialGradient id="spFace" cx="0.36" cy="0.28" r="0.9"><stop offset="0%" stopColor={light} /><stop offset="58%" stopColor={shade} /><stop offset="100%" stopColor={darker} /></radialGradient>
        <linearGradient id="spHook" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={light} /><stop offset="45%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="spBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#bfdbfe" /><stop offset="38%" stopColor="#3b82c4" /><stop offset="100%" stopColor="#123a5e" /></linearGradient>
        {sndPatDef}
        <filter id="spBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      <path d="M38 57 Q14 52 15 28 Q16 7 38 7 Q57 8 55 30" fill="none" stroke={darker} strokeWidth="11" strokeLinecap="round" />
      <path d="M38 57 Q14 52 15 28 Q16 7 38 7 Q57 8 55 30" fill="none" stroke="url(#spHook)" strokeWidth="8.6" strokeLinecap="round" />
      <path d="M82 66 Q106 61 105 37 Q104 16 82 16 Q63 17 65 39" fill="none" stroke={darker} strokeWidth="11" strokeLinecap="round" />
      <path d="M82 66 Q106 61 105 37 Q104 16 82 16 Q63 17 65 39" fill="none" stroke="url(#spHook)" strokeWidth="8.6" strokeLinecap="round" />
      {/* Pattern on the hard ear hooks (Powerbeats style); silicone tips stay clean */}
      {hasPat && <g fill="none" stroke={sndPat} strokeWidth="8.6" strokeLinecap="round" opacity="0.85">
        <path d="M38 57 Q14 52 15 28 Q16 7 38 7 Q57 8 55 30" />
        <path d="M82 66 Q106 61 105 37 Q104 16 82 16 Q63 17 65 39" />
      </g>}
      <path d="M20 34 Q20 13 38 11" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.4" filter="url(#spBlur)" />
      <path d="M100 43 Q100 22 82 20" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.4" filter="url(#spBlur)" />
      <rect x="44" y="44" width="11" height="15" rx="3" fill="url(#spBlue)" transform="rotate(38 49.5 51.5)" />
      <rect x="65" y="53" width="11" height="15" rx="3" fill="url(#spBlue)" transform="rotate(-38 70.5 60.5)" />
      <ellipse cx="61" cy="68" rx="7" ry="10" fill={darker} transform="rotate(38 61 68)" />
      <ellipse cx="61" cy="68" rx="4" ry="7" fill={shade} transform="rotate(38 61 68)" />
      <ellipse cx="104" cy="90" rx="7" ry="10" fill={darker} transform="rotate(-38 104 90)" />
      <ellipse cx="104" cy="90" rx="4" ry="7" fill={shade} transform="rotate(-38 104 90)" />
      <circle cx="38" cy="76" r="25" fill="url(#spBody)" />
      <circle cx="82" cy="85" r="25" fill="url(#spBody)" />
      <circle cx="38" cy="76" r="25" fill="none" stroke={darker} strokeWidth="1.4" opacity="0.8" />
      <circle cx="82" cy="85" r="25" fill="none" stroke={darker} strokeWidth="1.4" opacity="0.8" />
      <circle cx="38" cy="76" r="17.5" fill="url(#spFace)" />
      <circle cx="82" cy="85" r="17.5" fill="url(#spFace)" />
      {/* Pattern on the hard disc + faceplate itself */}
      {hasPat && <g fill={sndPat} opacity="0.85">
        <circle cx="38" cy="76" r="25" /><circle cx="82" cy="85" r="25" />
      </g>}
      <path d="M31 84 Q31 70 42 66 M39 88 Q39 74 50 70" fill="none" stroke="#7cc0f2" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M75 93 Q75 79 86 75 M83 97 Q83 83 94 79" fill="none" stroke="#7cc0f2" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="53" cy="68" r="1.5" fill={darker} /><circle cx="56" cy="72" r="1.5" fill={darker} /><circle cx="58" cy="76" r="1.5" fill={darker} />
      <circle cx="97" cy="77" r="1.5" fill={darker} /><circle cx="100" cy="81" r="1.5" fill={darker} /><circle cx="102" cy="85" r="1.5" fill={darker} />
      <ellipse cx="28" cy="62" rx="10" ry="5" fill="#fff" opacity="0.42" transform="rotate(-28 28 62)" filter="url(#spBlur)" />
      <ellipse cx="72" cy="71" rx="10" ry="5" fill="#fff" opacity="0.42" transform="rotate(-28 72 71)" filter="url(#spBlur)" />
    </svg>
  ) : design === 'speaker' ? (
    // Reference: long pill Bluetooth speaker, front mesh face wrapped by a
    // blue-to-green LED ring, buttons along the top, cord loop on the end.
    // No brand logo (blank centre plate).
    <svg viewBox="0 0 164 100" className="w-28 h-[68px] sm:w-36 sm:h-[88px]" role="img" aria-label={label}>
      <defs>
        <linearGradient id="skBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={light} /><stop offset="30%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="skSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={shade} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="skLed" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2563eb" /><stop offset="38%" stopColor="#06b6d4" /><stop offset="72%" stopColor="#22d3ee" /><stop offset="100%" stopColor="#4ade80" /></linearGradient>
        <radialGradient id="skFace" cx="0.42" cy="0.4" r="0.9"><stop offset="0%" stopColor={shade} /><stop offset="65%" stopColor={darker} /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <pattern id="skMesh" width="3.4" height="3.4" patternUnits="userSpaceOnUse"><circle cx="1.7" cy="1.7" r="0.72" fill="#000" opacity="0.55" /><circle cx="0.6" cy="0.6" r="0.35" fill="#fff" opacity="0.2" /></pattern>
        <clipPath id="skClip"><rect x="8" y="24" width="124" height="62" rx="31" /></clipPath>
        {sndPatDef}
        <filter id="skBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.8" /></filter>
      </defs>
      {/* cord loop on the right end */}
      <path d="M138 58 Q160 52 158 70 Q156 86 137 78" fill="none" stroke={darker} strokeWidth="5" strokeLinecap="round" />
      <path d="M138 58 Q160 52 158 70 Q156 86 137 78" fill="none" stroke={shade} strokeWidth="2.6" strokeLinecap="round" strokeDasharray="2.4 1.8" />
      {/* right end depth + top surface with buttons */}
      <path d="M104 24 Q132 14 140 34 Q146 55 140 74 Q134 88 116 86 L104 86 Z" fill="url(#skSide)" />
      {hasPat && <path d="M104 24 Q132 14 140 34 Q146 55 140 74 Q134 88 116 86 L104 86 Z" fill={sndPat} opacity="0.7" />}
      <path d="M24 27 Q58 10 112 16 Q136 19 139 33 Q140 42 124 41 L38 38 Q20 37 24 27 Z" fill={shade} />
      <path d="M24 27 Q58 10 112 16 Q136 19 139 33 Q140 42 124 41 L38 38 Q20 37 24 27 Z" fill="none" stroke={darker} strokeWidth="1.2" opacity="0.7" />
      {/* front pill face */}
      <rect x="8" y="24" width="124" height="62" rx="31" fill="url(#skBody)" />
      <g clipPath="url(#skClip)">
        <rect x="14" y="29" width="112" height="52" rx="26" fill="url(#skFace)" />
        {hasPat && <rect x="14" y="29" width="112" height="52" rx="26" fill={sndPat} opacity="0.55" />}
        <rect x="14" y="29" width="112" height="52" rx="26" fill="url(#skMesh)" />
        <ellipse cx="66" cy="34" rx="48" ry="7" fill="#fff" opacity="0.16" filter="url(#skBlur)" />
        <ellipse cx="66" cy="80" rx="50" ry="8" fill="#000" opacity="0.45" filter="url(#skBlur)" />
      </g>
      <rect x="11.5" y="27.5" width="117" height="55" rx="27.5" fill="none" stroke="url(#skLed)" strokeWidth="4.6" />
      <rect x="11.5" y="27.5" width="117" height="55" rx="27.5" fill="none" stroke="#fff" strokeWidth="1" opacity="0.45" />
      {/* blank centre plate (no brand) */}
      <rect x="56" y="50" width="28" height="11" rx="2" fill="#0b0d10" stroke="#ffffff33" strokeWidth="0.8" />
      {/* top buttons: power, +, play, -, mode, light */}
      <g fill={darker} stroke="#ffffff2e" strokeWidth="0.7">
        <ellipse cx="42" cy="24" rx="7" ry="3.6" /><ellipse cx="60" cy="21.5" rx="7" ry="3.6" />
        <ellipse cx="78" cy="20.5" rx="7" ry="3.6" /><ellipse cx="96" cy="21" rx="7" ry="3.6" />
        <ellipse cx="112" cy="23" rx="6.4" ry="3.3" /><ellipse cx="126" cy="26" rx="6" ry="3.1" />
      </g>
      <g stroke={pale} strokeWidth="1.25" strokeLinecap="round" fill="none">
        <path d="M39.8 23.4 Q42 26 44.2 23.4 M42 20.8 L42 23.4" />
        <path d="M57.8 21.5 L62.2 21.5 M60 19.8 L60 23.2" />
        <path d="M93.8 21 L98.2 21" />
      </g>
      <path d="M76 18.8 L81 20.5 L76 22.2 Z" fill={pale} />
      <path d="M109.5 24.2 L112 21.8 L114.5 24.2 M110.4 24.2 L110.4 25.4 L113.6 25.4 L113.6 24.2" fill="none" stroke={pale} strokeWidth="1" />
      <circle cx="126" cy="26" r="1.5" fill="none" stroke={pale} strokeWidth="1" />
      <rect x="34" y="85" width="12" height="4" rx="2" fill={darker} />
      <rect x="96" y="85" width="12" height="4" rx="2" fill={darker} />
    </svg>
  ) : design === 'studio' ? (
    // Reference: studio monitor — boxy cabinet, top face + side depth,
    // recessed tweeter waveguide above a big woofer. No brand text.
    <svg viewBox="0 0 112 132" className="w-[72px] h-[86px] sm:w-[88px] sm:h-[104px]" role="img" aria-label={label}>
      <defs>
        <linearGradient id="stFront" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={light} /><stop offset="45%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="stSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={shade} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <radialGradient id="stCone" cx="0.42" cy="0.38" r="0.88"><stop offset="0%" stopColor={light} /><stop offset="48%" stopColor={shade} /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <radialGradient id="stDust" cx="0.38" cy="0.32" r="0.9"><stop offset="0%" stopColor={pale} /><stop offset="55%" stopColor={shade} /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <pattern id="stMesh" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r="0.62" fill="#000" opacity="0.5" /><circle cx="0.6" cy="0.6" r="0.3" fill="#fff" opacity="0.18" /></pattern>
        {sndPatDef}
        <filter id="stBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      <path d="M18 22 L42 8 L98 8 L76 22 Z" fill={shade} />
      {hasPat && <path d="M18 22 L42 8 L98 8 L76 22 Z" fill={sndPat} opacity="0.7" />}
      <path d="M76 22 L98 8 L98 108 L76 124 Z" fill="url(#stSide)" />
      {hasPat && <path d="M76 22 L98 8 L98 108 L76 124 Z" fill={sndPat} opacity="0.7" />}
      <rect x="16" y="20" width="62" height="106" rx="5" fill="url(#stFront)" stroke={darker} strokeWidth="1.4" />
      {hasPat && <rect x="16" y="20" width="62" height="106" rx="5" fill={sndPat} opacity="0.45" />}
      <path d="M23 30 L71 30 L71 116 Q58 104 47 104 Q34 104 23 116 Z" fill={darker} opacity="0.88" />
      <path d="M23 30 L71 30 L71 116 Q58 104 47 104 Q34 104 23 116 Z" fill="none" stroke="#ffffff22" strokeWidth="1" />
      {/* tweeter waveguide */}
      <path d="M30 38 Q47 31 64 38 Q60 55 47 57 Q34 55 30 38 Z" fill={shade} />
      <circle cx="47" cy="45" r="7.5" fill="url(#stCone)" stroke="#000" strokeWidth="1" />
      <circle cx="47" cy="45" r="3.6" fill="url(#stDust)" />
      <ellipse cx="44.5" cy="42.5" rx="2.4" ry="1.4" fill="#fff" opacity="0.55" filter="url(#stBlur)" />
      <circle cx="47" cy="62" r="1.3" fill="#4ade80" />
      {/* woofer */}
      <circle cx="47" cy="90" r="21" fill="#05070a" />
      <circle cx="47" cy="90" r="18.5" fill="url(#stCone)" />
      <circle cx="47" cy="90" r="18.5" fill="url(#stMesh)" />
      <circle cx="47" cy="90" r="9" fill="url(#stDust)" />
      <path d="M32 78 Q47 70 62 78" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.3" filter="url(#stBlur)" />
      <rect x="36" y="118" width="22" height="4" rx="1.5" fill="#000" opacity="0.45" />
    </svg>
  ) : design === 'party' ? (
    // Reference: tall party speaker — carry handle, front mesh, two big
    // woofers with rainbow LED rings, side depth + side buttons. No brand.
    <svg viewBox="0 0 112 142" className="w-[72px] h-[92px] sm:w-[88px] sm:h-[112px]" role="img" aria-label={label}>
      <defs>
        <linearGradient id="ptFront" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={light} /><stop offset="42%" stopColor={colour} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="ptSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={shade} /><stop offset="100%" stopColor={darker} /></linearGradient>
        <linearGradient id="ptLed" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#4ade80" /><stop offset="38%" stopColor="#22d3ee" /><stop offset="72%" stopColor="#2563eb" /><stop offset="100%" stopColor="#a855f7" /></linearGradient>
        <radialGradient id="ptCone" cx="0.42" cy="0.38" r="0.88"><stop offset="0%" stopColor={shade} /><stop offset="60%" stopColor={darker} /><stop offset="100%" stopColor="#05070a" /></radialGradient>
        <pattern id="ptMesh" width="3.4" height="3.4" patternUnits="userSpaceOnUse"><circle cx="1.7" cy="1.7" r="0.7" fill="#000" opacity="0.55" /><circle cx="0.6" cy="0.6" r="0.34" fill="#fff" opacity="0.18" /></pattern>
        <clipPath id="ptClip"><rect x="18" y="30" width="58" height="104" rx="10" /></clipPath>
        {sndPatDef}
        <filter id="ptBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      {/* carry handle */}
      <path d="M28 34 Q30 8 58 7 Q88 8 90 34" fill="none" stroke={darker} strokeWidth="9" strokeLinecap="round" />
      <path d="M28 34 Q30 8 58 7 Q88 8 90 34" fill="none" stroke={shade} strokeWidth="6" strokeLinecap="round" />
      {hasPat && <path d="M28 34 Q30 8 58 7 Q88 8 90 34" fill="none" stroke={sndPat} strokeWidth="6" strokeLinecap="round" opacity="0.8" />}
      {/* side depth */}
      <path d="M76 34 L96 25 L96 124 L76 134 Z" fill="url(#ptSide)" />
      {hasPat && <path d="M76 34 L96 25 L96 124 L76 134 Z" fill={sndPat} opacity="0.7" />}
      <rect x="84" y="48" width="6" height="16" rx="2" fill={darker} stroke="#ffffff2e" strokeWidth="0.7" />
      <rect x="84" y="96" width="6" height="16" rx="2" fill={darker} stroke="#ffffff2e" strokeWidth="0.7" />
      <circle cx="90" cy="34" r="4" fill={darker} stroke="#ffffff33" strokeWidth="0.8" />
      {/* front cabinet */}
      <rect x="18" y="30" width="58" height="104" rx="10" fill="url(#ptFront)" stroke={darker} strokeWidth="1.4" />
      <g clipPath="url(#ptClip)">
        {hasPat && <rect x="18" y="30" width="58" height="104" fill={sndPat} opacity="0.5" />}
        <rect x="18" y="30" width="58" height="104" fill="url(#ptMesh)" />
        <ellipse cx="47" cy="38" rx="24" ry="6" fill="#fff" opacity="0.14" filter="url(#ptBlur)" />
        <ellipse cx="47" cy="128" rx="25" ry="7" fill="#000" opacity="0.45" filter="url(#ptBlur)" />
      </g>
      {[58, 106].map((cy) => (
        <g key={cy}>
          <circle cx="47" cy={cy} r="20" fill="#05070a" />
          <circle cx="47" cy={cy} r="18.6" fill="none" stroke="url(#ptLed)" strokeWidth="3.6" />
          <circle cx="47" cy={cy} r="15.5" fill="url(#ptCone)" />
          <circle cx="47" cy={cy} r="15.5" fill="url(#ptMesh)" />
          <circle cx="47" cy={cy} r="7" fill={darker} />
          <ellipse cx="42" cy={cy - 5} rx="4.5" ry="2.4" fill="#fff" opacity="0.28" filter="url(#ptBlur)" />
        </g>
      ))}
      {/* blank centre plate (no brand) */}
      <rect x="36" y="79" width="22" height="8" rx="1.6" fill="#0b0d10" stroke="#ffffff33" strokeWidth="0.8" />
      <rect x="26" y="133" width="10" height="4" rx="2" fill={darker} />
      <rect x="58" y="133" width="10" height="4" rx="2" fill={darker} />
    </svg>
  ) : (
    <svg viewBox="0 0 120 120" className="w-20 h-20 sm:w-24 sm:h-24" role="img" aria-label={label} style={{ filter: '(0 10px 10px rgba(0,0,0,.4))' }}>
      <defs>
        <radialGradient id="wdBody" cx="0.3" cy="0.2" r="1"><stop offset="0%" stopColor="#ffffff" /><stop offset="40%" stopColor={hi} /><stop offset="74%" stopColor={colour} /><stop offset="100%" stopColor={deep} /></radialGradient>
        <linearGradient id="wdPill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={hi} /><stop offset="55%" stopColor={colour} /><stop offset="100%" stopColor={shade} /></linearGradient>
        <linearGradient id="wdMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f3f4f6" /><stop offset="45%" stopColor="#9ca3af" /><stop offset="100%" stopColor="#374151" /></linearGradient>
        {sndPatDef}
        <filter id="wdBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.5" /></filter>
      </defs>
      {[
        'M28 82 Q10 48 34 28 Q62 6 88 24 Q108 40 92 60 Q74 80 48 70 Q26 61 34 42 Q42 24 66 28 Q88 32 84 50',
        'M92 82 Q108 52 88 34 Q66 15 42 26 Q18 38 28 58 Q38 76 62 70',
        'M70 58 Q58 72 44 74',
      ].map((d, i) => (
        <g key={i} fill="none" strokeLinecap="round">
          <path d={d} stroke="#000" strokeWidth="4.6" opacity="0.22" transform="translate(1.4 2)" />
          <path d={d} stroke={shade} strokeWidth="4.2" />
          <path d={d} stroke={colour} strokeWidth="3.1" />
          {hasPat && <path d={d} stroke={sndPat} strokeWidth="3.1" opacity="0.85" />}
          <path d={d} stroke="#fff" strokeWidth="1" opacity="0.65" transform="translate(-0.8 -0.9)" />
        </g>
      ))}
      <rect x="70" y="12" width="36" height="10" rx="5" fill="url(#wdPill)" stroke={deep} strokeWidth="1" opacity="0.98" transform="rotate(16 88 17)" />
      {hasPat && <rect x="70" y="12" width="36" height="10" rx="5" fill={sndPat} opacity="0.85" transform="rotate(16 88 17)" />}
      <path d="M76 17.5 L82 19.2" stroke={detail} strokeWidth="1.6" strokeLinecap="round" />
      <text x="96" y="25" fontSize="9" fill={detail}>+</text>
      <path d="M28 82 L26 94 M92 82 L94 94" stroke={shade} strokeWidth="6" strokeLinecap="round" />
      <path d="M28 82 L26 94 M92 82 L94 94" stroke={colour} strokeWidth="4.4" strokeLinecap="round" />
      <path d="M15 101 Q15 90 27 89 Q39 90 38 102 Q37 113 26 113 Q16 112 15 101 Z" fill="url(#wdBody)" stroke={deep} strokeWidth="1.1" />
      <path d="M105 101 Q105 90 93 89 Q81 90 82 102 Q83 113 94 113 Q104 112 105 101 Z" fill="url(#wdBody)" stroke={deep} strokeWidth="1.1" />
      {/* Pattern on the hard wired bud shells; speaker holes stay clean */}
      {hasPat && <g fill={sndPat} opacity="0.85">
        <path d="M15 101 Q15 90 27 89 Q39 90 38 102 Q37 113 26 113 Q16 112 15 101 Z" />
        <path d="M105 101 Q105 90 93 89 Q81 90 82 102 Q83 113 94 113 Q104 112 105 101 Z" />
      </g>}
      <ellipse cx="29" cy="101" rx="3.4" ry="5.6" fill="#111827" />
      <ellipse cx="91" cy="101" rx="3.4" ry="5.6" fill="#111827" />
      <ellipse cx="21" cy="95" rx="5.5" ry="2.8" fill="#fff" opacity="0.8" transform="rotate(-24 21 95)" filter="url(#wdBlur)" />
      <ellipse cx="99" cy="95" rx="5.5" ry="2.8" fill="#fff" opacity="0.8" transform="rotate(24 99 95)" filter="url(#wdBlur)" />
      <rect x="42" y="70" width="21" height="9" rx="4" fill="url(#wdPill)" stroke={deep} strokeWidth="1" transform="rotate(-7 52 74)" />
      <path d="M42 75 L27 77" stroke="url(#wdMetal)" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M35 73.6 L35 78.4 M30.5 74.2 L30.5 78.6" stroke="#1f2937" strokeWidth="1.5" />
      <circle cx="26" cy="77" r="2.4" fill="url(#wdMetal)" />
    </svg>
  );

  // Pattern lives inside the SVG on the hard parts (see SoundPatternDef);
  // no overlay in the space around the object.
  const icon = iconArt;
  return (
   <>
    <div data-info-label={t('component.sound.tooltip')} className="room-widget group absolute cursor-move z-30 select-none" onMouseLeave={holdControlsAfterHover}
      style={{ left: state.position.x, top: state.position.y, transform: `scale(${state.scale * (isDragging ? 1.05 : 1)})`, transformOrigin: 'top left', touchAction: 'none' }}
      onMouseDown={onMouseDown}
      onTouchStart={(e) => { revealControls(e.currentTarget as HTMLElement); onTouchStart(e); }} onClick={onOpen}>
     <div className="relative" style={{ transform: `rotate(${state.rotation}deg)`, transformOrigin: 'center center' }}>
      <button type="button" aria-label={t(`sound.design.${nextDesign}`)} className={`${btn} -top-2 -left-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); cycleDesign(); }}>
        <Layers className="w-3 h-3" />
      </button>
      <button type="button" aria-label={t('widget.settings')} className={`${btn} -top-2 -right-2`}
        onMouseDown={stop} onTouchStart={touchStop} onClick={(e) => { stop(e); blurIfMouse(e); setShowSettings(true); }}>
        <SlidersHorizontal className="w-3 h-3" />
      </button>
      <PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>
      <PerspectiveHandle persp={persp} btn={btn} />
      <ResizeHandle onMouseDown={onResizeMouseDown} onTouchStart={onResizeTouchStart} />
     </div>
    </div>
    <WidgetSettingsDialog open={showSettings} onOpenChange={setShowSettings}
      example={<PerspectiveWrap persp={persp}>{icon}</PerspectiveWrap>}
      caption={`${t(`sound.design.${design}`)}\n${t(`widget.pattern.${pattern}`)}${persp.pov !== 'above' ? `\n${t(`mat.pov.${persp.pov}`)} · ${persp.depth}%` : ''}`}
      preset={{ iconId: 'sound', roomId, applyStyle, getStyle: () => ({ design, colour, custom, pattern, patternColour, __persp: persp.saved }) }}
      sections={[
        { kind: 'patterns', children: (
          <PatternOptions value={pattern} baseColour={colour} patternColour={patternColour} allowed={soundPatternsFree ? undefined : ['none']} onPick={pickPattern} />
        ) },
        { kind: 'colors', children: (
          <div className="space-y-5">
            <ColourSwatches label={t('sound.colour')} value={colour} allowed={soundPatternsFree ? undefined : (c) => ['#ffffff', '#f5f5f4', '#f2f2f2'].includes(c.toLowerCase())} onPick={pickColour} />
            <ColourSwatches label={t('mat.colour.pattern')} value={patternColour} allowed={soundPatternsFree ? undefined : () => false} onPick={pickPatternColour} />
          </div>
        ) },
        { kind: 'styles', children: (
          <div className="space-y-5">
            <StyleOptions options={SOUND_CYCLE.map(d => ({
              id: d, label: t(`sound.design.${d}`), selected: design === d, onPick: () => pickDesign(d),
              locked: !soundStylesFree && !SOUND_FREE.includes(d),
            }))} />
            <PerspectiveControls persp={persp} idPrefix="sound" />
          </div>
        ) },
      ]} />
   </>
  );
};

interface InteractiveComponentsProps {
  roomId: string;
  /** Scene pan offset: widget positions are stored scene-relative
   *  (their placed/spawn anchor), displayed at position + pan so they
   *  follow the room when it is drag-panned. */
  pan?: Position;
}

// Room widget icons live in a row along the BOTTOM of the room, next to
// each other — the settings toolbar stays at the top, so the two never
// overlap. Phones get two rows of four so each icon stays big; larger
// screens get one row of eight. Extra (toggled-on) books stack in rows
// directly above the main row(s). Sizes are the widgets' typical
// intrinsic box (mobile / sm-and-up); scale fits each icon into its
// slot, boosted on small screens, and icons are bottom-aligned per row.
const BOTTOM_WIDGETS: { id: string; w: [number, number]; h: [number, number] }[] = [
  { id: 'clock', w: [110, 140], h: [76, 100] },
  { id: 'calendar', w: [56, 80], h: [68, 96] },
  { id: 'prayerMat', w: [44, 64], h: [88, 128] },
  { id: 'quran', w: [56, 80], h: [68, 96] },
  { id: 'bukhariBook', w: [56, 80], h: [68, 96] },
  { id: 'muslimBook', w: [56, 80], h: [68, 96] },
  { id: 'soundControls', w: [80, 96], h: [80, 96] },
  { id: 'dhikr', w: [112, 144], h: [94, 120] },
];

const bottomWidgetLayout = (viewW: number, viewH: number, extraCount: number) => {
  const small = viewW < 640;
  const sizeIdx = small ? 0 : 1;
  const cols = small ? 4 : BOTTOM_WIDGETS.length;
  const marginX = small ? 8 : 16;
  const slotW = (viewW - marginX * 2) / cols;
  const scaleCap = small ? 1.25 : 1;
  const gapY = small ? 10 : 14;
  const bottomMargin = 14;

  const placed = BOTTOM_WIDGETS.map((wd) => {
    const w = wd.w[sizeIdx], h = wd.h[sizeIdx];
    const scale = Math.min(scaleCap, (slotW - 6) / w);
    return { id: wd.id, w, h, scale };
  });
  const rows = Math.ceil(placed.length / cols);
  const rowHeights = Array.from({ length: rows }, (_, r) =>
    Math.max(...placed.slice(r * cols, (r + 1) * cols).map(p => p.h * p.scale)));
  // Bottom edge of each row, counting up from the room's bottom edge.
  const rowBottoms: number[] = [];
  let cursor = viewH - bottomMargin;
  for (let r = rows - 1; r >= 0; r--) {
    rowBottoms[r] = cursor;
    cursor -= rowHeights[r] + gapY;
  }
  const main: Record<string, { position: Position; scale: number }> = {};
  placed.forEach((p, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    main[p.id] = {
      position: {
        x: marginX + col * slotW + (slotW - p.w * p.scale) / 2,
        y: rowBottoms[row] - p.h * p.scale,
      },
      scale: p.scale,
    };
  });

  // Extra books: same slots, rows stacked above the main row(s).
  const bookW = small ? 56 : 80, bookH = small ? 68 : 96;
  const extraScale = Math.min(scaleCap, (slotW - 6) / bookW);
  const extraRowH = bookH * extraScale;
  const extraTop = cursor; // bottom edge available above the main rows
  const extra = Array.from({ length: extraCount }, (_, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    return {
      position: {
        x: marginX + col * slotW + (slotW - bookW * extraScale) / 2,
        y: extraTop - (row + 1) * extraRowH - row * gapY,
      },
      scale: extraScale,
    };
  });
  return { main, extra };
};

const loadComponentState = (key: string, fallback: ComponentState): ComponentState => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    const x = v?.position?.x, y = v?.position?.y;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) return fallback;
    return { position: { x, y }, visible: typeof v.visible === 'boolean' ? v.visible : fallback.visible, scale: clampScale(v.scale), rotation: normalizeRotation(v.rotation) };
  } catch { return fallback; }
};

export const InteractiveComponents = ({ roomId, pan = { x: 0, y: 0 } }: InteractiveComponentsProps) => {
  const panRef = useRef(pan);
  panRef.current = pan;
  // Icons follow screen size (e.g. fullscreen): stored positions/scales are
  // in mount-viewport coordinates; display scales them proportionally to
  // the current viewport, so placement + size track the room and saved
  // values are never corrupted by a temporary fullscreen size.
  const baseSizeRef = useRef({ w: window.innerWidth, h: window.innerHeight });
  const [viewRatio, setViewRatio] = useState({ x: 1, y: 1 });
  const viewRatioRef = useRef(viewRatio);
  viewRatioRef.current = viewRatio;
  useEffect(() => {
    const update = () => setViewRatio({
      x: window.innerWidth / baseSizeRef.current.w,
      y: window.innerHeight / baseSizeRef.current.h,
    });
    window.addEventListener('resize', update);
    document.addEventListener('fullscreenchange', update);
    return () => {
      window.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', update);
    };
  }, []);
  const viewScale = Math.min(2, Math.max(0.5, Math.sqrt(viewRatio.x * viewRatio.y)));
  const disp = (st: ComponentState): ComponentState => ({
    ...st,
    position: { x: st.position.x * viewRatio.x + pan.x, y: st.position.y * viewRatio.y + pan.y },
    scale: st.scale * viewScale,
  });
  const { t, language } = useTranslation();
  const quranAudio = useQuranAudio();
  const [dragState, setDragState] = useState<string | null>(null);
  const dragStateRef = useRef<string | null>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const dragStartPos = useRef<Position>({ x: 0, y: 0 });
  const dragOffsetRef = useRef<Position>({ x: 0, y: 0 });
  const [showPrayerTimes, setShowPrayerTimes] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showQuran, setShowQuran] = useState(false);
  const [showBukhariHadith, setShowBukhariHadith] = useState(false);
  const [showMuslimHadith, setShowMuslimHadith] = useState(false);
  const [openHadithBook, setOpenHadithBook] = useState<HadithBookId | null>(null);
  const [showSoundControls, setShowSoundControls] = useState(false);
  const [showDhikr, setShowDhikr] = useState(false);

  // Component states with room-specific storage keys

  // Bottom-row layout (see bottomWidgetLayout): icons along the bottom,
  // settings toolbar at the top. One-time migration per room moves
  // previously saved top-of-room positions into the bottom row
  // (visibility kept; scale/rotation reset to the row layout so icons
  // sit next to each other without overlapping). After that, wherever
  // the visitor drags/pinches an icon is saved as before.
  const layoutRef = useRef(bottomWidgetLayout(window.innerWidth, window.innerHeight,
    HADITH_BOOKS.filter(b => b.id !== 'bukhari' && b.id !== 'muslim').length));
  const migrateRef = useRef(!localStorage.getItem(`widget-layout-bottom-v1-${roomId}`));
  useEffect(() => {
    try { localStorage.setItem(`widget-layout-bottom-v1-${roomId}`, '1'); } catch { /* ignore */ }
  }, [roomId]);
  const initialWidgetState = (id: string): ComponentState => {
    const spot = layoutRef.current.main[id];
    const saved = loadComponentState(`${id}-${roomId}`, {
      position: spot.position, visible: true, scale: spot.scale, rotation: 0,
    });
    return migrateRef.current
      ? { ...saved, position: spot.position, scale: spot.scale, rotation: 0 }
      : saved;
  };

  const [clock, setClock] = useState<ComponentState>(() => initialWidgetState('clock'));
  const [calendar, setCalendar] = useState<ComponentState>(() => initialWidgetState('calendar'));
  const [prayerMat, setPrayerMat] = useState<ComponentState>(() => initialWidgetState('prayerMat'));
  const [quran, setQuran] = useState<ComponentState>(() => initialWidgetState('quran'));
  const [bukhariBook, setBukhariBook] = useState<ComponentState>(() => initialWidgetState('bukhariBook'));
  const [muslimBook, setMuslimBook] = useState<ComponentState>(() => initialWidgetState('muslimBook'));
  const [soundControls, setSoundControls] = useState<ComponentState>(() => initialWidgetState('soundControls'));
  const [dhikr, setDhikr] = useState<ComponentState>(() => initialWidgetState('dhikr'));

  // All other books: hidden until selected in the books menu (default off);
  // when turned on they appear in rows just above the main bottom row.
  const EXTRA_BOOKS = HADITH_BOOKS.filter(b => b.id !== 'bukhari' && b.id !== 'muslim')
    .map((b, i) => ({ id: b.id, widgetId: b.widgetId, name: b.coverName, colour: b.colour, spot: layoutRef.current.extra[i] }));
  const [extraBooks, setExtraBooks] = useState<Record<string, ComponentState>>(() =>
    Object.fromEntries(EXTRA_BOOKS.map(b => {
      const saved = loadComponentState(`${b.widgetId}-${roomId}`, {
        position: b.spot.position, visible: false, scale: b.spot.scale, rotation: 0,
      });
      return [b.widgetId, migrateRef.current
        ? { ...saved, position: b.spot.position, scale: b.spot.scale, rotation: 0 }
        : saved];
    })));
  const extraBooksRef = useRef(extraBooks);
  extraBooksRef.current = extraBooks;
  const setExtraBook = (widgetId: string) =>
    (updater: React.SetStateAction<ComponentState>) =>
      setExtraBooks(prev => ({ ...prev, [widgetId]: typeof updater === 'function' ? (updater as (p: ComponentState) => ComponentState)(prev[widgetId]) : updater }));

  // Keep a ref to all positions for stable saveAllPositions
  const positionsRef = useRef({ clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls, dhikr });
  positionsRef.current = { clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls, dhikr };

  // Save to localStorage only on mouseUp (end of drag) — stable callback
  const saveAllPositions = useCallback(() => {
    const p = positionsRef.current;
    localStorage.setItem(`clock-${roomId}`, JSON.stringify(p.clock));
    localStorage.setItem(`calendar-${roomId}`, JSON.stringify(p.calendar));
    localStorage.setItem(`prayerMat-${roomId}`, JSON.stringify(p.prayerMat));
    localStorage.setItem(`quran-${roomId}`, JSON.stringify(p.quran));
    localStorage.setItem(`bukhariBook-${roomId}`, JSON.stringify(p.bukhariBook));
    localStorage.setItem(`muslimBook-${roomId}`, JSON.stringify(p.muslimBook));
    localStorage.setItem(`soundControls-${roomId}`, JSON.stringify(p.soundControls));
    localStorage.setItem(`dhikr-${roomId}`, JSON.stringify(p.dhikr));
    for (const [id, st] of Object.entries(extraBooksRef.current)) {
      localStorage.setItem(`${id}-${roomId}`, JSON.stringify(st));
    }
  }, [roomId]);

  // Persist every adjustment (drag or visibility) for THIS room only,
  // so it survives leaving, choosing another room, and refreshing.
  useEffect(() => { saveAllPositions(); },
    [clock, calendar, prayerMat, quran, bukhariBook, muslimBook, soundControls, dhikr, extraBooks, saveAllPositions]);

  const handleMouseDown = (e: React.MouseEvent, componentId: string, currentPosition: Position) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    setHasDragged(false);
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    setDragState(componentId);
    e.preventDefault();
  };

  // Two-finger pinch on a widget resizes it (touch devices): fingers
  // apart = bigger, together = smaller, same 0.5x-2.5x clamp and
  // per-room persistence as the corner-drag handle.
  const [pinchId, setPinchId] = useState<string | null>(null);
  const pinchRef = useRef<{ id: string; startDist: number; startScale: number; startAngle: number; startRotation: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent, componentId: string, currentPosition: Position) => {
    if (e.touches.length >= 2) {
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const st = (positionsRef.current as Record<string, ComponentState>)[componentId]
        ?? extraBooksRef.current[componentId];
      pinchRef.current = {
        id: componentId,
        startDist: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
        startScale: st?.scale ?? 1,
        startAngle: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX),
        startRotation: st?.rotation ?? 0,
      };
      setDragState(null); // pinch replaces the one-finger drag
      setHasDragged(true); // suppress click-to-open after pinching
      setPinchId(componentId);
      return;
    }
    const touch = e.touches[0];
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOffsetRef.current = {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
    setHasDragged(false);
    dragStartPos.current = { x: touch.clientX, y: touch.clientY };
    dragStateRef.current = componentId;
    setDragState(componentId);
    e.preventDefault();
  };

  // --- Corner-drag size + rotation in one handle (persisted per
  // room/widget): distance from the widget centre sets the scale,
  // angle around the centre sets the rotation, together. ---
  const [resizeId, setResizeId] = useState<string | null>(null);
  const resizeRef = useRef<{ id: string; cx: number; cy: number; startDist: number; startAngle: number; startScale: number; startRotation: number } | null>(null);
  const setterFor = (id: string) => ({
    clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
    quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
    soundControls: setSoundControls, dhikr: setDhikr
  } as Record<string, React.Dispatch<React.SetStateAction<ComponentState>>>)[id]
    ?? (id in extraBooksRef.current ? setExtraBook(id) : undefined);

  const startResize = (id: string, el: HTMLElement, clientX: number, clientY: number, currentScale: number, currentRotation: number) => {
    const root = el.closest('.group') as HTMLElement | null;
    const rect = (root ?? el).getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    resizeRef.current = {
      id, cx, cy,
      startDist: Math.max(1, Math.hypot(clientX - cx, clientY - cy)),
      startAngle: Math.atan2(clientY - cy, clientX - cx),
      startScale: currentScale, startRotation: currentRotation,
    };
    setHasDragged(true); // suppress click-to-open after resizing
    setResizeId(id);
  };
  const resizeMouseDown = (id: string, currentScale: number, currentRotation: number) => (e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();
    startResize(id, e.currentTarget as HTMLElement, e.clientX, e.clientY, currentScale, currentRotation);
  };
  const resizeTouchStart = (id: string, currentScale: number, currentRotation: number) => (e: React.TouchEvent) => {
    e.stopPropagation(); e.preventDefault();
    startResize(id, e.currentTarget as HTMLElement, e.touches[0].clientX, e.touches[0].clientY, currentScale, currentRotation);
  };

  useEffect(() => {
    if (!resizeId) return;
    const apply = (clientX: number, clientY: number) => {
      const r = resizeRef.current; if (!r) return;
      const dist = Math.hypot(clientX - r.cx, clientY - r.cy);
      const angleDelta = (Math.atan2(clientY - r.cy, clientX - r.cx) - r.startAngle) * 180 / Math.PI;
      let rotation = normalizeRotation(r.startRotation + angleDelta);
      if (Math.abs(rotation) < 3) rotation = 0; // gentle snap upright
      const setter = setterFor(r.id);
      if (setter) setter(prev => ({ ...prev, scale: clampScale(r.startScale * dist / r.startDist), rotation }));
    };
    const onMove = (e: MouseEvent) => apply(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); apply(e.touches[0].clientX, e.touches[0].clientY); };
    const onEnd = () => { resizeRef.current = null; setResizeId(null); saveAllPositions(); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resizeId, saveAllPositions]);

  // Pinch is tracked on the whole document, not just the widget: the
  // icons are small, so the second finger usually lands beside the
  // icon (on the room), and the widget itself never sees two touches.
  // One finger held on a widget + a second finger anywhere = pinch
  // that widget. Two fingers on empty room do nothing here.
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length < 2 || pinchRef.current) return;
      const id = dragStateRef.current;
      if (!id) return;
      e.preventDefault(); // keep the page itself from pinch-zooming
      const [a, b] = [e.touches[0], e.touches[1]];
      const st = (positionsRef.current as Record<string, ComponentState>)[id]
        ?? extraBooksRef.current[id];
      pinchRef.current = {
        id,
        startDist: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
        startScale: st?.scale ?? 1,
        startAngle: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX),
        startRotation: st?.rotation ?? 0,
      };
      dragStateRef.current = null;
      setDragState(null); // pinch replaces the one-finger drag
      setHasDragged(true); // suppress click-to-open after pinching
      setPinchId(id);
    };
    const onTouchMove = (e: TouchEvent) => {
      const p = pinchRef.current;
      if (!p) return;
      e.preventDefault(); // keep the page itself from pinch-zooming
      if (e.touches.length < 2) return;
      const [a, b] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const angleDelta = (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) - p.startAngle) * 180 / Math.PI;
      let rotation = normalizeRotation(p.startRotation + angleDelta);
      if (Math.abs(rotation) < 3) rotation = 0; // gentle snap upright
      const setter = setterFor(p.id);
      if (setter) setter(prev => ({ ...prev, scale: clampScale(p.startScale * dist / p.startDist), rotation }));
    };
    const onEnd = (e: TouchEvent) => {
      if (!pinchRef.current || e.touches.length >= 2) return;
      pinchRef.current = null;
      setPinchId(null);
      saveAllPositions();
    };
    document.addEventListener('touchstart', onTouchStart, { passive: false });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveAllPositions]);


  const handleMouseMove = useCallback((e: MouseEvent) => {
    // If mouse moved more than 5px, consider it a drag (not a click)
    const dx = e.clientX - dragStartPos.current.x;
    const dy = e.clientY - dragStartPos.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setHasDragged(true);
    }

    const screenPosition = {
      x: e.clientX - dragOffsetRef.current.x,
      y: e.clientY - dragOffsetRef.current.y
    };
    // Constrain on screen, store scene-relative (minus pan)
    const constrainedPosition = {
      x: (Math.max(0, Math.min(window.innerWidth - 50, screenPosition.x)) - panRef.current.x) / viewRatioRef.current.x,
      y: (Math.max(0, Math.min(window.innerHeight - 50, screenPosition.y)) - panRef.current.y) / viewRatioRef.current.y
    };

    // We need to read dragState from the closure, but since this is only
    // attached when dragState is set, we use a ref
    const setterMap: Record<string, React.Dispatch<React.SetStateAction<ComponentState>>> = {
      clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
      quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
      soundControls: setSoundControls, dhikr: setDhikr
    };
    const extraId = dragStateRef.current || '';
    if (!setterMap[extraId] && extraId in extraBooksRef.current) setterMap[extraId] = setExtraBook(extraId);
    // dragState is captured in closure via the useEffect that attaches this
    // We store it in a ref to keep handleMouseMove stable
    const setter = setterMap[dragStateRef.current || ''];
    if (setter) {
      setter(prev => ({ ...prev, position: constrainedPosition }));
    }
  }, []);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    e.preventDefault(); // Prevent default scrolling behavior
    const touch = e.touches[0];
    const dx = touch.clientX - dragStartPos.current.x;
    const dy = touch.clientY - dragStartPos.current.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      setHasDragged(true);
    }

    const screenPosition = {
      x: touch.clientX - dragOffsetRef.current.x,
      y: touch.clientY - dragOffsetRef.current.y
    };
    const constrainedPosition = {
      x: (Math.max(0, Math.min(window.innerWidth - 50, screenPosition.x)) - panRef.current.x) / viewRatioRef.current.x,
      y: (Math.max(0, Math.min(window.innerHeight - 50, screenPosition.y)) - panRef.current.y) / viewRatioRef.current.y
    };

    const setterMap: Record<string, React.Dispatch<React.SetStateAction<ComponentState>>> = {
      clock: setClock, calendar: setCalendar, prayerMat: setPrayerMat,
      quran: setQuran, bukhariBook: setBukhariBook, muslimBook: setMuslimBook,
      soundControls: setSoundControls, dhikr: setDhikr
    };
    const tid = dragStateRef.current || '';
    const setter = setterMap[tid] ?? (tid in extraBooksRef.current ? setExtraBook(tid) : undefined);
    if (setter) {
      setter(prev => ({ ...prev, position: constrainedPosition }));
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    if (dragStateRef.current) {
      saveAllPositions();
    }
    dragStateRef.current = null;
    setDragState(null);
  }, [saveAllPositions]);

  const handleTouchEnd = useCallback(() => {
    if (dragStateRef.current) {
      saveAllPositions();
    }
    dragStateRef.current = null;
    setDragState(null);
  }, [saveAllPositions]);

  useEffect(() => {
    if (dragState) {
      dragStateRef.current = dragState;
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove);
      document.addEventListener('touchend', handleTouchEnd);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
      };
    }
  }, [dragState, handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd]);

  // Stable onClose callbacks for memoized children
  const closeQuran = useCallback(() => setShowQuran(false), []);
  const closeBukhariHadith = useCallback(() => setShowBukhariHadith(false), []);
  const closeMuslimHadith = useCallback(() => setShowMuslimHadith(false), []);
  const closeSoundControls = useCallback(() => setShowSoundControls(false), []);
  const closePrayerTimes = useCallback(() => setShowPrayerTimes(false), []);
  const closeCalendar = useCallback(() => setShowCalendar(false), []);

  return (
    <>
      {/* Hidden toggle buttons for InteractiveControlsMenu */}
      <button id={`toggle-clock-${roomId}`} className="hidden" onClick={() => setClock(prev => ({ ...prev, visible: !prev.visible }))} />

      {/* Clock Widget — isolated component with its own timer */}
      {clock.visible && (
        <ClockWidget key={roomId} roomId={roomId}
          position={disp(clock).position}
          scale={disp(clock).scale}
          rotation={clock.rotation}
          isDragging={dragState === 'clock'}
          onMouseDown={(e) => handleMouseDown(e, 'clock', clock.position)}
          onTouchStart={(e) => handleTouchStart(e, 'clock', clock.position)}
          onResizeMouseDown={resizeMouseDown('clock', clock.scale, clock.rotation)}
          onResizeTouchStart={resizeTouchStart('clock', clock.scale, clock.rotation)}
        />
      )}

      {/* Calendar Component */}
      {calendar.visible && (
        <CalendarWidget key={roomId} roomId={roomId}
          state={disp(calendar)} isDragging={dragState === 'calendar'}
          onOpen={() => { if (!hasDragged) setShowCalendar(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'calendar', calendar.position)}
          onTouchStart={(e) => handleTouchStart(e, 'calendar', calendar.position)}
          onResizeMouseDown={resizeMouseDown('calendar', calendar.scale, calendar.rotation)} onResizeTouchStart={resizeTouchStart('calendar', calendar.scale, calendar.rotation)} />
      )}

      {/* Prayer Mat Component */}
      {prayerMat.visible && (
        <PrayerMatWidget key={roomId} roomId={roomId} tooltip={t('controls.prayer.times')}
          state={disp(prayerMat)} isDragging={dragState === 'prayerMat'}
          onOpen={() => { if (!hasDragged) setShowPrayerTimes(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'prayerMat', prayerMat.position)}
          onTouchStart={(e) => handleTouchStart(e, 'prayerMat', prayerMat.position)}
          onResizeMouseDown={resizeMouseDown('prayerMat', prayerMat.scale, prayerMat.rotation)} onResizeTouchStart={resizeTouchStart('prayerMat', prayerMat.scale, prayerMat.rotation)} />
      )}

      {/* Book stacking hierarchy (all book widgets share z-30, so render
          order decides who is in front): other books at the back, then
          Muslim, then Bukhari, and the Qur'an always in front of every
          other book. Do not reorder: Qur'an > Bukhari > Muslim > others. */}
      {/* Other books (visible only when selected in settings) — lowest book layer */}
      {EXTRA_BOOKS.map(b => extraBooks[b.widgetId]?.visible && (
        <BookWidget key={`${roomId}-${b.widgetId}`} roomId={roomId} bookId={b.id} name={b.name} tooltip={b.name} defaultColour={b.colour}
          state={disp(extraBooks[b.widgetId])} isDragging={dragState === b.widgetId}
          onOpen={() => { if (!hasDragged) setOpenHadithBook(b.id); }}
          onMouseDown={(e) => handleMouseDown(e, b.widgetId, extraBooks[b.widgetId].position)}
          onTouchStart={(e) => handleTouchStart(e, b.widgetId, extraBooks[b.widgetId].position)}
          onResizeMouseDown={resizeMouseDown(b.widgetId, extraBooks[b.widgetId].scale, extraBooks[b.widgetId].rotation)} onResizeTouchStart={resizeTouchStart(b.widgetId, extraBooks[b.widgetId].scale, extraBooks[b.widgetId].rotation)} />
      ))}

      {muslimBook.visible && (
        <BookWidget key={`${roomId}-muslim`} roomId={roomId} bookId="muslim" name="مسلم" tooltip={t('component.muslim.tooltip')} defaultColour="#1e40af"
          state={disp(muslimBook)} isDragging={dragState === 'muslimBook'}
          onOpen={() => { if (!hasDragged) setShowMuslimHadith(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'muslimBook', muslimBook.position)}
          onTouchStart={(e) => handleTouchStart(e, 'muslimBook', muslimBook.position)}
          onResizeMouseDown={resizeMouseDown('muslimBook', muslimBook.scale, muslimBook.rotation)} onResizeTouchStart={resizeTouchStart('muslimBook', muslimBook.scale, muslimBook.rotation)} />
      )}

      {bukhariBook.visible && (
        <BookWidget key={`${roomId}-bukhari`} roomId={roomId} bookId="bukhari" name="البخاري" tooltip={t('component.bukhari.tooltip')} defaultColour="#166534"
          state={disp(bukhariBook)} isDragging={dragState === 'bukhariBook'}
          onOpen={() => { if (!hasDragged) setShowBukhariHadith(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'bukhariBook', bukhariBook.position)}
          onTouchStart={(e) => handleTouchStart(e, 'bukhariBook', bukhariBook.position)}
          onResizeMouseDown={resizeMouseDown('bukhariBook', bukhariBook.scale, bukhariBook.rotation)} onResizeTouchStart={resizeTouchStart('bukhariBook', bukhariBook.scale, bukhariBook.rotation)} />
      )}
      {quran.visible && (
        <BookWidget key={`${roomId}-quran`} roomId={roomId} bookId="quran" name="القرآن" tooltip={t('info.quran')} defaultColour="#92400e"
          state={disp(quran)} isDragging={dragState === 'quran'} playing={quranAudio.isPlaying}
          onOpen={() => { if (!hasDragged) setShowQuran(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'quran', quran.position)}
          onTouchStart={(e) => handleTouchStart(e, 'quran', quran.position)}
          onResizeMouseDown={resizeMouseDown('quran', quran.scale, quran.rotation)} onResizeTouchStart={resizeTouchStart('quran', quran.scale, quran.rotation)} />
      )}
      {/* Sound Controls Component */}
      {soundControls.visible && (
        <SoundWidget key={roomId} roomId={roomId}
          state={disp(soundControls)} isDragging={dragState === 'soundControls'}
          onOpen={() => { if (!hasDragged) setShowSoundControls(true); }}
          onMouseDown={(e) => handleMouseDown(e, 'soundControls', soundControls.position)}
          onTouchStart={(e) => handleTouchStart(e, 'soundControls', soundControls.position)}
          onResizeMouseDown={resizeMouseDown('soundControls', soundControls.scale, soundControls.rotation)} onResizeTouchStart={resizeTouchStart('soundControls', soundControls.scale, soundControls.rotation)} />
      )}

      {/* Dhikr Counter Component */}
      {dhikr.visible && (
        <DhikrWidget key={roomId} roomId={roomId}
          state={disp(dhikr)} isDragging={dragState === 'dhikr'}
          isOpen={showDhikr} onOpen={() => { if (!hasDragged) setShowDhikr(true); }} onClose={() => setShowDhikr(false)}
          onMouseDown={(e) => handleMouseDown(e, 'dhikr', dhikr.position)}
          onTouchStart={(e) => handleTouchStart(e, 'dhikr', dhikr.position)}
          onResizeMouseDown={resizeMouseDown('dhikr', dhikr.scale, dhikr.rotation)} onResizeTouchStart={resizeTouchStart('dhikr', dhikr.scale, dhikr.rotation)} />
      )}

      {/* Modals */}
      <PrayerTimes isOpen={showPrayerTimes} onClose={closePrayerTimes} />
      <IslamicCalendar isOpen={showCalendar} onClose={closeCalendar} />
      <QuranReader isVisible={showQuran} onClose={closeQuran} />
      <HadithReader isVisible={showBukhariHadith} onClose={closeBukhariHadith} collection="bukhari" />
      <HadithReader isVisible={showMuslimHadith} onClose={closeMuslimHadith} collection="muslim" />
      {openHadithBook && (
        <HadithReader isVisible onClose={() => setOpenHadithBook(null)} collection={openHadithBook} />
      )}
      <SoundControls roomId={roomId} isVisible={showSoundControls} onClose={closeSoundControls} />

      {/* Global visibility controls - exposed via custom event */}
      <div className="hidden">

        <button
          id={`toggle-calendar-${roomId}`}
          onClick={() => setCalendar(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-prayerMat-${roomId}`}
          onClick={() => setPrayerMat(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-quran-${roomId}`}
          onClick={() => setQuran(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-bukhariBook-${roomId}`}
          onClick={() => setBukhariBook(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-muslimBook-${roomId}`}
          onClick={() => setMuslimBook(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-soundControls-${roomId}`}
          onClick={() => setSoundControls(prev => ({ ...prev, visible: !prev.visible }))}
        />
        <button
          id={`toggle-dhikr-${roomId}`}
          onClick={() => setDhikr(prev => ({ ...prev, visible: !prev.visible }))}
        />
        {EXTRA_BOOKS.map(b => (
          <button key={b.widgetId} id={`toggle-${b.widgetId}-${roomId}`}
            onClick={() => setExtraBook(b.widgetId)(prev => ({ ...prev, visible: !prev.visible }))} />
        ))}
      </div>
    </>
  );
};