import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { useTranslation } from '@/contexts/TranslationContext';
import {
  loadGameShop, markGraveVideo100Seen, recordGraveCorrect, setGraveRun,
  useGameShop, type GameMode,
} from '@/lib/gameShop';
import { spendDhikrPoints, useDhikrPoints } from '@/lib/dhikrPoints';

// Grave (Iman, 2026-12-31), game 3: dark trivia like the reference
// picture, but the money banner on top shows the checkpoint instead
// and the purple becomes black/darker colours (text colours kept:
// white question, blue answer bars, yellow letters). 10 questions,
// 4 choices (question 10 has its one answer). Questions 1-9 come in
// random order, question 10 is ALWAYS last, and the answers under a
// question are shuffled every time. No "question 1/2..." labels.
// Correct: "ding ding ding", the whole bar lights up green, then a
// small explanation popup with an OK button. Wrong: "womp womp",
// the bar turns red, and 1 mistake loses (same dhikr-checkpoint /
// main-page / restart popup as the other games). The first 3-second
// countdown before a question appears runs at double speed (3, 2, 1
// in half-second steps, Iman 2026-12-31), then 10 seconds under the
// question to answer (hard mode: 4 seconds); timer 0 loses too.
// Checkpoints: +10 for every correct answer, but each question only
// pays the first time it is ever answered correctly (see gameShop),
// so re-answering a solved question in a later run adds nothing;
// all 10 solved = checkpoint 100 and +300 once, then the grave
// questions video plays once and the player chooses restart or end
// the game. No music at all.
interface GraveAnswer { key: string; correct?: boolean }
interface GraveQuestion { id: number; q: string; answers: GraveAnswer[]; explain: string }
const QUESTIONS: GraveQuestion[] = [
  { id: 1, q: 'game.grave.q1', explain: 'game.grave.q1.why', answers: [
    { key: 'game.grave.q1.a1' }, { key: 'game.grave.q1.a2', correct: true },
    { key: 'game.grave.q1.a3' }, { key: 'game.grave.q1.a4' }] },
  { id: 2, q: 'game.grave.q2', explain: 'game.grave.q2.why', answers: [
    { key: 'game.grave.q2.a1', correct: true }, { key: 'game.grave.q2.a2' },
    { key: 'game.grave.q2.a3' }, { key: 'game.grave.q2.a4' }] },
  { id: 3, q: 'game.grave.q3', explain: 'game.grave.q3.why', answers: [
    { key: 'game.grave.q3.a1' }, { key: 'game.grave.q3.a2' },
    { key: 'game.grave.q3.a3', correct: true }, { key: 'game.grave.q3.a4' }] },
  { id: 4, q: 'game.grave.q4', explain: 'game.grave.q4.why', answers: [
    { key: 'game.grave.q4.a1' }, { key: 'game.grave.q4.a2' },
    { key: 'game.grave.q4.a3', correct: true }, { key: 'game.grave.q4.a4' }] },
  { id: 5, q: 'game.grave.q5', explain: 'game.grave.q5.why', answers: [
    { key: 'game.grave.q5.a1', correct: true }, { key: 'game.grave.q5.a2' },
    { key: 'game.grave.q5.a3' }, { key: 'game.grave.q5.a4' }] },
  { id: 6, q: 'game.grave.q6', explain: 'game.grave.q6.why', answers: [
    { key: 'game.grave.q6.a1' }, { key: 'game.grave.q6.a2' },
    { key: 'game.grave.q6.a3' }, { key: 'game.grave.q6.a4', correct: true }] },
  { id: 7, q: 'game.grave.q7', explain: 'game.grave.q7.why', answers: [
    { key: 'game.grave.q7.a1' }, { key: 'game.grave.q7.a2' },
    { key: 'game.grave.q7.a3' }, { key: 'game.grave.q7.a4', correct: true }] },
  { id: 8, q: 'game.grave.q8', explain: 'game.grave.q8.why', answers: [
    { key: 'game.grave.q8.a1' }, { key: 'game.grave.q8.a2' },
    { key: 'game.grave.q8.a3' }, { key: 'game.grave.q8.a4', correct: true }] },
  { id: 9, q: 'game.grave.q9', explain: 'game.grave.q9.why', answers: [
    { key: 'game.grave.q9.a1' }, { key: 'game.grave.q9.a2' },
    { key: 'game.grave.q9.a3' }, { key: 'game.grave.q9.a4', correct: true }] },
  { id: 10, q: 'game.grave.q10', explain: 'game.grave.q10.why', answers: [
    { key: 'game.grave.q10.a1', correct: true }] },
];
const byId = (id: number) => QUESTIONS.find(q => q.id === id) ?? QUESTIONS[9];
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// Questions 1-9 random, question 10 always last.
const newQueue = () => [...shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]), 10];

