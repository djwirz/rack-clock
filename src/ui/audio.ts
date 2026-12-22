// The 10-second beep. Browsers only start audio after a tap, so the context is made and resumed
// on taps and the tone is a plain oscillator: no files, no network.
let ctx: AudioContext | null = null;

/** Call from a tap. Safe to call any number of times, and where there is no audio. */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** One short tone; nothing if audio is unavailable or has not been unlocked. */
export function beep(): void {
  if (ctx === null || ctx.state !== 'running') return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.4);
}
