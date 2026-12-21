import { Fragment } from "react";

// Timing symbols the Digital Studio shows to students. Written as `t_{cq}` so help text and labels
// share one notation; Rich turns each `x_{sub}` into a proper subscript in the UI sans font.
export const SYMS = {
  tcq: "t_{cq}",
  tsu: "t_{su}",
  th: "t_{h}",
  tmin: "t_{min}",
  tmax: "t_{max}",
  tpd: "t_{pd}",
  tskew: "t_{skew}",
  fmax: "f_{max}",
  fclk: "f_{clk}",
};

const SUB = /([A-Za-z])_\{([^}]+)\}/g;

function pieces(text) {
  const out = [];
  let last = 0;
  String(text).replace(SUB, (m, base, sub, at) => {
    if (at > last) out.push({ t: text.slice(last, at) });
    out.push({ base, sub });
    last = at + m.length;
    return m;
  });
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}

/** Text with `t_{cq}` style subscripts rendered as <sub>. */
export function Rich({ text }) {
  return (
    <>
      {pieces(text).map((p, i) =>
        p.sub ? (
          <Fragment key={i}>
            {p.base}
            <sub className="ds-sub">{p.sub}</sub>
          </Fragment>
        ) : (
          <Fragment key={i}>{p.t}</Fragment>
        ),
      )}
    </>
  );
}

/** A named timing symbol: <Sym k="tcq" /> renders t with a cq subscript. Unknown keys print as text. */
export function Sym({ k, className = "" }) {
  const src = SYMS[k];
  if (!src) return <span className={className}>{k}</span>;
  return (
    <span className={`ds-sym ${className}`} aria-label={k}>
      <Rich text={src} />
    </span>
  );
}

/** SVG <text> children: subscripts as shifted tspans (SVG has no <sub>). */
export function svgRich(text) {
  const out = [];
  pieces(text).forEach((p, i) => {
    if (p.sub) {
      out.push(<tspan key={`${i}b`}>{p.base}</tspan>);
      out.push(
        <tspan key={`${i}s`} dy="0.28em" fontSize="0.72em">
          {p.sub}
        </tspan>,
      );
      out.push(<tspan key={`${i}r`} dy="-0.28em" fontSize="1em" />);
    } else out.push(<tspan key={i}>{p.t}</tspan>);
  });
  return out;
}
