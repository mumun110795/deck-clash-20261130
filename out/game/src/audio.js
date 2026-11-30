// Original WebAudio synth: every sound is generated, no audio files.
// The context starts on the first user gesture (a key press), as browsers
// require. Each effect is a small envelope of oscillators and noise.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freqFrom, freqTo, duration, type, volume, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + duration);
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noise(duration, volume, filterFreq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(t0);
}

export const sfx = {
  /** Whoosh of a swung limb or blade. Pitch rises for faster moves. */
  swing(speed = 1) {
    noise(0.12, 0.25, 900 * speed);
    tone(300 * speed, 90, 0.1, 'sine', 0.08);
  },
  /** Thock of a landed hit; strength 0..1 scales weight. */
  hit(strength = 0.4) {
    tone(160, 45, 0.14 + strength * 0.12, 'triangle', 0.5);
    noise(0.08, 0.3 + strength * 0.3, 500);
  },
  /** Tick of a blocked hit. */
  block() {
    tone(900, 700, 0.05, 'square', 0.12);
    noise(0.05, 0.15, 2400);
  },
  /** Rising charge while an ultimate winds up. */
  charge() {
    tone(120, 880, 0.45, 'sawtooth', 0.12);
    tone(60, 440, 0.45, 'triangle', 0.15);
  },
  /** Deep boom for the K.O. */
  ko() {
    tone(110, 28, 0.8, 'sine', 0.8);
    noise(0.5, 0.4, 160);
    tone(55, 24, 1.0, 'triangle', 0.5, 0.05);
  },
  /** Menu click. */
  click() {
    tone(660, 660, 0.05, 'square', 0.1);
  },
  /** Round bell: two bright dings. */
  bell() {
    tone(1240, 1240, 0.25, 'sine', 0.2);
    tone(1240, 1240, 0.4, 'sine', 0.2, 0.3);
  },
};
