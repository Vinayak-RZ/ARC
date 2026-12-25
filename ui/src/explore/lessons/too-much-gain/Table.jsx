import "./table.css";
import { B, column, flips } from "./maths.js";

const show = (v) => (Math.abs(v) < 0.005 ? "0" : Number(v.toFixed(2)).toString().replace("-", "−"));

/** The Routh table. Only the first column decides, so it is the one that is coloured. */
export function Table({ a, k }) {
  const col = column(a, k);
  const rows = [["s³", col[0], B], ["s²", col[1], k], ["s¹", col[2], 0], ["s⁰", col[3], ""]];
  return (
    <table className="ro-table" aria-label={`Routh table, ${flips(col)} sign changes`}>
      <thead><tr><td /><th scope="col">first column</th><th scope="col">second</th></tr></thead>
      <tbody>
        {rows.map(([name, first, second], i) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td className={first > 0 ? "is-up" : "is-down"}>{show(first)}<small>{i === 2 ? `(${show(a)} × ${B} − ${show(k)}) ÷ ${show(a)}` : ""}</small></td>
            <td>{second === "" ? "" : show(second)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
