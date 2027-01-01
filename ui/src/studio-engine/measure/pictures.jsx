import { Arm } from "../bench/pictures.jsx";
import { brief } from "../bench/fields.js";
import { deflection } from "./model.js";

const ohm = (v) => brief(v, "Ω");

/** A resistor lying along the bottom line, named underneath. */
function Flat({ from, to, label, unknown }) {
  const mx = (from + to) / 2;
  return (
    <g>
      <line className="bn-ink" x1={from} y1="230" x2={to} y2="230" />
      <rect className={`bn-part${unknown ? " is-unknown" : ""}`} x={mx - 30} y="219" width="60" height="22" rx="4" />
      <text className="cx-note is-strong" x={mx} y="264" textAnchor="middle">{label}</text>
    </g>
  );
}

/** The meter across the bridge. Its needle stands upright at balance; `way` is the side it swings to. */
function Detector({ x, y, fraction, way }) {
  const turn = (way * deflection(fraction) * 70 * Math.PI) / 180;
  return (
    <g>
      <circle className="bn-meter" cx={x} cy={y} r="28" />
      <line className="ms-needle" x1={x} y1={y + 12} x2={x + 30 * Math.sin(turn)} y2={y + 12 - 30 * Math.cos(turn)} />
      <circle className="bn-node" cx={x} cy={y + 12} r="3.5" />
    </g>
  );
}

const Terminals = ({ points }) => points.map(([cx, cy]) => <circle key={`${cx},${cy}`} className="bn-node" cx={cx} cy={cy} r="5" />);

function Kelvin({ p, unknown, detector, way }) {
  const [a, x, y, b] = [[50, 230], [220, 230], [300, 230], [470, 230]];
  const [d, e] = [[260, 34], [260, 150]];
  return (
    <>
      <Flat from={50} to={220} label={unknown} unknown />
      <path className="bn-ink is-thick" d="M220 230H300" /><text className="cx-note" x="260" y="254" textAnchor="middle">link 0.1 Ω</text>
      <Flat from={300} to={470} label={`S ${ohm(p.r2)}`} />
      <Arm from={a} to={d} name={[`P ${ohm(p.r3)}`]} />
      <Arm from={d} to={b} name={[`Q ${ohm(p.r4)}`]} />
      <line className="bn-ink" x1={x[0]} y1={x[1]} x2={e[0]} y2={e[1]} /><line className="bn-ink" x1={y[0]} y1={y[1]} x2={e[0]} y2={e[1]} />
      <line className="bn-ink" x1="260" y1="34" x2="260" y2="150" />
      <text className="cx-note" x="228" y="186" textAnchor="end">p = P</text><text className="cx-note" x="292" y="186">q = Q</text>
      <Flow d="M260 34V150" way={way} fraction={detector.fraction} />
      <Detector x={260} y={92} fraction={detector.fraction} way={way} />
      <Terminals points={[a, b, d, e]} />
      <path className="bn-ink" d="M50 230V292M470 230V292" /><text className="cx-note" x="260" y="298" textAnchor="middle">supply across the two ends</text>
    </>
  );
}

/** Current through the detector: dots that run faster the further from balance, and stop at balance. */
function Flow({ d, way, fraction }) {
  const size = deflection(fraction);
  return size > 0.08 ? <path className="ms-flow" d={d} style={{ animationDuration: `${(0.25 / size).toFixed(2)}s`, animationDirection: way < 0 ? "reverse" : "normal" }} /> : null;
}

/** Which side the needle swings: a DC detector shows which corner is higher. An AC one shows size only. */
export const swing = (kindId, detector) => (kindId !== "maxwell" && kindId !== "hay" && kindId !== "schering" && detector.re < 0 ? -1 : 1);

