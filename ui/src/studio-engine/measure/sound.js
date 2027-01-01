/** The hum a bridge makes in headphones: louder the further from balance, and silent at balance. */
export function hum() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  const ctx = new Audio();
  const tone = ctx.createOscillator();
  const volume = ctx.createGain();
  tone.frequency.value = 520;
  volume.gain.value = 0;
  tone.connect(volume);
  volume.connect(ctx.destination);
  tone.start();
  return {
    set(loud) {
      ctx.resume?.();
      volume.gain.setTargetAtTime(0.12 * loud * loud, ctx.currentTime, 0.03);
    },
    close() {
      ctx.close();
    },
  };
}
