/** A small moving picture for each area. The motion is in route.css and stops for people who ask for less of it. */
const ray = (deg, r = 15) => `M32 32L${(32 + r * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(32 + r * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;

const PICTURES = {
  maths: (<><path d="M14 50V14M14 50H50" className="is-faint" /><g className="ap-swing" style={{ transformOrigin: "14px 50px" }}><path d="M14 50L42 30M35 30.5L42 30L39 36.5" /></g><path d="M14 50L48 44" className="is-accent" /></>),
  electronics: (<><path d="M8 32H24M40 32H56M24 21V43L40 32ZM40 21V43" /><circle r="3.5" cy="32" cx="8" className="ap-across is-dot" /></>),
  signals: (<><path d="M8 32H56" className="is-faint" /><svg x="8" y="12" width="48" height="40" viewBox="0 0 48 40"><path className="ap-slide" d="M-48 20q6-28 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0" /></svg></>),
  circuits: (<><path d="M14 18H22M42 18H50V46H14V18" /><path d="M22 18l2.5-5 5 10 5-10 5 10 2.5-5" /><path d="M14 18H50V46H14Z" className="ap-flow is-accent" /></>),
  control: (<><path d="M10 12V52H56M10 24H56" className="is-faint" /><path className="ap-draw" pathLength="1" d="M10 52C16 52 17 13 24 13S31 30 37 28S44 23 56 24" /></>),
  machines: (<><circle cx="32" cy="32" r="21" /><g className="ap-spin"><circle cx="32" cy="32" r="12" /><path d="M32 20V44M20 32H44" className="is-accent" /></g></>),
  measure: (<><path d="M10 44A22 22 0 0 1 54 44ZM16 34l3 2M32 22v4M48 34l-3 2" /><path className="ap-needle is-accent" d="M32 44V27" /></>),
  power: (<><circle cx="32" cy="32" r="21" className="is-faint" /><g className="ap-spin"><path d={ray(-90, 20)} /><path d={ray(30, 20)} className="is-accent" /><path d={ray(150, 20)} className="is-faint" /></g></>),
  pe: (<><path d="M8 46H56" className="is-faint" /><path className="is-faint" d="M8 46Q20 0 32 46Q44 0 56 46" /><path className="ap-draw" pathLength="1" d="M8 46H18V24Q25 20 32 46H42V24Q49 20 56 46" /></>),
};

export function AreaPicture({ lane }) {
  return (
    <svg className="ap" viewBox="0 0 64 64" aria-hidden="true">
      {PICTURES[lane]}
    </svg>
  );
}
