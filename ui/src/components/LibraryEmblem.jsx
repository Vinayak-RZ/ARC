/** Clean geometric engineering line diagrams for Library shelves and hero exhibit.
 *  Strictly flat SVG strokes using currentColor (--on) and optional accent (--hi). Zero shadows or gradients. */

export function DomainDiagram({ id, size = 72, className = "" }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 80 80",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.4",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: `lib-emblem ${className}`.trim(),
    "aria-hidden": "true",
  };

  switch (id) {
    case "overcurrent_protection":
      return (
        <svg {...common}>
          <path d="M12 66 H68" strokeOpacity="0.45" />
          <path d="M14 14 V66" strokeOpacity="0.45" />
          <path d="M22 14 C23 42, 34 55, 66 58" stroke="var(--hi, currentColor)" strokeWidth="3.2" />
          <path d="M28 14 C30 34, 42 46, 66 49" strokeOpacity="0.65" strokeDasharray="4 4" />
          <circle cx="38" cy="48" r="3.5" fill="var(--hi, currentColor)" stroke="none" />
        </svg>
      );
    case "standard_test_systems":
      return (
        <svg {...common}>
          <line x1="18" y1="22" x2="46" y2="18" />
          <line x1="46" y1="18" x2="64" y2="38" />
          <line x1="18" y1="22" x2="24" y2="56" />
          <line x1="24" y1="56" x2="54" y2="60" />
          <line x1="46" y1="18" x2="54" y2="60" stroke="var(--hi, currentColor)" strokeWidth="2.8" />
          <line x1="24" y1="56" x2="64" y2="38" strokeOpacity="0.55" strokeDasharray="3 4" />
          <circle cx="18" cy="22" r="5" fill="currentColor" stroke="none" />
          <circle cx="46" cy="18" r="5.5" fill="var(--hi, currentColor)" stroke="none" />
          <circle cx="64" cy="38" r="5" fill="currentColor" stroke="none" />
          <circle cx="24" cy="56" r="5" fill="currentColor" stroke="none" />
          <circle cx="54" cy="60" r="5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "overhead_conductors":
      return (
        <svg {...common}>
          <circle cx="40" cy="40" r="26" strokeOpacity="0.35" strokeDasharray="4 4" />
          <circle cx="40" cy="40" r="7.5" fill="var(--hi, currentColor)" stroke="none" />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const cx = 40 + 16 * Math.cos(rad);
            const cy = 40 + 16 * Math.sin(rad);
            return <circle key={deg} cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="6.5" />;
          })}
        </svg>
      );
    case "semiconductors":
      return (
        <svg {...common}>
          <line x1="12" y1="40" x2="28" y2="40" />
          <line x1="28" y1="22" x2="28" y2="58" strokeWidth="3" />
          <line x1="36" y1="20" x2="36" y2="31" strokeWidth="3" stroke="var(--hi, currentColor)" />
          <line x1="36" y1="35" x2="36" y2="45" strokeWidth="3" stroke="var(--hi, currentColor)" />
          <line x1="36" y1="49" x2="36" y2="60" strokeWidth="3" stroke="var(--hi, currentColor)" />
          <path d="M36 25 H58 V12" />
          <path d="M36 40 H58 V68" />
          <path d="M36 55 H58" />
          <circle cx="58" cy="55" r="2.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "machines":
      return (
        <svg {...common}>
          <circle cx="40" cy="40" r="25" />
          <circle cx="40" cy="40" r="14" stroke="var(--hi, currentColor)" strokeWidth="2.8" />
          <circle cx="40" cy="40" r="4.5" fill="currentColor" stroke="none" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 40 + 25 * Math.cos(rad);
            const y1 = 40 + 25 * Math.sin(rad);
            const x2 = 40 + 18 * Math.cos(rad);
            const y2 = 40 + 18 * Math.sin(rad);
            return <line key={deg} x1={x1.toFixed(1)} y1={y1.toFixed(1)} x2={x2.toFixed(1)} y2={y2.toFixed(1)} strokeWidth="2.6" />;
          })}
        </svg>
      );
    case "power_quality":
      return (
        <svg {...common}>
          <line x1="12" y1="64" x2="68" y2="64" strokeOpacity="0.5" />
          <rect x="16" y="16" width="9" height="48" fill="currentColor" stroke="none" />
          <rect x="30" y="34" width="9" height="30" fill="var(--hi, currentColor)" stroke="none" />
          <rect x="44" y="45" width="9" height="19" fill="currentColor" fillOpacity="0.8" stroke="none" />
          <rect x="58" y="52" width="9" height="12" fill="currentColor" fillOpacity="0.55" stroke="none" />
        </svg>
      );
    case "transformers":
      return (
        <svg {...common}>
          <circle cx="40" cy="40" r="24" />
          <line x1="40" y1="40" x2="40" y2="20" strokeWidth="3" />
          <line x1="40" y1="40" x2="29" y2="24" stroke="var(--hi, currentColor)" strokeWidth="3.2" />
          <circle cx="40" cy="40" r="3.6" fill="currentColor" stroke="none" />
          <text x="40" y="13" textAnchor="middle" fill="currentColor" stroke="none" fontSize="8" fontWeight="700" fontFamily="Geist Mono, monospace">12</text>
          <text x="69" y="43" textAnchor="middle" fill="currentColor" stroke="none" fontSize="8" fontWeight="700" fontFamily="Geist Mono, monospace">3</text>
        </svg>
      );
    case "short_circuit":
      return (
        <svg {...common}>
          <line x1="10" y1="40" x2="70" y2="40" strokeOpacity="0.4" />
          <path d="M12 40 L20 20 L28 54 L36 25 L44 50 L52 29 L60 47 L68 34" stroke="var(--hi, currentColor)" strokeWidth="3" />
          <circle cx="20" cy="20" r="3.4" fill="var(--hi, currentColor)" stroke="none" />
        </svg>
      );
    case "nec_wiring":
      return (
        <svg {...common}>
          <rect x="14" y="14" width="52" height="52" strokeOpacity="0.45" />
          <line x1="14" y1="30" x2="66" y2="30" />
          <line x1="14" y1="46" x2="66" y2="46" />
          <line x1="34" y1="14" x2="34" y2="66" />
          <rect x="38" y="34" width="24" height="8" fill="var(--hi, currentColor)" stroke="none" />
        </svg>
      );
    case "earthing_safety":
      return (
        <svg {...common}>
          <line x1="40" y1="14" x2="40" y2="40" strokeWidth="3" />
          <line x1="18" y1="40" x2="62" y2="40" strokeWidth="3.2" stroke="var(--hi, currentColor)" />
          <line x1="25" y1="50" x2="55" y2="50" strokeWidth="3" />
          <line x1="32" y1="60" x2="48" y2="60" strokeWidth="2.8" />
        </svg>
      );
    case "indian_grid":
      return (
        <svg {...common}>
          <path d="M10 40 Q25 14, 40 40 T70 40" stroke="var(--hi, currentColor)" strokeWidth="3.2" />
          <line x1="10" y1="24" x2="70" y2="24" strokeOpacity="0.45" strokeDasharray="4 4" />
          <line x1="10" y1="56" x2="70" y2="56" strokeOpacity="0.45" strokeDasharray="4 4" />
        </svg>
      );
    case "low_voltage_protection":
      return (
        <svg {...common}>
          <line x1="12" y1="40" x2="28" y2="40" strokeWidth="2.8" />
          <line x1="52" y1="40" x2="68" y2="40" strokeWidth="2.8" />
          <line x1="28" y1="40" x2="50" y2="22" stroke="var(--hi, currentColor)" strokeWidth="3.4" />
          <circle cx="28" cy="40" r="3.6" fill="currentColor" stroke="none" />
          <circle cx="52" cy="40" r="3.6" strokeWidth="2.6" />
          <path d="M36 52 H44 L40 62 Z" fill="var(--hi, currentColor)" stroke="none" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="18" y="14" width="44" height="52" />
          <line x1="28" y1="28" x2="52" y2="28" stroke="var(--hi, currentColor)" strokeWidth="3" />
          <line x1="28" y1="39" x2="52" y2="39" />
          <line x1="28" y1="50" x2="44" y2="50" />
        </svg>
      );
  }
}

export function BookCoverMark({ subject, size = 44 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 48 48",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  if (subject === "circuits" || subject === "power" || subject === "pe") {
    return (
      <svg {...common}>
        <path d="M4 24 H13 L17 14 L23 34 L29 14 L33 24 H44" stroke="var(--hi, currentColor)" />
      </svg>
    );
  }
  if (subject === "signals" || subject === "comms") {
    return (
      <svg {...common}>
        <path d="M4 24 Q12 8, 20 24 T36 24 T44 24" stroke="var(--hi, currentColor)" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="9" y="7" width="30" height="34" />
      <line x1="16" y1="17" x2="32" y2="17" stroke="var(--hi, currentColor)" />
      <line x1="16" y1="25" x2="32" y2="25" />
      <line x1="16" y1="33" x2="26" y2="33" />
    </svg>
  );
}