type Phase = 'ready' | 'countdown' | 'question' | 'explain' | 'paused' | 'dead' | 'video' | 'won';

export const GraveGame = ({ mode, onClose, onMainPage }: {
  mode: GameMode;
  onClose: () => void;
  onMainPage: () => void;
}) => {
  const shop = useGameShop();
  const { t, language } = useTranslation();
  const dhikr = useDhikrPoints();
  const initial = useRef(loadGameShop().grave);
  const validRun = initial.current.runQueue.length === 10
    && initial.current.runIndex < 10;
  const [phase, setPhase] = useState<Phase>(() =>
    initial.current.runState === 'dead' && validRun ? 'dead'
      : initial.current.runState === 'won'
        ? (initial.current.video100Seen ? 'won' : 'video')
        : initial.current.runState === 'paused' && validRun ? 'paused'
          : 'ready');
  const [queue, setQueue] = useState<number[]>(
    validRun ? initial.current.runQueue : newQueue());
  const [index, setIndex] = useState(validRun ? initial.current.runIndex : 0);
  const [answers, setAnswers] = useState<GraveAnswer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<'correct' | 'wrong' | 'time' | null>(null);
  const [deadReason, setDeadReason] = useState<'wrong' | 'time'>(
    initial.current.deadReason === 'time' ? 'time' : 'wrong');
  const [score, setScore] = useState(initial.current.solved.length * 10);
  const [countdown, setCountdown] = useState(3);
  const answerSeconds = mode === 'hard' ? 4 : 10;
  const [timeLeft, setTimeLeft] = useState(answerSeconds);
  const pausedFrom = useRef<Phase>('question');
  const timers = useRef<number[]>([]);
  const fmt = (() => {
    try { return new Intl.NumberFormat(language); } catch { return new Intl.NumberFormat('en'); }
  })();

  const stateRef = useRef({ phase, queue, index });
  stateRef.current = { phase, queue, index };
  const question = byId(queue[index] ?? 10);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  useEffect(() => () => { timers.current.forEach(id => window.clearTimeout(id)); }, []);

  // Sounds only, no music: "ding ding ding" for correct, "womp womp"
  // for wrong / time out.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playSound = useCallback((good: boolean) => {
    try {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      void ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      if (good) {
        [880, 1174.66, 1567.98].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const at = now + i * 0.14;
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, at + 0.34);
          osc.connect(gain).connect(ctx.destination);
          osc.start(at);
          osc.stop(at + 0.36);
        });
      } else {
        [233.08, 174.61].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          osc.type = 'triangle';
          const at = now + i * 0.26;
          osc.frequency.setValueAtTime(freq, at);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.82, at + 0.24);
          filter.type = 'lowpass';
          filter.frequency.value = 700;
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime(0.26, at + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, at + 0.26);
          osc.connect(filter).connect(gain).connect(ctx.destination);
          osc.start(at);
          osc.stop(at + 0.28);
        });
      }
    } catch { /* silent if audio is unavailable */ }
  }, []);

  const beginCountdown = useCallback((q: number[], i: number) => {
    setQueue(q);
    setIndex(i);
    setAnswers(shuffle(byId(q[i]).answers));
    setSelected(null);
    setResult(null);
    setTimeLeft(answerSeconds);
    setCountdown(3);
    setGraveRun(q, i, 'paused');
    setPhase('countdown');
  }, [answerSeconds]);

  const restart = useCallback(() => beginCountdown(newQueue(), 0), [beginCountdown]);

  const pause = useCallback(() => {
    const p = stateRef.current.phase;
    if (p !== 'countdown' && p !== 'question' && p !== 'explain') return;
    if (result) return;
    pausedFrom.current = p;
    setGraveRun(stateRef.current.queue, stateRef.current.index, 'paused');
    setPhase('paused');
  }, [result]);

  const unpause = useCallback(() => {
    if (stateRef.current.phase !== 'paused') return;
    if (pausedFrom.current === 'explain') setPhase('explain');
    else beginCountdown(stateRef.current.queue, stateRef.current.index);
  }, [beginCountdown]);

  // First 3-second countdown before the question appears, at double
  // speed: 3, 2, 1 in half-second steps (same pace in hard mode).
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown <= 0) { setTimeLeft(answerSeconds); setPhase('question'); return; }
    const id = window.setTimeout(() => setCountdown(c => c - 1), 500);
    return () => window.clearTimeout(id);
  }, [phase, countdown, answerSeconds]);

  const die = useCallback((reason: 'wrong' | 'time') => {
    setDeadReason(reason);
    setGraveRun(stateRef.current.queue, stateRef.current.index, 'dead', reason);
    setPhase('dead');
  }, []);

  // 10 second answer timer under the question (4 in hard mode).
  useEffect(() => {
    if (phase !== 'question' || result) return;
    const deadline = performance.now() + timeLeft * 1000;
    const id = window.setInterval(() => {
      const left = Math.max(0, (deadline - performance.now()) / 1000);
      setTimeLeft(left);
      if (left <= 0) {
        window.clearInterval(id);
        setResult('time');
        playSound(false);
        later(() => die('time'), 1100);
      }
    }, 50);
    return () => window.clearInterval(id);
    // timeLeft is only the starting value for this question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, result, index, queue, die, later, playSound]);

  // Leaving the game/room unpaused auto-pauses at the checkpoint.
  useEffect(() => () => {
    const s = stateRef.current;
    if (s.phase === 'countdown' || s.phase === 'question'
      || s.phase === 'explain' || s.phase === 'paused') {
      setGraveRun(s.queue, s.index, 'paused');
    }
  }, []);

  // Keys: Ctrl pause/unpause, R restart (new random run) like the
  // previous games.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (stateRef.current.phase === 'paused') unpause();
        else pause();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        restart();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [pause, unpause, restart]);

  const choose = (answer: GraveAnswer) => {
    if (phase !== 'question' || result) return;
    setSelected(answer.key);
    if (answer.correct) {
      setResult('correct');
      playSound(true);
      const recorded = recordGraveCorrect(question.id);
      setScore(recorded.score);
      later(() => setPhase('explain'), 950);
    } else {
      setResult('wrong');
      playSound(false);
      later(() => die('wrong'), 1150);
    }
  };

  const okExplain = () => {
    if (index >= queue.length - 1) {
      // All 10 answered: the grave questions video plays once,
      // then the player chooses restart or end the game.
      setGraveRun(queue, index, 'won');
      setPhase(loadGameShop().grave.video100Seen ? 'won' : 'video');
    } else {
      beginCountdown(queue, index + 1);
    }
  };

  const useCheckpoint = () => {
    // Not enough dhikr points: nothing happens.
    if (!spendDhikrPoints(score)) return;
    beginCountdown(queue, index);
  };

  const answerClass = (answer: GraveAnswer) => {
    if (result === 'correct' && selected === answer.key) {
      return 'bg-gradient-to-r from-green-700 via-green-500 to-green-700 border-green-300';
    }
    if (result === 'wrong' && selected === answer.key) {
      return 'bg-gradient-to-r from-red-800 via-red-600 to-red-800 border-red-300';
    }
    return 'bg-gradient-to-r from-blue-950 via-blue-800 to-blue-950 border-blue-300/70 hover:via-blue-700';
  };

  return (
    <div className="relative mx-auto min-h-[38rem] w-full max-w-4xl select-none overflow-hidden rounded-lg border border-white/20 bg-gradient-to-b from-neutral-950 via-neutral-900 to-black px-3 pb-5 pt-3 text-white sm:px-8">
      {/* Checkpoint banner where the money was in the reference. */}
      <div className="relative z-10 mx-auto w-fit max-w-[80%] bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-600 px-8 py-2 text-center text-xl font-black text-neutral-950 shadow [clip-path:polygon(6%_0,94%_0,100%_50%,94%_100%,6%_100%,0_50%)] sm:px-14 sm:text-3xl">
        {t('game.sirat.checkpoint')} {fmt.format(score)}
      </div>
      <div className="absolute right-2 top-14 z-20 flex gap-2">
        {(phase === 'countdown' || phase === 'question' || phase === 'explain') && !result && (
          <button type="button" aria-label={t('game.sirat.pause')} title={t('game.sirat.pause')}
            onClick={(e) => { e.stopPropagation(); pause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
            <Pause className="h-5 w-5" aria-hidden />
          </button>
        )}
        {phase === 'paused' && (
          <button type="button" aria-label={t('game.sirat.resume')} title={t('game.sirat.resume')}
            onClick={(e) => { e.stopPropagation(); unpause(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
            <Play className="h-5 w-5" aria-hidden />
          </button>
        )}
        <button type="button" aria-label={t('game.sirat.restart')} title={t('game.sirat.restart')}
          onClick={(e) => { e.stopPropagation(); restart(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
          <RotateCcw className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" aria-label={t('common.close')} title={t('common.close')}
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {(phase === 'question' || phase === 'explain' || phase === 'paused') && (
        <div className="mx-auto mt-8 max-w-2xl">
          <h2 className="min-h-24 text-center text-2xl font-black leading-snug text-white sm:text-4xl">
            {t(question.q)}
          </h2>
          {/* Answer countdown under the question. */}
          <div className="mx-auto mt-3 max-w-md" aria-label={t('game.grave.time')}>
            <div className="h-3 overflow-hidden rounded-full bg-white/15">
              <div className={`h-full rounded-full transition-[width] duration-75 ${timeLeft <= 3 ? 'bg-red-500' : 'bg-yellow-400'}`}
                style={{ width: `${Math.max(0, Math.min(100, (timeLeft / answerSeconds) * 100))}%` }} />
            </div>
            <p className="mt-1 text-center text-lg font-black text-yellow-300">
              {fmt.format(Math.ceil(timeLeft))}
            </p>
          </div>
          <div className="mt-4 space-y-3">
            {answers.map((answer, i) => (
              <button key={answer.key} type="button" disabled={phase !== 'question' || !!result}
                onClick={(e) => { e.stopPropagation(); choose(answer); }}
                className={`flex min-h-16 w-full items-center gap-4 border-2 px-8 py-3 text-left shadow [clip-path:polygon(3%_0,97%_0,100%_50%,97%_100%,3%_100%,0_50%)] sm:px-12 ${answerClass(answer)} ${phase === 'question' && !result ? 'cursor-pointer' : 'cursor-default'}`}>
                <span className="shrink-0 text-2xl font-black text-yellow-300 sm:text-3xl">
                  {String.fromCharCode(65 + i)}:
                </span>
                <span className="text-xl font-black text-white sm:text-3xl">{t(answer.key)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'ready' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/55 px-4 text-center">
          <p className="text-4xl font-black text-white sm:text-5xl">{t('game.grave.name')}</p>
          <p className="max-w-lg text-base font-semibold text-white/90 sm:text-lg">
            {t('game.grave.how')}
          </p>
          <button type="button"
            onClick={(e) => { e.stopPropagation(); beginCountdown(queue, index); }}
            className="mt-1 min-h-11 rounded-lg bg-emerald-600 px-6 py-2 text-base font-black text-white cursor-pointer">
            {t('game.play')}
          </button>
        </div>
      )}
      {phase === 'countdown' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="flex h-28 w-28 items-center justify-center rounded-full bg-white/10 text-7xl font-black text-white ring-2 ring-white/40">
            {fmt.format(Math.max(1, countdown))}
          </span>
        </div>
      )}
      {phase === 'explain' && (
        <div className="absolute inset-x-3 bottom-12 z-20 mx-auto max-w-xl rounded-2xl border border-green-300/60 bg-neutral-900/95 p-4 text-center shadow-2xl sm:inset-x-8">
          <p className="text-base font-semibold text-white sm:text-lg">{t(question.explain)}</p>
          <button type="button" onClick={(e) => { e.stopPropagation(); okExplain(); }}
            className="mt-3 min-h-11 rounded-lg bg-emerald-600 px-8 py-2 text-base font-black text-white cursor-pointer">
            {t('game.grave.ok')}
          </button>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/65 text-center">
          <p className="text-3xl font-black text-white">{t('game.sirat.paused')}</p>
          <p className="text-base font-semibold text-white/90">
            {t('game.sirat.checkpoint')}: {fmt.format(score)}
          </p>
          <button type="button" onClick={(e) => { e.stopPropagation(); unpause(); }}
            className="min-h-11 rounded-lg bg-white px-5 py-2 text-base font-black text-black cursor-pointer">
            {t('game.sirat.resume')}
          </button>
        </div>
      )}
      {phase === 'video' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-3">
          <video
            src="/video/grave-100.mp4"
            autoPlay
            controls
            playsInline
            aria-label={t('game.grave.video')}
            className="max-h-full w-full max-w-2xl rounded-lg"
            onEnded={() => { markGraveVideo100Seen(); setPhase('won'); }}
          />
          <button type="button" aria-label={t('common.close')} title={t('common.close')}
            onClick={(e) => {
              e.stopPropagation();
              markGraveVideo100Seen();
              setPhase('won');
            }}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      {phase === 'won' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-3">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 p-4 text-center text-white shadow-xl">
            <p className="text-xl font-black">{t('game.grave.win')}</p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.grave.best, score))}
            </p>
            <p className="mt-1 text-base font-semibold">
              {t('game.sirat.checkpoint')}: {fmt.format(score)}
            </p>
            {/* After the video: restart the game or end it. */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); restart(); }}
                className="min-h-12 rounded-lg bg-emerald-600 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.restart')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }}
                className="min-h-12 rounded-lg bg-white/15 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.grave.end')}
              </button>
            </div>
          </div>
        </div>
      )}
      {phase === 'dead' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-3">
          <div className="w-full max-w-lg rounded-2xl bg-neutral-900 p-4 text-center text-white shadow-xl">
            <p className="text-xl font-black">
              {deadReason === 'time' ? t('game.grave.dead.time') : t('game.grave.dead.wrong')}
            </p>
            <p className="mt-1 text-lg font-black text-amber-300">
              {t('game.sirat.highscore')}: {fmt.format(Math.max(shop.grave.best, score))}
            </p>
            <p className="mt-1 text-base font-semibold">
              {t('game.sirat.checkpoint')}: {fmt.format(score)}
            </p>
            <p className="mt-1 text-base">
              {t('game.sirat.dhikr.total')}: <span className="font-black">{fmt.format(dhikr)}</span>
            </p>
            {dhikr < score && (
              <p className="mt-1 text-sm font-semibold text-red-300">
                {t('game.sirat.dhikr.need')} {fmt.format(score)}
              </p>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); useCheckpoint(); }}
                className="min-h-12 rounded-lg bg-emerald-600 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.use.checkpoint')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onMainPage(); }}
                className="min-h-12 rounded-lg bg-white/15 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.main.page')}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); restart(); }}
                className="min-h-12 rounded-lg bg-red-700 px-2 py-2 text-sm font-black text-white cursor-pointer sm:text-base">
                {t('game.sirat.restart')}
              </button>
            </div>
          </div>
        </div>
      )}
      <p className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold text-white/70 sm:text-sm">
        {t('game.grave.keys')}
      </p>
    </div>
  );
};
