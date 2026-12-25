import "./wheel.css";

/** Eight film frames in a row of a wheel with one marked spoke. */
export function Wheel({ turns, fps, seems }) {
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Eight frames of a wheel turning ${turns} times a second, which seems to turn ${seems.toFixed(1)}`}>
      {Array.from({ length: 8 }, (_, i) => {
        const [x, y] = [73 + (i % 4) * 125, 84 + Math.floor(i / 4) * 158];
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle className="cx-wheel" r="46" />
            <g transform={`rotate(${((i * turns) / fps) * 360})`}>
              {[60, 120, 180, 240, 300].map((a) => <line key={a} className="cx-spoke" y2="-46" transform={`rotate(${a})`} />)}
              <line className="cx-spoke is-marked" y2="-46" />
              <circle className="cx-spoke-end" cy="-46" r="6" />
            </g>
            <text className="cx-tick" y="68" textAnchor="middle">{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}
