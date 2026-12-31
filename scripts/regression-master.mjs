// Master-prompt regression checks: axis-lock POV + tassel physics
// must never be removed by future changes. Run: node scripts/regression-master.mjs
import { readFileSync } from 'node:fs';
const ic = readFileSync(new URL('../src/components/InteractiveComponents.tsx', import.meta.url), 'utf8');
const rope = readFileSync(new URL('../src/components/ropePhysics.ts', import.meta.url), 'utf8');
const ambient = readFileSync(new URL('../src/lib/ambientPlayer.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const roomsTs = readFileSync(new URL('../src/lib/rooms.ts', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/contexts/TranslationContext.tsx', import.meta.url), 'utf8');
const roomTsx = readFileSync(new URL('../src/components/Room.tsx', import.meta.url), 'utf8');
const gameRoom = readFileSync(new URL('../src/components/GameRoom.tsx', import.meta.url), 'utf8');
const gameShop = readFileSync(new URL('../src/lib/gameShop.ts', import.meta.url), 'utf8');
const dialogTsx = readFileSync(new URL('../src/components/ui/dialog.tsx', import.meta.url), 'utf8');
const sirat = readFileSync(new URL('../src/components/SiratGame.tsx', import.meta.url), 'utf8');
const scales = readFileSync(new URL('../src/components/ScalesGame.tsx', import.meta.url), 'utf8');
const grave = readFileSync(new URL('../src/components/GraveGame.tsx', import.meta.url), 'utf8');
const dhikrPts = readFileSync(new URL('../src/lib/dhikrPoints.ts', import.meta.url), 'utf8');
const quranAudio = readFileSync(new URL('../src/contexts/QuranAudioContext.tsx', import.meta.url), 'utf8');
const quranReader = readFileSync(new URL('../src/components/QuranReader.tsx', import.meta.url), 'utf8');
// Gaming Room translation guard (Iman, 2026-12-31): every text in the
// Gaming Room — including any NEW text added later — must go through
// t() and exist in all hand-written dictionaries (en/ru/nl/fr/de);
// other languages machine-translate game.* first (rank 0 below).
const gameKeys = new Set([...(gameRoom + sirat + scales + grave).matchAll(/t\('([^']+)'\)/g)].map(m => m[1]).filter(k => k.includes('.')));
// Grave question/answer/explanation keys live in its data table.
for (const m of grave.matchAll(/'(game\.grave\.[^']+)'/g)) gameKeys.add(m[1]);
for (const m of gameRoom.matchAll(/nameKey: '([^']+)'/g)) gameKeys.add(m[1]);
for (const m of gameShop.matchAll(/\{ id: '([^']+)'/g)) gameKeys.add(`game.shop.${m[1]}`);
for (const k of ['game.locked', 'filter.games', 'room.game-room.name', 'common.close']) gameKeys.add(k);
const dictLangs = ['en', 'ru', 'nl', 'fr', 'de'];
const dictStarts = dictLangs.map(l => i18n.indexOf(`\n  ${l}: {`));
const gameKeysAllDicts = dictLangs.every((l, i) => {
  const sec = i18n.slice(dictStarts[i], i + 1 < dictLangs.length ? dictStarts[i + 1] : i18n.indexOf('\n};', dictStarts[i]));
  return [...gameKeys].every(k => sec.includes(`'${k}'`) || sec.includes(`"${k}"`));
});
// Book stacking: render order extras < Muslim < Bukhari < Qur'an (Qur'an frontmost)
const bookOrder = ['{EXTRA_BOOKS.map(b => extraBooks[b.widgetId]?.visible', 'bookId="muslim" name=', 'bookId="bukhari" name=', 'bookId="quran" name='].map(s => ic.indexOf(s));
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
  ['wrist proportions from references: strap ~56% of case, leathers ~case-wide, lower longer', ic.includes('strap ~56% of the') && ic.includes('M28 66 L29.5 18 Q42 4 54.5 18 L56 66') && ic.includes('M28 110 L56 110 L55 160 L29 160') && ic.includes("'0 0 84 182'") && ic.includes("face(42, 88, 26, 'quarters')")],
  ['clock colour/pattern only on rim around face', ic.includes('CLOCK_RIM_NATURAL') && ic.includes('clockPatId') && !ic.includes("borderRadius={format.startsWith('round')")],
  ['clock face dark mode', ic.includes("const faceBg = faceDark ? '#101014' : '#fff8ec'")],
  ['prayer hourglass sand + flip at prayer', ic.includes('hourglass.elapsed') && ic.includes('hourglass-flip') && css.includes('@keyframes hourglass-flip')],
  ['hourglass no visible time label under sand', !ic.includes('<text x="50" y="153"') && !ic.includes('{hourglass.nextName} {hgLeftLabel}\n        </text>')],
  ['icon hover effect stays 2s after mouse leaves', ic.includes('revealControls(e.currentTarget as HTMLElement, 2000)') && (ic.match(/onMouseLeave=\{holdControlsAfterHover\}/g) || []).length === 6 && css.includes('transition: opacity .15s ease 2s')],
  ['book stacking hierarchy Qur\u2019an > Bukhari > Muslim > others', bookOrder.every(i => i > -1) && bookOrder[0] < bookOrder[1] && bookOrder[1] < bookOrder[2] && bookOrder[2] < bookOrder[3]],
  ['game room first in All, pixel games category', roomsTs.indexOf('"id": "game-room"') > -1 && roomsTs.indexOf('"id": "game-room"') < roomsTs.indexOf('"id": "autumn-leaves-room"') && roomsTs.includes("{id:'games',label:'Games'}")],
  ['icon settings fully translated: ru/nl/fr/de dict + MT priority + no hard-coded labels', !ic.includes('TALLY COUNTER') && !ic.includes("label: 'Beautiful adhan'") && ic.includes("t('dhikr.art.tally')") && ic.includes('labelKey') && ['ru','nl','fr','de'].every(l => i18n.split(`\n  ${l}: {`)[1].includes("'mat.pattern.arch.mosque'") && i18n.split(`\n  ${l}: {`)[1].includes("'clock.options'")) && i18n.includes("key.startsWith('widget.') || key.startsWith('mat.')")],
  ['gaming room hides icons, title + 8 windows + store + trophy', roomTsx.includes("roomId !== 'game-room' && <InteractiveComponents") && gameRoom.includes('grid-cols-4 grid-rows-2') && gameRoom.includes("t('game.title')") && gameRoom.includes("t('game.store')") && gameRoom.includes("t('game.records')")],
  ['shop pages, prices, check, no-afford no-op, test over: 0 pts + relocked + records reset', !gameShop.includes('points: 1000') && gameShop.includes('game-shop-${GAME_EPOCH}') && gameShop.includes("points: 0, earned: 0, owned: [], country: '', mode: 'easy'") && gameShop.includes('s.points < item.price') && gameRoom.includes('fmt.format(shopPage + 1)}/{fmt.format(2)}') && gameRoom.includes('<Check') && gameShop.includes("price: 300") && gameShop.includes("price: 100")],
  ['shop layout 3 above + 3 below on both pages (6 items per page)', gameRoom.includes('grid grid-cols-3 grid-rows-2 gap-3') && gameRoom.includes('SHOP_ITEMS.slice(shopPage * 6, shopPage * 6 + 6)') && (gameShop.match(/\{ id: '/g) || []).length === 12],
  ['gaming room texts always translated, incl. new texts', gameKeysAllDicts && !/>[ \t]*[A-Za-z][^<{\n]*</.test(gameRoom) && !/(aria-label|title|placeholder)="[A-Za-z]/.test(gameRoom) && i18n.includes("key.startsWith('common.') || key.startsWith('game.')") && dialogTsx.includes("t('common.close')") && gameRoom.includes('Intl.NumberFormat(language)') && gameRoom.includes('Intl.DisplayNames([language]')],
  ['records choose country, ranking by players then points', gameRoom.includes('setRepresentedCountry') && gameRoom.includes('b.players - a.players || b.points - a.points') && gameRoom.includes('.slice(0, 50)')],
  ['records countries include Ingushetia, Chechnya, Dagestan, Georgia', ['RU-IN', 'RU-CE', 'RU-DA'].every(c => gameRoom.includes(`code: '${c}'`)) && gameRoom.includes("codes.includes('GE')") && ['en', 'ru', 'nl', 'fr', 'de'].every(l => (i18n.split(`\n  ${l}: {`)[1] ?? '').includes("'game.records.country.ingushetia'") || (i18n.split(`\n  ${l}: {`)[1] ?? '').includes('"game.records.country.ingushetia"'))],
  ['sirat game: football, pins day/night, speed, dark at 50, video at 100', sirat.includes("const dark = s.score >= 50") && sirat.includes("dark ? '#facc15' : '#16a34a'") && sirat.includes("dark ? '#2563eb' : '#dc2626'") && sirat.includes('Math.floor(score / 10) * 32') && sirat.includes("s.score === 100") && sirat.includes('/video/sirat-100.mp4') && sirat.includes('markSiratVideo100Seen')],
  ['sirat death: explode + fire, dhikr checkpoint / main page / restart, countdown', sirat.includes("setPhase('dying')") && sirat.includes('fireplace-1.mp3') && sirat.includes('spendDhikrPoints(score)') && sirat.includes("t('game.sirat.use.checkpoint')") && sirat.includes("t('game.sirat.main.page')") && sirat.includes('setCountdown(3)')],
  ['sirat pause Ctrl, auto-pause on leave, R restart 0, popup persists', sirat.includes("e.key === 'Control'") && sirat.includes("setSiratRun(s.score, 'paused')") && sirat.includes("setSiratRun(s.score, 'dead')") && sirat.includes('setSiratRun(0, \'idle\')') && gameRoom.includes('<SiratGame')],
  ['dhikr bank: +1 counter, +2 verse, shown between loop and close', dhikrPts.includes('spendDhikrPoints') && ic.includes('addDhikrPoints(1)') && (quranAudio.match(/addDhikrPoints\(2\)/g) || []).length >= 3 && quranReader.indexOf('quran-loop-btn') < quranReader.indexOf('dhikrPoints}') && quranReader.indexOf('dhikrPoints}') < quranReader.indexOf("aria-label={t('quran.close')}", quranReader.indexOf('dhikrPoints}'))],
  ['sirat checkpoint label, scrolling cliffs/thread, arrival at 100, brown bridge, big window', sirat.includes("t('game.sirat.checkpoint')") && !sirat.includes('HI ${') && sirat.includes('s.startCliff -= speed * dt') && sirat.includes("setPhase('arriving')") && sirat.includes('s.bridge = true') && sirat.includes('#7c4a21') && gameRoom.includes('max-w-[110rem]')],
  ['sirat currency/records: new checkpoint once, +300 at 100, per-game records', gameShop.includes('recordSiratCheckpoint') && gameShop.includes('gained += 300') && gameShop.includes('sirat.recordPoints') && gameRoom.includes('shop.sirat.recordPoints')],
  ['easy/hard mode under title, hard double speed + double jump', gameRoom.includes("t(`game.mode.${m}`)") && gameRoom.includes('setGameMode(m)') && gameRoom.includes('mode={shop.mode}') && sirat.includes("mode === 'hard' ? 2 : 1") && sirat.includes("mode === 'hard' && g.current.jumps < 2") && gameShop.includes("export type GameMode = 'easy' | 'hard'")],
  ['sirat checkpoint middle top + death highscore', sirat.includes('ctx.roundRect(W / 2 - cpW / 2, 10, cpW, 44, 22)') && sirat.includes('ctx.fillText(cpLabel, W / 2, 42)') && sirat.includes("t('game.sirat.highscore')") && sirat.indexOf("t('game.sirat.dead')") < sirat.indexOf("t('game.sirat.highscore')")],
  ['sirat thread one long line, nothing under it', sirat.includes('One long thread line only') && !sirat.includes('GROUND + 7')],
  ['test mode epoch: publish reset for everyone', gameShop.includes('export const GAME_TEST_MODE = true') && gameShop.includes("export const GAME_EPOCH = 'test-1'") && gameShop.includes('publish real version') && gameShop.includes("if (GAME_TEST_MODE)") && dhikrPts.includes('dhikr-points-${GAME_EPOCH}') && gameRoom.includes("t('game.test.mode')")],
  ['sirat thumbnail proper football icon', gameRoom.includes('const FootballIcon') && gameRoom.includes('<FootballIcon />') && gameRoom.includes('points="50,33.5 65.7,44.9 59.7,63.3 40.3,63.3 34.3,44.9"') && (gameRoom.match(/<polygon/g) || []).length === 6 && gameRoom.includes('sirat-ball-clip') && !gameRoom.includes('[clip-path:polygon(50%_0,100%_38%,81%_100%,19%_100%,0_38%)]')],
  ['scales game: good/bad items from dark clouds, basket mouse/finger, catch at basket top', scales.includes("const GOOD: ItemKind[] = ['miswak', 'mat', 'quran', 'beads', 'chicken', 'water']") && scales.includes("const BAD: ItemKind[] = ['whiskey', 'beer', 'cigarette', 'adult', 'music', 'spot', 'virus']") && scales.includes('Dark clouds on top') && scales.includes('onPointerMove={moveBasket}') && scales.includes('prevBottom <= BASKET_TOP + 4 && bottom >= BASKET_TOP') && scales.includes('handles do not count')],
  ['scales scoring: good +2, bad -1, 10 bad loses, speed every 10 checkpoints', scales.includes('s.score += 2') && scales.includes('s.score = Math.max(0, s.score - 1)') && scales.includes('s.bad >= 10') && scales.includes('Math.floor(speedCheckpoint(score, mode) / 10) * 16')],
  ['scales win 100: video, continue or restart, +300 once, per-game records', scales.includes('/video/scales-100.mp4') && scales.includes("t('game.scales.continue')") && scales.includes('before < 100 && s.score >= 100') && gameShop.includes('recordScalesCheckpoint') && gameRoom.includes('shop.scales.recordPoints') && gameRoom.includes('<ScalesGame')],
  ['scales hard: starts 0 points at easy-50 speed, checkpoints pay once across modes', scales.includes("mode === 'hard' ? 50 : 0") && gameShop.includes('runEasy') && gameShop.includes('runHard') && gameShop.includes('only pays each checkpoint once')],
  ['scales death/pause/R like sirat, checkpoint middle top, same big window', scales.includes('spendDhikrPoints(score)') && scales.includes("t('game.sirat.use.checkpoint')") && scales.includes("t('game.sirat.main.page')") && scales.includes("e.key === 'Control'") && scales.includes("setScalesRun(mode, 0, 0, 'idle')") && scales.includes('ctx.roundRect(W / 2 - cpW / 2, 10, cpW, 44, 22)') && (gameRoom.match(/max-w-\[110rem\]/g) || []).length === 3],
  ['scales window same length as sirat, plop/tsh only, no white clouds, no bad counter', scales.includes('const H = 360') && sirat.includes('const H = 360') && !scales.includes('dishes.mp3') && scales.includes('Plop: a quick pitch drop') && scales.includes('Tsh: a short burst') && !scales.includes('Small white clouds') && scales.includes("ctx.fillStyle = '#141c26'") && !scales.includes("t('game.scales.bad')") && scales.includes('setCountdown(3)')],
  ['scales basket lower same width + no delay, clouds up little above checkpoint, longer fall', scales.includes('const BASKET_W = 150') && scales.includes('const BASKET_H = 46') && scales.includes('const GROUND_Y = 332') && scales.includes('const ITEM_SPAWN_Y = 28') && scales.includes('ctx.ellipse(cx, -10, 74, 28') && scales.includes('only a little bit of cloud is viewable above the Checkpoint') && scales.includes('g.current.basketX = g.current.targetX') && scales.includes('s.basketX = s.targetX') && !scales.includes('dt * 18')],
  ['games: one short explanation then Play button (future games too)', sirat.includes("t('game.sirat.how')") && scales.includes("t('game.scales.how')") && sirat.includes("t('game.play')") && scales.includes("t('game.play')") && grave.includes("t('game.grave.how')") && grave.includes("t('game.play')") && !sirat.includes("t('game.sirat.hard.how')") && !scales.includes("t('game.scales.hard.how')") && i18n.includes('Catch the permissible things and avoid the haram') && i18n.includes('avoid pins and cross the bridge safely')],
  ['grave trivia: Q1-9 random Q10 last, answers shuffled, dark, checkpoint banner', grave.includes('const newQueue = () => [...shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]), 10]') && grave.includes('setAnswers(shuffle(byId(q[i]).answers))') && grave.includes('from-neutral-950') && grave.includes("t('game.sirat.checkpoint')") && !grave.includes('$1,000,000') && gameRoom.includes('<GraveGame') && gameRoom.includes('const GraveIcon')],
  ['grave sounds/explain/countdowns: ding green, womp red, OK popup, first 3s countdown double speed + 10s timer, hard 4s, Al-Kahf first/last 10 explanation', grave.includes('[880, 1174.66, 1567.98]') && grave.includes('[233.08, 174.61]') && grave.includes('from-green-700') && grave.includes('from-red-800') && grave.includes("t(question.explain)") && grave.includes("t('game.grave.ok')") && grave.includes('setCountdown(3)') && grave.includes('setCountdown(c => c - 1), 500') && grave.includes("mode === 'hard' ? 4 : 10") && grave.includes("die('time')") && i18n.includes('the first and/or last 10 verses of Surah Al-Kahf')],
  ['grave win video once, then restart or end game', grave.includes('/video/grave-100.mp4') && grave.includes('markGraveVideo100Seen') && grave.includes("loadGameShop().grave.video100Seen ? 'won' : 'video'") && grave.includes("t('game.grave.end')") && gameShop.includes('markGraveVideo100Seen') && gameShop.includes('video100Seen: gr.video100Seen === true')],
  ['grave checkpoints: +10 first solve only, +300 at 100, death/pause/R, records', gameShop.includes('recordGraveCorrect') && gameShop.includes('gained = 10') && gameShop.includes('grave.solved.length * 10') && grave.includes('spendDhikrPoints(score)') && grave.includes("t('game.sirat.main.page')") && grave.includes("e.key === 'Control'") && grave.includes('beginCountdown(newQueue(), 0)') && gameRoom.includes('shop.grave.recordPoints')],
  ['gallery left of easy/hard, 8 squares locks, finished game symbol replays video', gameRoom.includes('<MonitorPlay') && gameRoom.includes('right-[calc(100%+0.75rem)]') && gameRoom.includes("t('game.gallery')") && gameRoom.includes("t('game.gallery.locked')") && gameRoom.includes('const galleryGames = [') && gameRoom.includes('shop.sirat.best >= 100') && gameRoom.includes('shop.scales.best >= 100') && gameRoom.includes('shop.grave.best >= 100') && gameRoom.includes("video: '/video/sirat-100.mp4'") && gameRoom.includes("video: '/video/scales-100.mp4'") && gameRoom.includes("video: '/video/grave-100.mp4'") && gameRoom.includes('setGalleryVideo(i)') && gameRoom.includes('src={galleryPlaying.video}') && gameRoom.includes('<Lock') && gameRoom.includes('blur-[3px]') && (gameRoom.match(/grid-cols-4 grid-rows-2/g) || []).length === 2],
  ['scales basket icon, grave question mark, windows white / dark in darkmode (gaming+gallery only)', gameRoom.includes('id="basket-wicker"') && gameRoom.includes('>?</text>') && !gameRoom.includes('scales-gold') && !gameRoom.includes('grave-stone') && gameRoom.includes("const GAME_WINDOW_CLASS = 'bg-white text-neutral-900 dark:bg-gradient-to-b dark:from-neutral-700 dark:to-neutral-950 dark:text-white'") && (gameRoom.match(/GAME_WINDOW_CLASS/g) || []).length >= 9 && !gameRoom.includes('from-sky-200 to-amber-100')],
  ['icon shop locks with free defaults', ic.includes('CLOCK_FREE_FORMATS') && ic.includes("form !== 'flat'") && ic.includes("design !== 'quilted'") && ic.includes('SOUND_FREE') && ic.includes('dhikrStylesFree') && ic.includes('calPatternsFree') && ic.includes("t('game.locked')")],
];
let fail = 0;
for (const [name, ok] of checks) { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fail++; }
process.exit(fail ? 1 : 0);
