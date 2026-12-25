import "./grid.css";

const minus = (v) => String(v).replace("-", "−");
const Town = ({ x, y, name, empty }) => <><circle className={`gn-town${empty ? " is-empty" : ""}`} cx={x} cy={y} r="24" /><text className="gn-name" x={x} y={y + 6} textAnchor="middle">{name}</text></>;

/** Three towns. A thicker line is a stronger one. */
export function Towns({ ab }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A to B has strength ${ab}, B to C 3, A to C 2`}>
      {ab ? <line className="gn-line is-yours" strokeWidth={2 + ab * 1.8} x1="110" y1="75" x2="410" y2="75" /> : null}
      <line className="gn-line" strokeWidth="7.4" x1="410" y1="75" x2="260" y2="265" /><line className="gn-line" strokeWidth="5.6" x1="110" y1="75" x2="260" y2="265" />
      <Town x={110} y={75} name="A" /><Town x={410} y={75} name="B" /><Town x={260} y={265} name="C" />
      <text className="cx-note is-strong" x="260" y="48" textAnchor="middle">{ab}</text><text className="cx-note is-strong" x="362" y="184">3</text><text className="cx-note is-strong" x="150" y="184">2</text>
    </svg>
  );
}

/** The matrix, with the four numbers the A to B line touches marked. */
export function Table({ y }) {
  const at = (i) => 160 + i * 100;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={y.map((r) => r.join(", ")).join("; ")}>
      <rect className="gn-mark" x="112" y="60" width="196" height="150" rx="10" />
      <path d="M100 52H88V300H100M412 52H424V300H412" fill="none" stroke="currentColor" strokeWidth="3" />
      {["A", "B", "C"].map((n, i) => <g key={n}><text className="cx-note is-strong" x={at(i)} y="34" textAnchor="middle">{n}</text><text className="cx-note is-strong" x="66" y={105 + i * 80} textAnchor="middle">{n}</text></g>)}
      {y.map((row, i) => row.map((v, j) => <text key={`${i}${j}`} className="gn-num" x={at(j)} y={108 + i * 80} textAnchor="middle">{minus(v)}</text>))}
    </svg>
  );
}

/** Every number in a big matrix as a square. Nothing is drawn where the number is 0. */
export function Dots({ y }) {
  const n = y.length;
  const s = 286 / n;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`A table of ${n} by ${n}, mostly empty`}>
      <rect className="gn-frame" x="117" y="16" width="286" height="286" />
      {y.map((row, i) => row.map((v, j) => (v ? <rect key={`${i}-${j}`} className={`gn-cell${i === j ? " is-self" : ""}`} x={117 + j * s} y={16 + i * s} width={Math.max(s - 0.8, 1.5)} height={Math.max(s - 0.8, 1.5)} /> : null)))}
      <text className="cx-note is-strong" x="260" y="322" textAnchor="middle">{n} rows, {n} columns</text>
    </svg>
  );
}

/** A junction between A, B and C, and the direct line you put in its place. */
export function Junction({ star, yours }) {
  const ends = [[110, 70, "A"], [410, 70, "B"], [260, 285, "C"]];
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Lines of ${star.join(", ")} meet at a junction. Your direct line from A to B is ${yours}`}>
      {ends.map(([x, y], i) => <line key={i} className="gn-line is-gone" strokeWidth={2 + star[i]} x1={x} y1={y} x2="260" y2="150" />)}
      <line className="gn-line is-yours" strokeWidth={2 + yours * 1.8} x1="110" y1="70" x2="410" y2="70" />
      {ends.map(([x, y, n]) => <Town key={n} x={x} y={y} name={n} />)}<Town x={260} y={150} name="" empty />
      <text className="cx-note is-strong" x="260" y="44" textAnchor="middle">your line: {yours.toFixed(1)}</text>
      <text className="cx-note is-strong" x="168" y="130" textAnchor="middle">{star[0]}</text><text className="cx-note is-strong" x="352" y="130" textAnchor="middle">{star[1]}</text><text className="cx-note is-strong" x="280" y="222">{star[2]}</text>
      <text className="cx-note" x="296" y="166">nobody lives here</text>
    </svg>
  );
}
