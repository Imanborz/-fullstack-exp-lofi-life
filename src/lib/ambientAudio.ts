// Ambient sound synthesis with WebAudio — every sound is generated in the
// browser, so there are no audio files, licences or downloads involved.
// (Replaces the old multi-MB .wav loops in public/sounds.)

import { perceptualGain } from './volumeCurve';

export const SOUND_LABELS: Record<string, string> = {
  rain: 'Rain', thunder: 'Thunder', wind: 'Wind', fireplace: 'Fireplace',
  birds: 'Birds outside', crickets: 'Crickets', waves: 'Waves',
  crowd: 'Crowd murmur', ball: 'Ball sounds', train: 'Train',
  city: 'City murmur', hum: 'Room hum', flicker: 'Flickering lights',
  pages: 'Page turns', kitchen: 'Kitchen sounds', forest: 'Forest',
  pool: 'Pool water',
};

interface Channel { gain: GainNode; stop: () => void; intensity: number; }

// Per-sound trim applied on top of the perceptual slider curve, so even a
// 100% slider stays a gentle background bed (never full-scale harshness).
// Combined with the curve: 1% is inaudible, 25% a soft background, 50%
// gentle, 100% present but calm. Only storm-intensity rooms get harder.
const SOUND_TRIM: Record<string, number> = {
  rain: 0.55, thunder: 0.7, wind: 0.45, fireplace: 0.5, birds: 0.6,
  crickets: 0.6, waves: 0.5, crowd: 0.45, ball: 0.5, train: 0.45,
  city: 0.45, hum: 0.6, flicker: 0.6, pages: 0.5, kitchen: 0.55,
  forest: 0.45, pool: 0.45,
};
const trimFor = (id: string) => SOUND_TRIM[id] ?? 0.4;

class AmbientEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private channels = new Map<string, Channel>();
  private noiseBuffer: AudioBuffer | null = null;

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = perceptualGain(0.75) * 0.9;
      // Gentle limiter so several sounds at 100% don't clip.
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      this.master.connect(limiter);
      limiter.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { // pinkish noise
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = (last * 3 + w * 0.25) * 0.7;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setMaster(volume01: number, muted: boolean) {
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : perceptualGain(volume01) * 0.9, this.ctx.currentTime, 0.05);
  }

  isPlaying(id: string) { return this.channels.has(id); }

  setVolume(id: string, volume01: number) {
    const ch = this.channels.get(id);
    if (ch && this.ctx) ch.gain.gain.setTargetAtTime(perceptualGain(volume01) * trimFor(id), this.ctx.currentTime, 0.05);
  }

  stop(id: string) {
    const ch = this.channels.get(id);
    if (ch) { ch.stop(); this.channels.delete(id); }
  }

  stopAll() { [...this.channels.keys()].forEach((id) => this.stop(id)); }

  // intensity 0..1: calm rooms ~0.25 (soft white-noise bed), sports ~0.45,
  // thunderstorm/storm rooms 1 (heavier rain, real thunder). Crossing the
  // calm/storm boundary restarts the channel with the other variant.
  start(id: string, volume01: number, intensity = 0.25) {
    const existing = this.channels.get(id);
    if (existing) {
      if (Math.abs(existing.intensity - intensity) < 0.4) { this.setVolume(id, volume01); return; }
      this.stop(id);
    }
    const storm = intensity > 0.7;
    const ctx = this.ensure();
    const out = ctx.createGain();
    out.gain.value = perceptualGain(volume01) * trimFor(id);
    out.connect(this.master!);
    const nodes: AudioNode[] = [out];
    const timers: number[] = [];
    const noise = (type: BiquadFilterType, freq: number, q = 0.6, gain = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      src.playbackRate.value = 0.85 + Math.random() * 0.3;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(out); src.start();
      nodes.push(src, f, g);
      return { src, f, g };
    };
    const lfo = (target: AudioParam, rate: number, depth: number, base?: number) => {
      const o = ctx.createOscillator(); o.frequency.value = rate;
      const g = ctx.createGain(); g.gain.value = depth;
      if (base !== undefined) target.value = base;
      o.connect(g).connect(target); o.start(); nodes.push(o, g);
    };
    const every = (minMs: number, maxMs: number, fn: () => void) => {
      const tick = () => { fn(); timers.push(window.setTimeout(tick, minMs + Math.random() * (maxMs - minMs))); };
      timers.push(window.setTimeout(tick, 300 + Math.random() * minMs));
    };
    const burst = (freq: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass') => {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
      src.playbackRate.value = 0.7 + Math.random() * 0.6;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 1.2;
      const g = ctx.createGain(); const t = ctx.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(g).connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
    };
    const tone = (freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number) => {
      const o = ctx.createOscillator(); o.type = type; const t = ctx.currentTime;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
    };

    switch (id) {
      case 'rain': {
        // Gentle patter on a window: soft lowpassed bed, no hiss, sparse
        // droplet ticks. Heavy variant only in storm rooms.
        if (storm) {
          const a = noise('lowpass', 1100, 0.4, 0.7);
          noise('highpass', 4000, 0.4, 0.035);
          lfo(a.g.gain, 0.05, 0.1, 0.7);
          every(150, 600, () => burst(2800 + Math.random() * 2200, 0.04, 0.04, 'highpass'));
        } else {
          const a = noise('lowpass', 720, 0.4, 0.48);
          noise('bandpass', 1300, 0.6, 0.05);
          lfo(a.g.gain, 0.04, 0.06, 0.48);
          every(450, 1800, () => burst(2600 + Math.random() * 1800, 0.03, 0.022, 'highpass'));
        }
        break;
      }
      case 'thunder':
        // Only assigned to thunderstorm-type rooms. Distant, infrequent.
        noise('lowpass', 180, 0.5, 0.06);
        every(12000, 30000, () => { burst(65, 3.2, 0.38, 'lowpass'); burst(110, 1.8, 0.18, 'lowpass'); });
        break;
      case 'wind': {
        // Slow breathing breeze: 12-20s LFO periods, low cutoff, low gain.
        const base = storm ? 0.42 : 0.3;
        const a = noise('bandpass', 340, 0.5, base);
        lfo(a.f.frequency, 0.07, storm ? 140 : 85, 340);
        lfo(a.g.gain, 0.05, base * 0.35, base);
        break;
      }
      case 'fireplace':
        noise('lowpass', 380, 0.5, 0.34);
        every(280, 1300, () => burst(800 + Math.random() * 1600, 0.05, 0.045));
        every(3000, 9000, () => burst(260, 0.16, 0.07, 'lowpass'));
        break;
      case 'birds':
        noise('bandpass', 700, 0.4, 0.015);
        every(4000, 12000, () => {
          const f = 2400 + Math.random() * 1600;
          tone(f, 0.15, 0.018, 'sine', f * (1.12 + Math.random() * 0.25));
          if (Math.random() > 0.6) setTimeout(() => tone(f * 1.08, 0.11, 0.014, 'sine', f * 0.92), 220);
        });
        break;
      case 'crickets': {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 4200;
        const g = ctx.createGain(); g.gain.value = 0;
        const pulse = ctx.createOscillator(); pulse.type = 'square'; pulse.frequency.value = 11;
        const pg = ctx.createGain(); pg.gain.value = 0.006;
        pulse.connect(pg).connect(g.gain);
        o.connect(g).connect(out); o.start(); pulse.start();
        nodes.push(o, g, pulse, pg);
        noise('lowpass', 500, 0.5, 0.02);
        break;
      }
      case 'waves': {
        const a = noise('lowpass', 540, 0.5, 0.42);
        lfo(a.g.gain, 0.07, 0.17, 0.42);
        lfo(a.f.frequency, 0.07, 150, 540);
        break;
      }
      case 'crowd': {
        const a = noise('bandpass', 540, 0.7, 0.22);
        noise('bandpass', 1050, 1.2, 0.04);
        lfo(a.g.gain, 0.04, 0.06, 0.22);
        every(6000, 16000, () => burst(480 + Math.random() * 420, 0.8, 0.035));
        break;
      }
      case 'ball':
        noise('bandpass', 540, 0.6, 0.02);
        every(2600, 7000, () => { tone(92, 0.15, 0.16, 'sine', 58); burst(650, 0.06, 0.035); });
        every(16000, 32000, () => burst(1750, 0.22, 0.014, 'highpass')); // far-off whistle
        break;
      case 'train': {
        const a = noise('lowpass', 260, 0.6, 0.4);
        lfo(a.g.gain, 0.5, 0.05, 0.4);
        every(880, 960, () => { burst(165, 0.08, 0.09, 'lowpass'); setTimeout(() => burst(165, 0.08, 0.07, 'lowpass'), 140); });
        break;
      }
      case 'city':
        noise('lowpass', 350, 0.5, 0.22);
        noise('bandpass', 900, 0.8, 0.02);
        every(8000, 20000, () => burst(280 + Math.random() * 260, 1.2, 0.03, 'lowpass'));
        break;
      case 'hum': case 'flicker': {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 340;
        const g = ctx.createGain(); g.gain.value = id === 'hum' ? 0.01 : 0.004;
        o.connect(f).connect(g).connect(out); o.start(); nodes.push(o, f, g);
        if (id === 'flicker') every(5000, 14000, () => {
          g.gain.setTargetAtTime(0.02, ctx.currentTime, 0.01);
          setTimeout(() => g.gain.setTargetAtTime(0.004, ctx.currentTime, 0.04), 80 + Math.random() * 120);
          burst(3000, 0.04, 0.014, 'highpass');
        });
        break;
      }
      case 'pages':
        // No noise bed at all — just an occasional soft page swish.
        every(12000, 25000, () => {
          burst(1350, 0.5, 0.045, 'bandpass');
          if (Math.random() > 0.7) setTimeout(() => burst(1200, 0.4, 0.028, 'bandpass'), 650);
        });
        break;
      case 'kitchen':
        noise('lowpass', 650, 0.5, 0.035);
        every(1200, 4000, () => burst(460 + Math.random() * 560, 0.09, 0.03, 'bandpass')); // simmer bubbles
        every(12000, 30000, () => tone(1800 + Math.random() * 800, 0.3, 0.014, 'triangle')); // soft clink
        break;
      case 'forest': {
        const a = noise('bandpass', 640, 0.5, 0.14);
        lfo(a.g.gain, 0.04, 0.05, 0.14);
        every(5000, 14000, () => tone(2500 + Math.random() * 1200, 0.13, 0.016, 'sine', 3000));
        break;
      }
      case 'pool': {
        const a = noise('bandpass', 800, 0.7, 0.18);
        lfo(a.g.gain, 0.09, 0.06, 0.18);
        every(3000, 9000, () => burst(1100 + Math.random() * 800, 0.2, 0.03, 'bandpass'));
        break;
      }
      default:
        noise('lowpass', 600, 0.5, 0.15);
    }

    this.channels.set(id, {
      gain: out,
      intensity,
      stop: () => {
        timers.forEach((t) => clearTimeout(t));
        try { out.gain.setTargetAtTime(0, ctx.currentTime, 0.08); } catch { /* noop */ }
        setTimeout(() => nodes.forEach((n) => { try { (n as AudioBufferSourceNode).stop?.(); } catch { /* noop */ } try { n.disconnect(); } catch { /* noop */ } }), 350);
      },
    });
  }
}

export const ambientEngine = new AmbientEngine();
