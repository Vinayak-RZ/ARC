// Parameter model for the Sequential timing section. The diagram's `seq` object is the single
// source of truth; everything here is a pure helper over it.

export const PATH_DEFAULT = {
  kind: "path",
  ff: { tcq_ns: 1, tsu_ns: 0.8, th_ns: 0.5 },
  logic: { tmin_ns: 1, tmax_ns: 4 },
  clock: { period_ns: 10, skew_ns: 0 },
  d_offset_ns: null,
};

export const COUNTER_DEFAULT = {
  kind: "counter",
  bits: 3,
  ff: { tcq_ns: 2, tsu_ns: 1, th_ns: 0.5 },
  gate_tpd_ns: 1.5,
  clock: { period_ns: 20 },
  decode: 4,
};

export function normSeq(seq) {
  if (seq?.kind === "counter") {
    return { ...COUNTER_DEFAULT, ...seq, ff: { ...COUNTER_DEFAULT.ff, ...seq.ff }, clock: { ...COUNTER_DEFAULT.clock, ...seq.clock } };
  }
  return {
    ...PATH_DEFAULT,
    ...seq,
    kind: "path",
    ff: { ...PATH_DEFAULT.ff, ...seq?.ff },
    logic: { ...PATH_DEFAULT.logic, ...seq?.logic },
    clock: { ...PATH_DEFAULT.clock, ...seq?.clock },
  };
}

/** Rows of the parameter panel: [group, [param, ...]]. `path` addresses the seq object. */
export function paramGroups(kind) {
  if (kind === "counter") {
    return [
      [
        "Counter",
        [
          { id: "bits", label: "Bits", path: "bits", min: 2, max: 5, step: 1, integer: true, title: "Number of bits" },
          { id: "decode", label: "Decode", path: "decode", min: 0, max: "decodeMax", step: 1, integer: true, title: "Count the decoder looks for" },
        ],
      ],
      [
        "Delays (ns)",
        [
          { id: "tcq", label: "tcq", path: "ff.tcq_ns", min: 0.2, max: 6, step: 0.1, title: "Clock to Q delay" },
          { id: "tsu", label: "tsu", path: "ff.tsu_ns", min: 0, max: 4, step: 0.1, title: "Setup time" },
          { id: "tpd", label: "tpd", path: "gate_tpd_ns", min: 0.1, max: 5, step: 0.1, title: "Gate propagation delay" },
        ],
      ],
      [
        "Clock (ns)",
        [{ id: "period", label: "Period", path: "clock.period_ns", min: 2, max: 100, step: 0.5, title: "Clock period" }],
      ],
    ];
  }
  return [
    [
      "Flip-flop (ns)",
      [
        { id: "tcq", label: "tcq", path: "ff.tcq_ns", min: 0.1, max: 5, step: 0.1, title: "Clock to Q delay" },
        { id: "tsu", label: "tsu", path: "ff.tsu_ns", min: 0, max: 3, step: 0.1, title: "Setup time" },
        { id: "th", label: "th", path: "ff.th_ns", min: 0, max: 3, step: 0.1, title: "Hold time" },
      ],
    ],
    [
      "Logic (ns)",
      [
        { id: "tmin", label: "tmin", path: "logic.tmin_ns", min: 0, max: 10, step: 0.1, title: "Shortest path delay" },
        { id: "tmax", label: "tmax", path: "logic.tmax_ns", min: 0, max: 20, step: 0.1, title: "Longest path delay" },
      ],
    ],
    [
      "Clock (ns)",
      [
        { id: "period", label: "Period", path: "clock.period_ns", min: 1, max: 40, step: 0.1, title: "Clock period" },
        { id: "skew", label: "Skew", path: "clock.skew_ns", min: -5, max: 5, step: 0.1, title: "Clock arrival at FF2 relative to FF1" },
      ],
    ],
  ];
}

export function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}

export function withPath(obj, path, value) {
  const [head, ...rest] = path.split(".");
  if (!rest.length) return { ...obj, [head]: value };
  return { ...obj, [head]: withPath(obj[head] || {}, rest.join("."), value) };
}

const round3 = (v) => Math.round(v * 1000) / 1000;

/** Apply one parameter change, keeping the model consistent (tmin <= tmax, decode < 2^bits). */
export function setParam(seq, path, raw) {
  let v = Number(raw);
  if (!Number.isFinite(v)) return seq;
  v = round3(v);
  let next = withPath(seq, path, v);
  if (path === "logic.tmin_ns" && v > next.logic.tmax_ns) next = withPath(next, "logic.tmax_ns", v);
  if (path === "logic.tmax_ns" && v < next.logic.tmin_ns) next = withPath(next, "logic.tmin_ns", v);
  if (next.kind === "counter") {
    const top = 2 ** next.bits - 1;
    if (next.decode > top) next = { ...next, decode: top };
  }
  return next;
}

export function fmtN(v, d = 2) {
  if (v == null || !Number.isFinite(Number(v))) return "-";
  return String(+Number(v).toFixed(d));
}

export function signed(v, d = 2) {
  if (v == null || !Number.isFinite(Number(v))) return "-";
  const n = +Number(v).toFixed(d);
  return `${n > 0 ? "+" : n < 0 ? "\u2212" : ""}${Math.abs(n)}`;
}

export function cyclesFor(seq) {
  return seq.kind === "counter" ? 2 ** seq.bits + 1 : 3;
}