/** The galvanometer, large enough to watch while you turn. It overshoots a little, as a real one does. */
export function Dial({ at, ends, label, zero }) {
  return (
    <svg className="ms-dial" viewBox="0 0 220 130" role="img" aria-label={label}>
      <path className="ms-arc" d="M20 110A90 90 0 0 1 200 110" />
      {zero ? <path className="ms-zero" d="M101 22A90 90 0 0 1 119 22" /> : null}
      {[-60, -30, 0, 30, 60].map((a) => <line key={a} className="ms-mark" x1="110" y1="30" x2="110" y2="40" transform={`rotate(${a} 110 110)`} />)}
      <line className="ms-hand" x1="110" y1="110" x2="110" y2="30" style={{ transform: `rotate(${at * 80}deg)` }} />
      <circle className="ms-hub" cx="110" cy="110" r="8" />
      <text x="20" y="128" textAnchor="middle">{ends[0]}</text><text x="200" y="128" textAnchor="middle">{ends[1]}</text>
    </svg>
  );
}

/** `known` writes the unknown's value on its arm; otherwise it is a question mark. */
export function BridgePicture({ kindId, out, p, known, balanced }) {
  const way = swing(kindId, out.detector);
  const name = out.unknown_name;
  const value = { Rx: ohm(p.r_x), Lx: `${brief(p.l_x, "H")} + ${ohm(p.r_x)}`, Cx: `${brief(p.c_x, "F")} + ${ohm(p.r_x)}` }[name];
  const unknown = `${name} ${known ? value : "?"}`;
  const [top, right, bottom, left] = [[260, 34], [390, 165], [260, 296], [130, 165]];
  const c = brief(p.c3 ?? 0, "F");
  const arm4 = { maxwell: [`R4 ${ohm(p.r4)}`, `beside C ${c}`], hay: [`R4 ${ohm(p.r4)}`, `then C ${c}`], schering: [`R4 ${ohm(p.r4)}`, `beside C4 ${brief(p.c4, "F")}`] }[kindId] || [`R4 ${ohm(p.r4)}`];
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`${balanced ? "Bridge in balance" : "Bridge out of balance"}. ${known ? unknown : `${name} is not shown`}`}>
      {kindId === "kelvin" ? <Kelvin p={p} unknown={unknown} detector={out.detector} way={way} /> : (
        <>
          <Arm from={left} to={top} name={[unknown]} unknown />
          <Arm from={top} to={right} name={[`R2 ${ohm(p.r2)}`]} />
          <Arm from={left} to={bottom} name={[kindId === "schering" ? `C ${c}` : `R3 ${ohm(p.r3)}`]} />
          <Arm from={bottom} to={right} name={arm4} />
          <line className="bn-ink" x1="260" y1="34" x2="260" y2="296" />
          <Flow d="M260 34V296" way={way} fraction={out.detector.fraction} />
          <Detector x={260} y={165} fraction={out.detector.fraction} way={way} />
          <Terminals points={[left, right]} />
          <path className="bn-ink" d="M130 165H84M390 165H436" /><text className="cx-note" x="78" y="169" textAnchor="end">supply</text><text className="cx-note" x="442" y="169">supply</text>
        </>
      )}
    </svg>
  );
}

/** The detector voltage as an arrow: balance is the centre, and each ring is ten times the volts. */
export function Phasor({ detector, balanced }) {
  const r = 78 * deflection(detector.fraction);
  const angle = Math.atan2(detector.im, detector.re);
  const [x, y] = [100 + r * Math.cos(angle), 92 - r * Math.sin(angle)];
  return (
    <figure className="ms-phasor">
      <svg className="cx-chart" viewBox="0 0 200 184" role="img" aria-label={balanced ? "Detector voltage at the centre" : `Detector voltage at ${Math.round((angle * 180) / Math.PI)} degrees`}>
        {[26, 52, 78].map((ring) => <circle key={ring} className="bn-grid" cx="100" cy="92" r={ring} />)}
        <path className="bn-grid" d="M16 92H184M100 8V176" />
        <line className="ms-needle" x1="100" y1="92" x2={x} y2={y} /><circle className="bn-dot" cx={x} cy={y} r="7" />
      </svg>
      <figcaption>Detector voltage, size and angle. Bring the dot to the centre.</figcaption>
    </figure>
  );
}
