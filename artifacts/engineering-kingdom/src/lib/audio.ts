/**
 * Candy Tower audio helpers — pure Web Audio API, zero network requests.
 * All sounds are programmatically synthesised so the app stays offline-capable.
 *
 * Every function is a no-op when the AudioContext cannot be created (e.g. in
 * test environments) or when the user preference is off.
 */

let _ctx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (typeof AudioContext === 'undefined' && typeof (window as any).webkitAudioContext === 'undefined') return null;
  if (!_ctx) {
    try {
      const Ctor = AudioContext ?? (window as any).webkitAudioContext;
      _ctx = new Ctor();
    } catch { return null; }
  }
  return _ctx;
}

/** Satisfying "click-snap" — played when a member snaps into place. */
export function playSnap(): void {
  try {
    const c = ctx(); if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.connect(gain); gain.connect(c.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(550, c.currentTime + 0.07);
    gain.gain.setValueAtTime(0.28, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.12);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + 0.12);
  } catch { /* AudioContext suspended or unavailable */ }
}

/** Bubbly "pop" — played when a member is deleted. */
export function playDelete(): void {
  try {
    const c = ctx(); if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const frames = Math.floor(c.sampleRate * 0.14);
    const buf = c.createBuffer(1, frames, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2.5) * 0.6;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 350;
    filter.Q.value = 0.8;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.5, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.14);
    src.connect(filter); filter.connect(gain); gain.connect(c.destination);
    src.start(); src.stop(c.currentTime + 0.14);
  } catch {}
}

/**
 * Whoosh sweep — played on Undo. Frequency descends so it feels like
 * "going back".
 */
export function playUndo(): void {
  try {
    const c = ctx(); if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.connect(gain); gain.connect(c.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, c.currentTime + 0.22);
    gain.gain.setValueAtTime(0.18, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.24);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + 0.24);
  } catch {}
}

/**
 * Rising chime — played when the safety factor crosses above 1.5 (good build).
 */
export function playSuccess(): void {
  try {
    const c = ctx(); if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const notes = [523, 659, 784]; // C5 E5 G5
    notes.forEach((freq, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.connect(gain); gain.connect(c.destination);
      osc.type = 'sine';
      const t0 = c.currentTime + i * 0.12;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.18, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.start(t0);
      osc.stop(t0 + 0.35);
    });
  } catch {}
}
