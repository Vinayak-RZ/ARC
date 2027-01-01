/* The sound graph: song + noise + whistle, then sampler, low-pass, high-pass and the speakers. */
import holdUrl from "./hold-worklet.js?url&no-inline";
import { ALL, hpOn, lpOn } from "./model.js";
import { noiseBuffer, render, STEMS, TUNES } from "./tunes.js";

/** One player for one visit to the view. Nothing is made until `play`; `close` ends it for good. */
export function createSound() {
  let ctx = null, n = null, building = null, sources = [], turn = 0;
  const stems = {};
  const biquad = (type, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; return f; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const analyser = (size) => { const a = ctx.createAnalyser(); a.fftSize = size; return a; };

  async function build() {
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule(holdUrl);
    n = { stem: STEMS.map(() => gain(1)), level: STEMS.map(() => analyser(1024)), song: gain(1), noise: gain(0), whistle: gain(0), mix: gain(1),
      hold: new AudioWorkletNode(ctx, "hold", { channelCount: 1, channelCountMode: "explicit", outputChannelCount: [1] }),
      lp: [biquad("lowpass", -5.3), biquad("lowpass", 2.3)], hp: [biquad("highpass", -5.3), biquad("highpass", 2.3)], wet: gain(1), dry: gain(0), vol: gain(0),
      seen: analyser(4096), plain: analyser(4096), limit: ctx.createDynamicsCompressor() };
    for (const a of [n.seen, n.plain]) { a.smoothingTimeConstant = 0.75; a.minDecibels = -95; a.maxDecibels = -22; }
    n.stem.forEach((g, i) => { g.connect(n.song); g.connect(n.level[i]); });
    const hiss = ctx.createBufferSource(); hiss.buffer = noiseBuffer(ctx, 3); hiss.loop = true; hiss.connect(n.noise); hiss.start();
    const tone = ctx.createOscillator(); tone.frequency.value = 6500; tone.connect(n.whistle); tone.start();
    for (const g of [n.song, n.noise, n.whistle]) g.connect(n.mix);
    n.mix.connect(n.hold).connect(n.lp[0]).connect(n.lp[1]).connect(n.hp[0]).connect(n.hp[1]).connect(n.wet);
    n.song.connect(n.plain); n.song.connect(n.dry);
    const sum = gain(1); n.wet.connect(sum); n.dry.connect(sum); sum.connect(n.seen);
    n.limit.threshold.value = -8; n.limit.ratio.value = 8; sum.connect(n.vol).connect(n.limit).connect(ctx.destination);
  }

  const end = () => { ctx?.close().catch(() => {}); ctx = n = building = null; };

  return {
    /** Starts the tune. True when it is sounding, false if something else was pressed meanwhile; throws if the browser cannot. */
    async play(id) {
      const mine = ++turn;
      try {
        building ||= build();
        await building;
        await ctx?.resume();
        if (mine !== turn) return false;
        stems[id] ||= render(TUNES[id], ctx.sampleRate);
        const tune = await stems[id];
        if (mine !== turn) return false;
        sources.forEach((s) => s.stop());
        const when = ctx.currentTime + 0.05;
        sources = tune.map((d, i) => {
          const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0);
          const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(n.stem[i]); s.start(when);
          return s;
        });
        return true;
      } catch (error) {
        if (mine !== turn) return false;
        delete stems[id];
        sources = [];
        end();
        throw error;
      }
    },
    apply(set, playing) {
      if (!n) return;
      const to = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.02);
      n.lp.forEach((f) => to(f.frequency, lpOn(set) ? set.lp : 22000));
      n.hp.forEach((f) => to(f.frequency, hpOn(set) ? set.hp : 5));
      to(n.noise.gain, set.noise ** 2 * 0.35); to(n.whistle.gain, set.whistle * 0.09);
      // "All" means the speakers' own rate, which is often 48 000, not 44 100.
      n.hold.parameters.get("fs").setValueAtTime(set.fs < ALL ? set.fs : ctx.sampleRate, ctx.currentTime);
      n.stem.forEach((g, i) => to(g.gain, set.on[i] ? 1 : 0));
      to(n.wet.gain, set.before ? 0 : 1); to(n.dry.gain, set.before ? 1 : 0); to(n.vol.gain, playing ? set.vol ** 2 * 1.5 : 0);
    },
    /** Fades out (through `apply`), then lets the notes go. */
    stop() {
      turn += 1;
      const old = sources;
      sources = [];
      setTimeout(() => old.forEach((s) => s.stop()), 150);
    },
    close() {
      turn += 1;
      sources = [];
      end();
    },
    /** What the pictures are drawn from, or null before the first Play. */
    get nodes() { return n; },
    get rate() { return ctx?.sampleRate || ALL; },
  };
}
