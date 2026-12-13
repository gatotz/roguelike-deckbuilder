// Ember Pact — tiny WebAudio bleeps. No audio files: every sound is a
// short oscillator blip, started only after the first user gesture.

let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ac();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function blip(freq, dur, type = 'sine', vol = 0.08, when = 0) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, c.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + when);
    o.stop(c.currentTime + when + dur + 0.02);
  } catch { /* audio is decoration */ }
}

export const sfx = {
  play: () => blip(520, 0.09, 'triangle', 0.07),
  hit: () => { blip(180, 0.12, 'sawtooth', 0.06); blip(90, 0.14, 'square', 0.04, 0.02); },
  hurt: () => blip(140, 0.18, 'sawtooth', 0.07),
  block: () => blip(300, 0.08, 'sine', 0.06),
  draw: () => blip(660, 0.05, 'sine', 0.04),
  pick: () => { blip(440, 0.07, 'triangle', 0.06); blip(660, 0.09, 'triangle', 0.06, 0.06); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.16, 'triangle', 0.07, i * 0.09)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => blip(f, 0.2, 'sine', 0.07, i * 0.12)); },
  click: () => blip(700, 0.04, 'sine', 0.04),
};
