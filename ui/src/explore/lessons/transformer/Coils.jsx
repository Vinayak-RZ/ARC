import "./coils.css";

/** A winding of `n` loops round the core leg at `x`, centred, with its two ends led out sideways. */
const coil = (x, dir, n) => {
  const h = Math.min(18, 144 / n);
  const loops = Array.from({ length: n }, () => ` a${h * 0.7} ${h / 2} 0 0 ${dir > 0 ? 1 : 0} 0 ${h}`).join("");
  return `M${x - dir * 50} ${160 - (n * h) / 2} H${x}${loops} H${x - dir * 50}`;
};

/** An iron core with two windings, the turns drawn in proportion. */
export function Coils({ ratio, left, right }) {
  const second = Math.max(1, Math.round(20 / Math.max(1, ratio)));
  const first = Math.min(20, Math.max(1, Math.round(second * ratio)));
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${ratio} turns on the left for each turn on the right. ${left.join(", ")}. ${right.join(", ")}.`}>
      <path className="tr-core" fillRule="evenodd" d="M170 50H350V270H170ZM205 85V235H315V85Z" />
      <path className="tr-coil" d={coil(205, 1, first)} />
      <path className="tr-coil is-second" d={coil(315, -1, second)} />
      {left.map((t, i) => <text key={t} className={`cx-note${i ? "" : " is-strong"}`} x="75" y={140 + i * 22} textAnchor="middle">{t}</text>)}
      {right.map((t, i) => <text key={t} className={`cx-note${i ? "" : " is-strong"}`} x="445" y={140 + i * 22} textAnchor="middle">{t}</text>)}
    </svg>
  );
}
