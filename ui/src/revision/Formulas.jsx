import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import "./formulas.css";

/** One rendered equation. The tex comes from our own curated data file. */
export function Tex({ tex, block = false }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: block, output: "htmlAndMathml" }),
    [tex, block],
  );
  return <span className="rm-tex" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The formulas and key results of a concept, one labelled row each. */
export function FormulaList({ formulas, large = false }) {
  if (!formulas?.length) return null;
  return (
    <ul className={`rm-formulas${large ? " is-large" : ""}`} aria-label="Formulas and key results">
      {formulas.map((f) => (
        <li key={f.label}>
          <span className="rm-formula-label">{f.label}</span>
          <span className="rm-formula-tex">
            <Tex tex={f.tex} block />
          </span>
        </li>
      ))}
    </ul>
  );
}
