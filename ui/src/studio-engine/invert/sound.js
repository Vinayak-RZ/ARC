/** Loops one cycle of a wave through the speakers, at the frequency given. */
export function player() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  const ctx = new Audio();
  const volume = ctx.createGain();
  volume.gain.value = 0.12;
  volume.connect(ctx.destination);
  let source = null;
  return {
    play(y, hertz) {
      ctx.resume?.();
      const length = Math.round(ctx.sampleRate / hertz);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const peak = y.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
      for (let n = 0; n < length; n += 1) data[n] = y[Math.floor((n / length) * y.length)] / peak;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      // Cross-fade, so that turning a slider does not click.
      const fade = ctx.createGain();
      const now = ctx.currentTime;
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(1, now + 0.012);
      node.connect(fade);
      fade.connect(volume);
      node.start();
      if (source) {
        source.fade.gain.setValueAtTime(source.fade.gain.value, now);
        source.fade.gain.linearRampToValueAtTime(0, now + 0.012);
        source.node.stop(now + 0.02);
      }
      source = { node, fade };
    },
    close() {
      source?.node.stop();
      source = null;
      ctx.close();
    },
  };
}
