import "./push.css";

/** The supply's 220 V, split into what the motor pushes back and what is left to drive the current. */
export function Push({ volts, back, amps, rpm }) {
  const h = 210;
  const part = (Math.max(0, back) / volts) * h;
  return (
    <svg className="cx-chart" viewBox="0 0 520 330" role="img" aria-label={`Supply ${volts} volts. The motor pushes back ${Math.round(back)}. The ${Math.round(volts - back)} left drives ${Math.round(amps)} amps.`}>
      <rect className="mp-supply" x="70" y="60" width="70" height={h} rx="6" />
      <text className="cx-note is-strong" x="105" y="292" textAnchor="middle">supply</text><text className="cx-note" x="105" y="311" textAnchor="middle">{volts} V</text>
      <rect className="mp-back" x="190" y={60 + h - part} width="70" height={part} rx="6" />
      <rect className="mp-left" x="190" y="60" width="70" height={Math.max(2, h - part)} rx="3" />
      <text className="cx-note is-strong" x="225" y="292" textAnchor="middle">motor pushes back</text><text className="cx-note" x="225" y="311" textAnchor="middle">{Math.round(back)} V</text>
      <text className="mp-big" x="300" y={78 + (h - part) / 2}>{Math.round(volts - back)} V left</text>
      <text className="cx-note" x="300" y={98 + (h - part) / 2}>drives {Math.round(amps)} A</text>
      <text className="mp-big" x="300" y="210">{Math.round(rpm)} rpm</text>
      <text className="cx-note" x="300" y="230">the faster it turns,</text><text className="cx-note" x="300" y="247">the harder it pushes back</text>
    </svg>
  );
}
