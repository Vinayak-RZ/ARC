import { RATE } from "./model.js";

/** One second of signal is only a few hertz, too low to hear, so it is played this much faster. */
export const SPEED = 100;

/** Loops the signal through the speakers. `play` again with a new signal to change the sound. */
export function player() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  const ctx = new Audio();
  const volume = ctx.createGain();
  volume.gain.value = 0.15;
  volume.connect(ctx.destination);
  let source = null;
  return {
    play(y) {
      ctx.resume?.();
      const length = Math.round(ctx.sampleRate / SPEED);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const peak = y.reduce((m, v) => Math.max(m, Math.abs(v)), 1);
      for (let i = 0; i < length; i += 1) data[i] = y[Math.floor((i / length) * RATE)] / peak;
      const next = ctx.createBufferSource();
      next.buffer = buffer;
      next.loop = true;
      // Fade from the old sound to the new over a few milliseconds, so that turning a slider does not click.
      const fade = ctx.createGain();
      const now = ctx.currentTime;
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(1, now + 0.012);
      next.connect(fade);
      fade.connect(volume);
      next.start();
      if (source) {
        source.fade.gain.setValueAtTime(source.fade.gain.value, now);
        source.fade.gain.linearRampToValueAtTime(0, now + 0.012);
        source.node.stop(now + 0.02);
      }
      source = { node: next, fade };
    },
    close() {
      source?.node.stop();
      source = null;
      ctx.close();
    },
  };
}
