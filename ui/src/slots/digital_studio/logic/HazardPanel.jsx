import { explainHazard } from "./logicModel.js";
import { TimingWaveform } from "./TimingWaveform.jsx";

function fixedText(h) {
  return Object.entries(h.fixed || {})
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");
}

/** Signals worth drawing for a hazard: the changing input, the terms feeding the output gate, the output. */
export function hazardSignals(logic, h) {
  const out = (logic?.outputs || []).find((o) => o.id === h.output);
  const ids = [h.changing];
  const gates = new Map((logic?.gates || []).map((g) => [g.id, g]));
  const driver = out ? gates.get(out.from) : null;
  if (driver) {
    for (const s of driver.inputs || []) if (gates.has(s)) ids.push(s);
    if (ids.length === 1) ids.push(driver.id);
  }
  ids.push(h.output);
  return [...new Set(ids)];
}

export function HazardPanel({
  logic,
  analysis,
  hazards,
  selected,
  fixed,
  stale,
  onSelect,
  onFix,
  toggle,
  order,
}) {
  const shown = selected || fixed;
  const flat = !selected && !!fixed;
  return (
    <div className={`ds-hazards${stale ? " is-stale" : ""}`} data-testid="hazard-panel">
      <div className="ds-hazard-side">
        {!hazards.length ? (
          <p className="hint">
            {fixed ? "No hazards left for any single-input change." : "No hazards found for any single-input change."}
          </p>
        ) : (
          <ul className="ds-hazard-list">
            {hazards.map((h, i) => (
              <li
                key={`${h.output}-${h.kind}-${h.changing}-${i}`}
                className={`ds-hazard-row${selected === h ? " is-selected" : ""}`}
                data-testid="hazard-row"
              >
                <button type="button" className="ds-hazard-main" onClick={() => onSelect(h)}>
                  <strong>
                    {h.kind} hazard on {h.output}
                  </strong>
                  <span className="hint">
                    when {h.changing} changes{fixedText(h) ? ` with ${fixedText(h)}` : ""}
                    {h.fix_term ? ` \u00b7 consensus term ${h.fix_term}` : ""}
                  </span>
                </button>
                {h.fixable ? (
                  <button type="button" className="cs-btn cs-btn-secondary" onClick={() => onFix(h)}>
                    Add consensus term
                  </button>
                ) : (
                  <span className="hint">No automatic fix</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="ds-hazard-plot">
        {shown && analysis ? (
          <>
            <p className="ds-hazard-explain" data-testid="hazard-explain">
              {flat
                ? `The consensus term ${shown.fix_term} now covers minterms ${(shown.minterms || []).join(" and ")}, so ${shown.output} stays flat.`
                : explainHazard(shown, analysis.truth)}
            </p>
            <TimingWaveform
              waveforms={analysis.waveforms}
              glitches={analysis.glitches || []}
              criticalDelay={analysis.static?.critical_path?.delay_ns}
              toggle={toggle}
              order={order}
              show={hazardSignals(logic, shown)}
              stale={stale}
              testId="hazard-waveform"
            />
          </>
        ) : (
          <p className="hint">{hazards.length ? "Select a hazard to replay it." : "Nothing to replay."}</p>
        )}
      </div>
    </div>
  );
}
