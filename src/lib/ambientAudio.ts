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

interface Channel { gain: GainNode; stop: () => void; }

class AmbientEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private channels = new Map<string, Channel>();
  private noiseBuffer: AudioBuffer | null = null;

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = perceptualGain(0.8) * 0.9;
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
    if (ch && this.ctx) ch.gain.gain.setTargetAtTime(perceptualGain(volume01), this.ctx.currentTime, 0.05);
  }

  stop(id: string) {
    const ch = this.channels.get(id);
    if (ch) { ch.stop(); this.channels.delete(id); }
  }

  stopAll() { [...this.channels.keys()].forEach((id) => this.stop(id)); }

  start(id: string, volume01: number) {
    if (this.channels.has(id)) { this.setVolume(id, volume01); return; }
    const ctx = this.ensure();
    const out = ctx.createGain();
    out.gain.value = perceptualGain(volume01);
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
        const a = noise('lowpass', 1400, 0.4, 0.55);
        noise('highpass', 3500, 0.4, 0.10);
        lfo(a.g.gain, 0.07, 0.10, 0.55);
        every(120, 700, () => burst(2500 + Math.random() * 2500, 0.05, 0.05, 'highpass'));
        break;
      }
      case 'thunder':
        noise('lowpass', 220, 0.5, 0.16);
        every(7000, 18000, () => { burst(70, 2.8, 0.9, 'lowpass'); burst(120, 1.6, 0.4, 'lowpass'); });
        break;
      case 'wind': {
        const a = noise('bandpass', 500, 0.8, 0.5);
        lfo(a.f.frequency, 0.06, 260, 520);
        lfo(a.g.gain, 0.045, 0.22, 0.5);
        break;
      }
      case 'fireplace':
        noise('lowpass', 480, 0.5, 0.4);
        every(90, 650, () => burst(900 + Math.random() * 2200, 0.06, 0.16));
        every(1500, 5000, () => burst(300, 0.18, 0.22, 'lowpass'));
        break;
      case 'birds':
        noise('bandpass', 900, 0.4, 0.05);
        every(900, 4200, () => {
          const f = 2400 + Math.random() * 1800;
          tone(f, 0.16, 0.055, 'sine', f * (1.15 + Math.random() * 0.3));
          if (Math.random() > 0.5) setTimeout(() => tone(f * 1.1, 0.12, 0.045, 'sine', f * 0.9), 190);
        });
        break;
      case 'crickets': {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 4400;
        const g = ctx.createGain(); g.gain.value = 0;
        const pulse = ctx.createOscillator(); pulse.type = 'square'; pulse.frequency.value = 13;
        const pg = ctx.createGain(); pg.gain.value = 0.016;
        pulse.connect(pg).connect(g.gain);
        o.connect(g).connect(out); o.start(); pulse.start();
        nodes.push(o, g, pulse, pg);
        noise('lowpass', 600, 0.5, 0.05);
        break;
      }
      case 'waves': {
        const a = noise('lowpass', 700, 0.5, 0.5);
        lfo(a.g.gain, 0.09, 0.32, 0.5);
        lfo(a.f.frequency, 0.09, 260, 700);
        break;
      }
      case 'crowd': {
        const a = noise('bandpass', 650, 0.7, 0.34);
        noise('bandpass', 1200, 1.4, 0.10);
        lfo(a.g.gain, 0.05, 0.14, 0.34);
        every(2500, 8000, () => burst(500 + Math.random() * 500, 0.7, 0.10));
        break;
      }
      case 'ball':
        noise('bandpass', 600, 0.6, 0.06);
        every(1100, 3800, () => { tone(95, 0.16, 0.5, 'sine', 55); burst(700, 0.07, 0.10); });
        every(6000, 14000, () => burst(1800, 0.25, 0.06, 'highpass')); // distant whistle-ish
        break;
      case 'train': {
        const a = noise('lowpass', 320, 0.6, 0.55);
        lfo(a.g.gain, 0.8, 0.10, 0.55);
        every(750, 850, () => { burst(180, 0.09, 0.25, 'lowpass'); setTimeout(() => burst(180, 0.09, 0.2, 'lowpass'), 130); });
        break;
      }
      case 'city':
        noise('lowpass', 420, 0.5, 0.30);
        noise('bandpass', 1000, 0.8, 0.05);
        every(4000, 11000, () => burst(300 + Math.random() * 300, 1.1, 0.07, 'lowpass'));
        break;
      case 'hum': case 'flicker': {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        const g = ctx.createGain(); g.gain.value = id === 'hum' ? 0.028 : 0.012;
        o.connect(f).connect(g).connect(out); o.start(); nodes.push(o, f, g);
        if (id === 'flicker') every(1800, 7000, () => {
          g.gain.setTargetAtTime(0.07, ctx.currentTime, 0.01);
          setTimeout(() => g.gain.setTargetAtTime(0.012, ctx.currentTime, 0.03), 90 + Math.random() * 160);
          burst(3200, 0.05, 0.05, 'highpass');
        });
        break;
      }
      case 'pages':
        noise('lowpass', 900, 0.5, 0.035);
        every(3500, 10000, () => burst(1600, 0.45, 0.11, 'bandpass'));
        break;
      case 'kitchen':
        noise('lowpass', 800, 0.5, 0.07);
        every(500, 2400, () => burst(500 + Math.random() * 700, 0.10, 0.08, 'bandpass')); // simmer bubbles
        every(6000, 15000, () => tone(1900 + Math.random() * 900, 0.35, 0.035, 'triangle')); // soft clink
        break;
      case 'forest': {
        const a = noise('bandpass', 750, 0.5, 0.22);
        lfo(a.g.gain, 0.05, 0.10, 0.22);
        every(1600, 6000, () => tone(2600 + Math.random() * 1400, 0.14, 0.035, 'sine', 3200));
        break;
      }
      case 'pool': {
        const a = noise('bandpass', 950, 0.7, 0.30);
        lfo(a.g.gain, 0.13, 0.13, 0.30);
        every(900, 3500, () => burst(1200 + Math.random() * 900, 0.22, 0.07, 'bandpass'));
        break;
      }
      default:
        noise('lowpass', 700, 0.5, 0.25);
    }

    this.channels.set(id, {
      gain: out,
      stop: () => {
        timers.forEach((t) => clearTimeout(t));
        try { out.gain.setTargetAtTime(0, ctx.currentTime, 0.08); } catch { /* noop */ }
        setTimeout(() => nodes.forEach((n) => { try { (n as AudioBufferSourceNode).stop?.(); } catch { /* noop */ } try { n.disconnect(); } catch { /* noop */ } }), 350);
      },
    });
  }
}

export const ambientEngine = new AmbientEngine();
