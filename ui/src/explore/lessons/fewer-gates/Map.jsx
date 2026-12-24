import { covers, GRAY, NAMES, ORDER } from "./maths.js";
import "./map.css";

const two = (n) => n.toString(2).padStart(2, "0");
const four = (n) => n.toString(2).padStart(4, "0");

/** A K-map you tap. `picked` cells are being grouped, `kept` is a list of finished terms. */
export function KMap({ ones, any = [], picked, kept = [], onTap }) {
  return (
    <div className="km" role="group" aria-label="Map of all 16 input combinations">
      <span className="km-axis" aria-hidden="true">AB \ CD</span>
      {GRAY.map((c) => <span key={c} className="km-head" aria-hidden="true">{two(c)}</span>)}
      {ORDER.map((m, i) => {
        const one = ones.includes(m);
        const free = any.includes(m);
        const mine = kept.map((t, k) => (covers(t).includes(m) ? k : -1)).filter((k) => k >= 0);
        return [
          i % 4 === 0 ? <span key={`h${m}`} className="km-head" aria-hidden="true">{two(GRAY[i / 4])}</span> : null,
          <button key={m} type="button" className={`km-cell${one ? " is-one" : ""}${mine.length ? " is-kept" : ""}`} aria-pressed={picked.includes(m)} aria-label={`${four(m)}, ${free ? "never happens" : one ? "1" : "0"}${mine.length ? ", covered" : ""}`} onClick={() => onTap(m)}>
            {free ? "×" : one ? "1" : "0"}
            <span className="km-marks" aria-hidden="true">{mine.map((k) => <i key={k} className={`km-mark is-${k % 4}`} />)}</span>
          </button>,
        ];
      })}
    </div>
  );
}

/** Which of the four inputs a term looks at. */
export function Inputs({ term }) {
  return (
    <ul className="km-inputs">
      {NAMES.map((n) => {
        const hit = term?.find(([k]) => k === n);
        return <li key={n} className={hit ? "is-used" : ""}><strong>{n}</strong><span>{!term ? "–" : hit ? `must be ${hit[1]}` : "does not matter"}</span></li>;
      })}
    </ul>
  );
}

/** A term written the way textbooks do, with a bar over "not". */
export const Term = ({ term }) => <span className="km-term">{term.map(([n, v]) => <span key={n} className={v ? "" : "is-not"}>{n}</span>)}</span>;

/** The groups kept so far, each with the colour of its marks on the map. */
export function Kept({ kept, note }) {
  return (
    <div className="km-kept">
      {kept.length ? <ul>{kept.map((t, k) => <li key={k}><i className={`km-mark is-${k % 4}`} aria-hidden="true" /><Term term={t} /><span>{t.length === 1 ? "1 wire" : `${t.length} wires`}</span></li>)}</ul> : <p>No groups yet.</p>}
      <p>{note}</p>
    </div>
  );
}

const SEGMENTS = { a: "M7 4H25", b: "M28 7V23", c: "M28 29V45", d: "M7 48H25", e: "M4 29V45", f: "M4 7V23", g: "M7 26H25" };
const DIGITS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];

/** The digits 0 to 9 on a display whose bottom left bar is driven by `lit`. */
export function Digits({ lit, right }) {
  const wrong = DIGITS.map((_, n) => n).filter((n) => lit(n) !== right.includes(n));
  return (
    <ul className="km-digits" aria-label={wrong.length ? `Digits still wrong: ${wrong.join(", ")}` : "Every digit is right"}>
      {DIGITS.map((segs, n) => (
        <li key={n} className={wrong.includes(n) ? "is-wrong" : ""}>
          <svg viewBox="0 0 32 52" aria-hidden="true">
            {Object.entries(SEGMENTS).map(([s, d]) => <path key={s} d={d} className={`${(s === "e" ? lit(n) : segs.includes(s)) ? "is-on" : ""}${s === "e" ? " is-ours" : ""}`} />)}
          </svg>
          <span>{n}</span>
        </li>
      ))}
    </ul>
  );
}
