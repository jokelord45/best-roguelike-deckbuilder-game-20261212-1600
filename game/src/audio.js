// Tiny WebAudio synth: card whooshes, hits and chimes with no audio files.
// Created lazily on the first user gesture so browsers allow it to start.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function tone(freq, dur, type, gain, slideTo) {
  if (!enabled) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}

export const sfx = {
  card: () => tone(620, 0.12, 'triangle', 0.12, 940),
  hit: () => tone(160, 0.16, 'sawtooth', 0.16, 70),
  block: () => tone(320, 0.14, 'square', 0.08, 240),
  hurt: () => tone(220, 0.22, 'sawtooth', 0.18, 90),
  heal: () => { tone(520, 0.18, 'sine', 0.12); setTimeout(() => tone(780, 0.22, 'sine', 0.12), 90); },
  gold: () => { tone(990, 0.1, 'square', 0.07); setTimeout(() => tone(1320, 0.16, 'square', 0.07), 80); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.14), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.14), i * 170)),
  click: () => tone(440, 0.06, 'triangle', 0.08),
};
