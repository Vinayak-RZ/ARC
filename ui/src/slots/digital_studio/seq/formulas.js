// KaTeX for the timing formulas, built from the numeric parameters (not parsed from the server's text).
// Each formula is two lines, never wrapped: the symbols, then the numbers and the result. The result
// comes from the analysis response so the two always agree.
import { fmtN } from "./seqModel.js";

/** A number as TeX; negatives get brackets so "- (-2)" reads correctly. */
const n = (v) => {
  const x = +Number(v).toFixed(3);
  return x < 0 ? `(${x})` : String(x);
};
const res = (v) => String(+Number(v).toFixed(3));
const ns = "\\ \\text{ns}";

/** Setup: T + skew - tsu - (tcq + tmax) */
export function setupTex(seq, setup) {
  const { period_ns: T, skew_ns: sk } = seq.clock;
  const { tcq_ns, tsu_ns } = seq.ff;
  const { tmax_ns } = seq.logic;
  return [
    { tex: "T + t_{\\text{skew}} - t_{\\text{su}} - (t_{\\text{cq}} + t_{\\max})", plain: "T + skew - tsu - (tcq + tmax)" },
    {
      tex: `= ${n(T)} + ${n(sk)} - ${n(tsu_ns)} - (${n(tcq_ns)} + ${n(tmax_ns)}) = ${res(setup.slack_ns)}${ns}`,
      plain: `= ${fmtN(setup.slack_ns)} ns`,
    },
  ];
}

/** Hold: tcq + tmin - th - skew */
export function holdTex(seq, hold) {
  const sk = seq.clock.skew_ns;
  const { tcq_ns, th_ns } = seq.ff;
  const { tmin_ns } = seq.logic;
  return [
    { tex: "t_{\\text{cq}} + t_{\\min} - t_{\\text{h}} - t_{\\text{skew}}", plain: "tcq + tmin - th - skew" },
    {
      tex: `= ${n(tcq_ns)} + ${n(tmin_ns)} - ${n(th_ns)} - ${n(sk)} = ${res(hold.slack_ns)}${ns}`,
      plain: `= ${fmtN(hold.slack_ns)} ns`,
    },
  ];
}

/** Shortest period: tcq + tmax + tsu - skew, then the frequency */
export function fmaxTex(seq, a) {
  const { tcq_ns, tsu_ns } = seq.ff;
  return [
    { tex: "T_{\\min} = t_{\\text{cq}} + t_{\\max} + t_{\\text{su}} - t_{\\text{skew}}", plain: "min period = tcq + tmax + tsu - skew" },
    {
      tex: `= ${n(tcq_ns)} + ${n(seq.logic.tmax_ns)} + ${n(tsu_ns)} - ${n(seq.clock.skew_ns)} = ${res(a.min_period_ns)}${ns}`,
      plain: `= ${fmtN(a.min_period_ns)} ns`,
    },
    { tex: `f_{\\max} = 1000 / ${res(a.min_period_ns)} = ${fmtN(a.fmax_mhz, 1)}\\ \\text{MHz}`, plain: `max frequency ${fmtN(a.fmax_mhz, 1)} MHz` },
  ];
}

/** Counter minimum period. `kind` is "ripple" or "sync". */
export function counterTex(kind, seq, data) {
  const { bits, gate_tpd_ns: g } = seq;
  const { tcq_ns, tsu_ns } = seq.ff;
  const min = res(data.min_period_ns);
  if (kind === "ripple") {
    return [
      { tex: "T_{\\min} = n\\,t_{\\text{cq}} + t_{\\text{pd}} + t_{\\text{su}}", plain: "min period = bits*tcq + tpd + tsu" },
      { tex: `= ${bits} \\cdot ${n(tcq_ns)} + ${n(g)} + ${n(tsu_ns)} = ${min}${ns}`, plain: `= ${fmtN(data.min_period_ns)} ns` },
    ];
  }
  const chain = bits > 2 ? ` + ${bits - 2} \\cdot ${n(g)}` : "";
  return [
    { tex: "T_{\\min} = t_{\\text{cq}} + (n-2)\\,t_{\\text{pd}} + t_{\\text{su}}", plain: "min period = tcq + (bits-2)*tpd + tsu" },
    { tex: `= ${n(tcq_ns)}${chain} + ${n(tsu_ns)} = ${min}${ns}`, plain: `= ${fmtN(data.min_period_ns)} ns` },
  ];
}
