import { RATE } from "./model.js";

/** One second of signal is only a few hertz, too low to hear, so it is played this much faster. */
export const SPEED = 40;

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
      next.connect(volume);
      next.start();
      source?.stop();
      source = next;
    },
    close() {
      source?.stop();
      source = null;
      ctx.close();
    },
  };
}
