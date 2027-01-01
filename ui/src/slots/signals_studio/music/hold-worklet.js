/* The sampler: keeps one moment of the sound and holds it until the next sample is due. Loaded as an audio worklet. */
registerProcessor("hold", class extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: "fs", defaultValue: 44100, automationRate: "k-rate" }];
  }

  constructor() {
    super();
    this.p = 1;
    this.h = 0;
  }

  process(inputs, outputs, parameters) {
    const a = inputs[0][0], b = outputs[0][0], r = parameters.fs[0] / sampleRate;
    if (!a) { b.fill(0); return true; }
    if (r >= 0.99) { b.set(a); return true; }
    for (let k = 0; k < b.length; k += 1) {
      this.p += r;
      if (this.p >= 1) { this.p -= 1; this.h = a[k]; }
      b[k] = this.h;
    }
    return true;
  }
});
