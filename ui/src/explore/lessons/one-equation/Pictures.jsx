import "./things.css";

const Tip = ({ x, y }) => <path className="oe-head" d={`M${x - 12} ${y - 7}L${x} ${y}L${x - 12} ${y + 7}Z`} />;

/** One corner of a car on the left, a circuit on the right. Parts that play the same role sit side by side. */
export function Twins({ ohms }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A mass on a spring and damper, beside a circuit with a coil, a capacitor and ${ohms} ohms`}>
      <rect className="oe-body" x="40" y="52" width="170" height="62" rx="8" /><text className="cx-note is-strong" x="125" y="88" textAnchor="middle">mass 300 kg</text>
      <path className="oe-ink" d="M80 114V132L64 142L96 158L64 174L96 190L64 206L80 216V240" />
      <path className="oe-ink" d="M170 114V160M150 160H190M146 150V200H194V150M170 200V240" />
      <path className="oe-ink" d="M40 240H210" />
      <text className="cx-note is-strong" x="70" y="268" textAnchor="middle">spring</text><text className="cx-note is-strong" x="172" y="268" textAnchor="middle">damper</text>
      <path className="oe-ink" d="M300 84H330a10 10 0 0 1 20 0a10 10 0 0 1 20 0a10 10 0 0 1 20 0a10 10 0 0 1 20 0H470V130M470 190V240H410L402 228L390 252L378 228L366 252L354 228L342 252L334 240H300V84" />
      <path className="oe-ink" d="M446 130H494M446 144H494M470 144V190" />
      <text className="cx-note is-strong" x="370" y="60" textAnchor="middle">coil 0.3 H</text>
      <text className="cx-note is-strong" x="436" y="142" textAnchor="end">50 mF</text>
      <text className="cx-note is-strong" x="372" y="282" textAnchor="middle">resistor {ohms.toFixed(1)} Ω</text>
      <text className="cx-note" x="260" y="318" textAnchor="middle">mass ↔ coil, damper ↔ resistor, spring ↔ capacitor</text>
    </svg>
  );
}

/** A pendulum held at an angle. */
export function Swing({ deg }) {
  const a = (deg * Math.PI) / 180;
  const at = (s) => [260 + s * 190 * Math.sin(a), 56 + 190 * Math.cos(a)];
  const [x, y] = at(1);
  const [u] = at(-1);
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A pendulum swinging ${deg} degrees each way`}>
      <path className="oe-ink" d="M210 56H310" />
      <path className="oe-soft" d={`M260 56V262M${x} ${y}A190 190 0 0 1 ${u} ${y}`} />
      <line className="oe-ink" x1="260" y1="56" x2={x} y2={y} /><circle className="oe-bob" cx={x} cy={y} r="15" />
      <text className="cx-note is-strong" x="260" y="306" textAnchor="middle">{deg}° each way</text>
    </svg>
  );
}

/** One block with an arrow in and an arrow out. */
export function Block({ into, out, top, bottom }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${into} goes into ${top} over ${bottom}, and ${out} comes out`}>
      <path className="oe-ink" d="M50 150H158M362 150H458" /><Tip x={170} y={150} /><Tip x={470} y={150} />
      <rect className="oe-body" x="170" y="92" width="192" height="116" rx="10" />
      <text className="oe-tex" x="266" y="138" textAnchor="middle">{top}</text><path className="oe-ink" d="M206 150H326" strokeWidth="2" /><text className="oe-tex" x="266" y="180" textAnchor="middle">{bottom}</text>
      <text className="cx-note is-strong" x="100" y="132" textAnchor="middle">{into}</text><text className="cx-note is-strong" x="420" y="132" textAnchor="middle">{out}</text>
      <text className="cx-note" x="266" y="250" textAnchor="middle">everything about the motor, in two numbers</text>
    </svg>
  );
}

/** An amplifier with a hundredth of its output taken away from its input. */
export function Loop({ gain, total }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Amplifier of gain ${gain} with one hundredth fed back. Together they amplify ${total.toFixed(1)} times`}>
      <path className="oe-ink" d="M36 120H94M134 120H186M334 120H470M414 120V240H334M186 240H114V152" /><Tip x={96} y={120} /><Tip x={190} y={120} /><Tip x={482} y={120} />
      <path className="oe-head" d="M107 154L114 141L121 154Z" />
      <circle className="oe-ink" cx="114" cy="120" r="19" /><text className="cx-note is-strong" x="84" y="104" textAnchor="middle">+</text><text className="cx-note is-strong" x="134" y="164" textAnchor="middle">−</text>
      <rect className="oe-body" x="190" y="84" width="144" height="72" rx="10" /><text className="oe-tex" x="262" y="127" textAnchor="middle">× {gain.toLocaleString("en-IN")}</text>
      <rect className="oe-body" x="190" y="208" width="144" height="64" rx="10" /><text className="oe-tex" x="262" y="247" textAnchor="middle">÷ 100</text>
      <text className="cx-note is-strong" x="262" y="66" textAnchor="middle">amplifier</text><text className="cx-note is-strong" x="262" y="296" textAnchor="middle">two resistors</text>
      <text className="cx-note is-strong" x="448" y="100" textAnchor="middle">× {total.toFixed(1)}</text>
    </svg>
  );
}
