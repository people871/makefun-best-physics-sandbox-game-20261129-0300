// TIMBERFALL audio — tiny synthesised WebAudio blips. No audio files, no
// network: every sound is an oscillator + a gain envelope made on the spot.
// AudioContext is created lazily on the first sound so headless runs and
// autoplay policies never throw.
let ctx = null;

function audio(state) {
  if (state && state.muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(state, freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  const ac = audio(state);
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  } catch { /* sound is decoration; never break the game */ }
}

/** Short placement blip, pitch follows the tool. */
export function blip(state, freq = 600) {
  tone(state, freq, 0.09, 'triangle', 0.1, freq * 1.4);
}

/** Wooden snap: a short noise-ish burst (two detuned squares). */
export function snapSound(state) {
  tone(state, 180, 0.12, 'square', 0.08, 60);
  tone(state, 90, 0.18, 'sawtooth', 0.06, 40);
}

/** Collapse rumble: a low slide down. */
export function rumble(state) {
  tone(state, 120, 0.7, 'sawtooth', 0.07, 45);
}

/** Win chime: three rising notes when a structure holds. */
export function chime(state) {
  tone(state, 523, 0.16, 'sine', 0.1);
  setTimeout(() => tone(state, 659, 0.16, 'sine', 0.1), 140);
  setTimeout(() => tone(state, 784, 0.3, 'sine', 0.1), 280);
}
