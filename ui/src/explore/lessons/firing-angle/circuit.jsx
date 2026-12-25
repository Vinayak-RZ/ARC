import { H, W } from "../../kit/plot.js";
import "./circuit.css";

// Small circuit drawings for the power electronics lessons. Draw the grey wires, then the live path over them, then the parts.
// Parts lie along x, centred on (x, y), 48 long. `turn` rotates them: 90 points down, -90 points up.

const SHAPES = {
  resistor: () => <path d="M-24 0H-20L-16 -8L-8 8L0 -8L8 8L16 -8L20 0H24" />,
  coil: () => <path d="M-24 0A6 7 0 0 1 -12 0A6 7 0 0 1 0 0A6 7 0 0 1 12 0A6 7 0 0 1 24 0" />,
  capacitor: () => <path d="M-24 0H-4M-4 -13V13M4 -13V13M4 0H24" />,
  battery: () => <path d="M-24 0H-4M-4 -8V8M4 -15V15M4 0H24" />,
  ac: () => <><circle r="19" /><path d="M-24 0H-19M19 0H24" /><path d="M-10 0C-6 -10 -3 -10 0 0S6 10 10 0" /></>,
  machine: () => <><circle r="19" /><path d="M-24 0H-19M19 0H24" /></>,
  diode: () => <><path d="M-24 0H24" /><path className="pe-solid" d="M-9 -10L9 0L-9 10Z" /><path d="M9 -10V10" /></>,
  thyristor: () => <><path d="M-24 0H24" /><path className="pe-solid" d="M-9 -10L9 0L-9 10Z" /><path d="M9 -10V10M9 0L19 11" /></>,
  switch: (on) => <><path d={on ? "M-24 0H24" : "M-24 0H-15L12 -14M15 0H24"} /><circle className="pe-solid" cx="-15" r="3.2" /><circle className="pe-solid" cx="15" r="3.2" /></>,
};

export function Part({ kind, x, y, turn = 0, on = false, name, note, side = [0, 0], anchor = "start" }) {
  return (
    <g>
      <g className={`pe-part${on ? " is-on" : ""}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <rect className="pe-back" x="-24" y="-9" width="48" height="18" />
        {SHAPES[kind](on)}
      </g>
      {name ? <text className="cx-note is-strong" x={x + side[0]} y={y + side[1]} textAnchor={anchor}>{name}</text> : null}
      {note ? <text className={`pe-note${on ? " is-on" : ""}`} x={x + side[0]} y={y + side[1] + (name ? 16 : 0)} textAnchor={anchor}>{note}</text> : null}
    </g>
  );
}

const poly = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("");

/** `wires`: grey polylines. `live`: [{ pts, arrows: [[x, y, degrees]] }] drawn over them where current flows now. */
export function Circuit({ label, wires, live = [], nodes = [], children }) {
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {wires.map((w, i) => <path key={i} className="pe-wire" d={poly(w)} />)}
      {live.map((l, i) => <path key={i} className="pe-wire is-on" d={poly(l.pts)} />)}
      {children}
      {nodes.map(([x, y]) => <circle key={`${x},${y}`} className="pe-node" cx={x} cy={y} r="3" />)}
      {live.flatMap((l) => l.arrows || []).map(([x, y, a]) => <path key={`${x},${y}`} className="pe-arrow" d="M-7 -7L8 0L-7 7Z" transform={`translate(${x} ${y}) rotate(${a})`} />)}
    </svg>
  );
}
