// Help content for the Signals Studio, one topic per view plus one for the results card. Same shape
// as slots/digital_studio/help.js: a title, a one-line intro, then `params` (what a value is and
// what moving it does) and/or a few `bullets`. Parameters stay near 30-50 words, topics under ~120.

const p = (name, unit, means, up, down) => ({ sym: null, name, unit, means, up, down });

export const HELP = {
  results: {
    title: "Results",
    intro: "Every number here is recomputed as you change the controls.",
    bullets: [
      "Verified: an independent solver recomputed the number and it matched.",
      "Unchecked: no solver covers it, so it comes from the view's own formula. Hover the tag for the reason.",
      "Hz readouts follow the f / ω switch in the toolbar. The check still runs in Hz.",
    ],
  },
  convolution: {
    title: "Continuous convolution",
    intro: "Flip h, slide it by t, multiply with x and take the area. That area is y(t).",
    params: [
      p("Time t", "s", "Where the flipped h(t − τ) sits. y(t) is the area of the product at this position.", "h slides right and the overlap changes, tracing out the output curve.", "h slides left. With no overlap, y(t) = 0."),
      p("Width w", "s", "How wide a pulse is. The exponential uses its decay rate a = 1/w instead.", "More area, so y(t) is longer and larger.", "A shorter, smaller output."),
      p("Shift t₀", "s", "Delays a signal. A positive shift moves it right.", "y(t) is delayed by the same amount: shifts add.", "y(t) starts earlier by the same amount."),
    ],
  },
  convolution_dt: {
    title: "Discrete convolution",
    intro: "y[n] = Σ x[k] h[n − k]: line up the flipped h, multiply the stems that overlap and add.",
    params: [
      p("Output index n", "", "Which output sample is being built. Only stems that overlap contribute.", "The flipped h moves right. y[n] is 0 once nothing overlaps.", "The flipped h moves left."),
      p("Start index k", "", "The index of the first value you typed for x or h.", "That sequence is delayed, and y shifts later by the same amount.", "That sequence starts earlier."),
    ],
    bullets: [
      "Type values separated by commas, such as 1, 2, 1. The output has len(x) + len(h) − 1 samples, and Σy = Σx · Σh.",
      "Or type each sequence as a formula in n, such as 0.8^n*u(n) or u(n)-u(n-5), sampled over a range of n. A sequence that goes on is cut at the end of the range.",
      "Step and Play move n one sample at a time; the products that overlap are added up below the plot.",
    ],
  },
  series: {
    title: "Fourier series",
    intro: "A periodic wave is a sum of harmonics of f₀ = 1/T. The plots show the partial sum and its spectrum.",
    params: [
      p("Harmonics N", "", "How many harmonics are added into the partial sum.", "A closer fit with sharper corners. A jump keeps about 9% overshoot (Gibbs) however large N gets.", "A rounder, smoother approximation."),
      p("Duty cycle d", "", "The fraction of each period a pulse train is high.", "More DC. The first spectrum null moves down to n = 1/d.", "A narrower pulse. Its energy spreads over many more harmonics."),
      p("Cutoff f_{c}", "Hz", "The corner frequency of the RC filter the wave passes through.", "More harmonics get through, so the output looks more like the input.", "A low-pass rounds the wave more. A high-pass removes more of it."),
    ],
  },
  transform: {
    title: "Fourier transform",
    intro: "X(f) shows how much of each frequency x(t) contains. Reshape the signal and watch the spectrum respond.",
    params: [
      p("Width w", "s", "How wide the pulse is in time.", "Wider in time means narrower in frequency: X(f) becomes a tall, thin peak.", "A narrow pulse spreads over a wide band. A very short one is nearly flat."),
      p("Shift t₀", "s", "Delays the signal in time.", "|X(f)| does not change. Only the phase tilts, by −2πf·t₀.", "The magnitude is still the same, and the phase tilts the other way."),
      p("Carrier f_{c}", "Hz", "Multiplying by cos(2πf_{c}t) is amplitude modulation.", "The spectrum splits into two half-height copies at ±f_{c}, further apart.", "The copies move closer and overlap once f_{c} is below the signal's bandwidth."),
    ],
  },
  laplace: {
    title: "Poles and zeros",
    intro: "H(s) is set by its poles and zeros. Drag them on the s-plane and watch the step response.",
    params: [
      p("Real part σ", "", "How far left or right the selected pole or zero sits.", "A pole moves right: slower decay, and past 0 the response grows.", "A pole moves left and decays faster."),
      p("Imag part ω", "rad/s", "The height above the axis, which is the ringing frequency. Complex poles come in conjugate pairs.", "Faster ringing and a lower damping ratio, so more overshoot.", "Slower and smoother. At 0 the pole is real and does not oscillate."),
      p("Gain K", "", "Scales H(s) overall. The poles and zeros stay put.", "The step response and H(0) scale up by K.", "Smaller, and a negative K flips the sign."),
    ],
    bullets: [
      "Stable and causal needs every pole left of the vertical axis. The ROC is bounded by the outermost pole, and left-sided flips it to an anticausal h(t).",
      "Type H(s), e.g. 10/s(s+2), to set the roots. On the plane, Tab to a root and move it with the arrow keys.",
    ],
  },
  sampling: {
    title: "Sampling",
    intro: "Sampling at fₛ copies the spectrum every fₛ. When the copies overlap, a high tone looks like a lower one.",
    params: [
      p("Tone f or bandwidth B", "Hz", "The highest frequency in the signal.", "It needs a higher fₛ. Above fₛ/2 it shows up as a lower alias.", "Easier to sample. Below fₛ/2 it is reproduced exactly."),
      p("Sampling rate fₛ", "Hz", "Samples per second. Nyquist needs fₛ > 2 × the highest frequency.", "The spectral copies spread apart and the reconstruction error falls.", "The copies crowd together and overlap: aliasing."),
    ],
    bullets: [
      "Reconstruction: ideal sinc is exact for a band-limited signal. A zero-order hold draws a staircase, a first-order hold straight lines, and both leave more error.",
      "The anti-aliasing filter removes everything above fₛ/2 before sampling, so nothing can fold back.",
      "Typed x(t): cos, sin and sinc of a·t have an exact band edge B, so Nyquist is 2B. Anything with u, rect, exp or abs is not band-limited; the studio shows its 99 % energy bandwidth.",
    ],
  },
  filters: {
    title: "Ideal vs practical filters",
    intro: "An ideal filter has an h(t) that starts before t = 0. Cut it to a window of length L and delay it to build a real one.",
    params: [
      p("Cutoff W", "Hz", "The edge of the passband: below W passes for a low-pass, above W for a high-pass.", "A wider passband and a narrower h(t).", "A narrower passband. h(t) stretches in time and needs a longer window."),
      p("Window length L", "s", "How much of the ideal h(t) is kept.", "Closer to ideal: sharper edges and less ripple, within a 2/L transition. It needs L/2 of delay.", "Shorter and cheaper, with blurrier edges and more ripple."),
      p("Delay t_{d}", "s", "Slides the window to the right in time.", "From t_{d} = L/2 on, h(t) is zero for t < 0 and the filter is causal.", "Part of h(t) falls before t = 0, so it is non-causal."),
    ],
    bullets: ["Hamming tapers the cut: far less stopband leakage than the rectangular window, at the price of a wider transition."],
  },
  filters_practical: {
    title: "Practical filters",
    intro: "Real filters are rational H(s): poles in the left half-plane, causal by construction. Order and type set how sharp the edge is.",
    params: [
      p("Order N", "", "How many poles the Butterworth or Chebyshev filter has.", "A steeper edge (20N dB per decade) and more group delay near the cutoff, so more ringing.", "A gentler edge and a smoother step response."),
      p("Ripple", "dB", "How far |H| may dip inside a Chebyshev I passband. |H| is this far down at W.", "A steeper edge, but more ripple and ringing.", "Closer to Butterworth."),
      p("Q", "", "Sharpness of the RLC resonance: √(L/C)/R. 0.707 is flat, 0.5 critically damped.", "A taller, narrower peak at f₀ and a long ring.", "A broad, overdamped response."),
      p("Input x(t)", "", "The signal passed through the filter, typed like exp(-2t)*u(t).", "Faster edges carry more high frequencies, which the filter cuts or delays.", "A slow input passes almost unchanged through a low-pass."),
    ],
    bullets: [
      "Butterworth is maximally flat and 3 dB down at W; Chebyshev I trades passband ripple for a steeper edge.",
      "Group delay τ = −dφ/dω is how long each frequency is held up: 1/(ω_c sin(π/2N)) at DC for a Butterworth, RC for the RC circuit.",
    ],
  },
  discrete: {
    title: "Discrete-time spectra",
    intro: "The DTFT of a sequence repeats every 2π. Make it periodic and the DTFS gives N₀ coefficients.",
    params: [
      p("Period N₀", "samples", "The length of the repeating block x[0..N₀−1].", "More DTFS coefficients, spaced closer in frequency (2π/N₀).", "Fewer coefficients, spaced further apart."),
      p("First n and last n", "", "The range of n that is plotted and analysed.", "A longer window brings more of the tail into the spectrum.", "A truncated sequence has a smeared spectrum."),
      p("Ω₀", "rad", "The frequency of cos(Ω₀n) in radians per sample.", "Faster oscillation, up to π, where the sign alternates every sample.", "Slower. At 0 it is constant."),
    ],
    bullets: ["cos(Ω₀n) repeats only when Ω₀/2π is a fraction m/N. The period is then N."],
  },
  discrete_z: {
    title: "Z-transform",
    intro: "Type H(z) or a difference equation. Its poles and zeros set h[n], and the unit circle gives H(e^jΩ).",
    params: [
      p("H(z)", "", "A ratio of polynomials in z or z⁻¹, such as 1/(1 − 0.5z⁻¹). The poles are the roots of the denominator.", "A pole moving out towards |z| = 1 makes h[n] die out more slowly and |H| peak more sharply.", "A pole near 0 makes h[n] short."),
      p("Sample n", "", "Where h[n] and the step response are read.", "Later in the response. A stable system settles.", "Earlier, back to h[0]."),
      p("Frequency Ω", "rad", "Where |H(e^jΩ)| is read on the unit circle, z = e^jΩ.", "Towards Ω = π, the fastest a sequence can change.", "Towards Ω = 0, where |H| is the DC gain H(1)."),
    ],
    bullets: ["A causal h[n] has the ROC |z| > max|pole|. It is stable when that ROC contains the unit circle: every pole inside it."],
  },
  discrete_dft: {
    title: "DFT and zero-padding",
    intro: "The N-point DFT samples the DTFT of x[0..L−1] at Ω = 2πk/N.",
    params: [
      p("Samples L", "", "How many samples of x[n] go into the DFT.", "Finer real detail: peaks in the DTFT get narrower.", "A shorter record: wider peaks that can merge."),
      p("DFT length N", "", "The number of bins. N − L zeros are padded after the samples.", "Bins sit closer together (2π/N), tracing the same DTFT more finely.", "Fewer bins. With N = L there is no padding."),
    ],
    bullets: ["Zero-padding adds no information: the curve does not change, only how often it is sampled."],
  },
  lti: {
    title: "LTI system",
    intro: "One input through one system. The output is the convolution in time and the product X·H in frequency.",
    params: [
      p("Input", "", "x(t), or x[n] for a difference equation, typed as a formula.", "A longer or wider input gives a longer output and a narrower spectrum.", "A shorter input is closer to an impulse, so y looks more like h."),
      p("System", "", "H(s), an impulse response h(t), or a difference equation.", "Poles further left (or further inside |z| = 1) make the system faster.", "Poles near the jω axis (or the unit circle) ring and peak."),
      p("Cursor t / ω", "", "Where y(t) and |X|, |H|, |Y| are read.", "Later in time, or higher in frequency.", "Earlier, or nearer DC, where |H| is H(0)."),
    ],
    bullets: ["H(jω) is H(s) on the jω axis, and h(t) is its inverse Laplace transform: convolution, Fourier and Laplace describe the same system."],
  },
};
