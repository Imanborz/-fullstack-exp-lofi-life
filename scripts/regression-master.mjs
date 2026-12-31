// Master-prompt regression checks: axis-lock POV + tassel physics
// must never be removed by future changes. Run: node scripts/regression-master.mjs
import { readFileSync } from 'node:fs';
const ic = readFileSync(new URL('../src/components/InteractiveComponents.tsx', import.meta.url), 'utf8');
const rope = readFileSync(new URL('../src/components/ropePhysics.ts', import.meta.url), 'utf8');
const ambient = readFileSync(new URL('../src/lib/ambientPlayer.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const checks = [
  ['axis-lock threshold >6px', ic.includes('Math.max(Math.abs(dx), Math.abs(dy)) <= 6')],
  ['axis-lock horizontal rotationY only', ic.includes("start.axis === 'x') setAndSave(start.rotX, start.rotY - dx * 0.5)")],
  ['axis-lock vertical rotationX only', ic.includes('setAndSave(start.rotX - dy * 0.5, start.rotY)')],
  ['rotation clamp +-70', ic.includes('Math.min(70, Math.max(-70, a))')],
  ['no drop-shadow on icons', !ic.includes('drop-shadow')],
  ['plain ring blank unless pattern', ic.includes("pattern !== 'plain' && (<>")],
  ['tassel verlet strands', rope.includes('strandCount') && rope.includes('makeTassel')],
  ['books individual, no shared form sync', !ic.includes('saveSharedBookForm') && !ic.includes('loadSharedBookForm')],
  ['book art aligned once to Qur\u2019an', ic.includes('alignBookArtOnce(bookId, roomId)')],
  ['beads posing box wide (360) with walls', ic.includes('const DHIKR_CANVAS_W = 360') && ic.includes('max: [DHIKR_CX - 4, 76, 45]')],
  ['beads example dialog wide', ic.includes("wideExample={design === 'beads'}")],
  ['beads pose drag editor only, not room', ic.includes("poseSvg('room', false)") && ic.includes('const draggable = editor;') && !ic.includes('roomExtras')],
  ['no faint surface square around room beads', ic.includes("{editor && persp.pov !== 'above' && (")],
  ['golf hits 1s noise, 10s silence, repeat', ambient.includes("case 'golf': return [{ file: 'sport-golf', kind: 'interval', firstDelayMs: 1000, intervalMs: 11000 }];")],
  ['speaker styles: pill LED + studio + party', ic.includes("'speaker' | 'studio' | 'party'") && ic.includes('skLed') && ic.includes('stCone') && ic.includes('ptLed') && !ic.includes('auronic')],
  ['sound pattern on hard parts, no ellipse surroundings', ic.includes('SoundPatternDef') && ic.includes("const sndPatId = `snd-pat-${design}`") && !ic.includes('ellipse(49% 49%')],
  ['clock styles from reference sheet, mantel removed', ic.includes("'round' | 'digital' | 'pocket' | 'wrist' | 'alarm' | 'grandfather' | 'cuckoo' | 'hourglass'") && !ic.includes("format === 'mantel'")],
  ['clock extra colours: structure + ticking + digits', ic.includes('CLOCK_BODY_NATURAL') && ic.includes('CLOCK_ACCENT_NATURAL') && ic.includes("t('clock.colour.digits')")],
  ['clock materials on structure only', ic.includes("'leather' | 'wood' | 'stone' | 'bricks' | 'solid' | 'shiny' | 'glass'") && ic.includes('ClockMaterialDef') && ic.includes('matFill')],
  ['digital time centred, casing + digit colours', ic.includes('<text x="74" y="50"') && ic.includes('fill={digits}')],
  ['pocket chain connected to bow', ic.includes('chain links run from the bow ring')],
  ['wrist strap buckle + pointed tip endings, lower leather longer, smaller time circle', ic.includes('buckle frame with pin') && ic.includes('M29 50 L30 16 Q42 3 54 16') && ic.includes('M30 106 L54 106 L55 144 L29 144') && ic.includes("'0 0 84 166'") && ic.includes("face(42, 78, 30, 'quarters')")],
  ['clock colour/pattern only on rim around face', ic.includes('CLOCK_RIM_NATURAL') && ic.includes('clockPatId') && !ic.includes("borderRadius={format.startsWith('round')")],
  ['clock face dark mode', ic.includes("const faceBg = faceDark ? '#101014' : '#fff8ec'")],
  ['prayer hourglass sand + flip at prayer', ic.includes('hourglass.elapsed') && ic.includes('hourglass-flip') && css.includes('@keyframes hourglass-flip')],
  ['hourglass no visible time label under sand', !ic.includes('<text x="50" y="153"') && !ic.includes('{hourglass.nextName} {hgLeftLabel}\n        </text>')],
];
let fail = 0;
for (const [name, ok] of checks) { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fail++; }
process.exit(fail ? 1 : 0);
