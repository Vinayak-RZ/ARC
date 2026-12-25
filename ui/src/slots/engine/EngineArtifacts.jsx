import { useEffect, useState } from "react";
import { DiagramView } from "../../studio-engine/DiagramView.jsx";
import { figuresOf } from "../../studio-engine/spec.js";

const PLOTS = {
  "bode.png": { alt: "Bode plot", caption: "Magnitude and phase" },
  "step.png": { alt: "Step response", caption: "Step response of G(s) on its own" },
};
const DIGITAL_PLOTS = {
  "step.png": { alt: "Discrete step", caption: "Step response, sample by sample" },
  "bode.png": { alt: "z-plane poles", caption: "Poles on the z plane" },
};

function useTable(id, name, on) {
  const [table, setTable] = useState(null);
  useEffect(() => {
    if (!on) return undefined;
    let current = true;
    fetch(`/api/runs/${id}/file/${name}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => current && setTable(d))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [id, name, on]);
  return on ? table : null;
}

function Protection({ table }) {
  return (
    <section className="engine-panel" aria-label="Protection study">
      <h2>Relay settings and the fault</h2>
      <table className="data-table">
        <tbody>
          <tr><th>CT ratio</th><td>{Number(table.ct_ratio).toFixed(1)}</td></tr>
          <tr><th>Pickup, primary side (A)</th><td>{Number(table.pickup_primary_a).toFixed(2)}</td></tr>
          <tr><th>Fault current (A)</th><td>{Number(table.fault_current_a).toFixed(2)}</td></tr>
          <tr><th>Overcurrent trip</th><td>{table.overcurrent_trip ? "yes" : "no"}</td></tr>
        </tbody>
      </table>
    </section>
  );
}

function Buses({ table }) {
  return (
    <section className="engine-panel" aria-label="Power study">
      <h2>Bus voltages</h2>
      <table className="data-table">
        <thead>
          <tr><th>Bus</th><th>|V| (pu)</th><th>Angle (deg)</th></tr>
        </thead>
        <tbody>
          {(table.buses || []).filter((row) => row.bus != null).map((row) => (
            <tr key={row.bus}>
              <td>{row.bus}</td>
              <td>{Number(row.vm_pu).toFixed(4)}</td>
              <td>{Number(row.va_degree).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Curves made from the problem, then what the engine left in the run folder. */
export function EngineArtifacts({ id, recipeId, data }) {
  const files = data?.figure_files || [];
  const curves = figuresOf(data?.diagram);
  const protection = useTable(id, "protection_tables.json", files.includes("protection_tables.json"));
  const power = useTable(id, "power_tables.json", files.includes("power_tables.json"));
  const plots = Object.entries(String(recipeId).includes("digital") ? DIGITAL_PLOTS : PLOTS).filter(([name]) => files.includes(name));
  return (
    <>
      {curves.length ? (
        <div className="diagram-shell">
          <DiagramView diagram={data.diagram} panels={curves} />
        </div>
      ) : null}
      {plots.length ? (
        <section className="engine-panel engine-panel-plots" aria-label="Plots">
          <div className="engine-grid engine-grid-plots">
            {plots.map(([name, { alt, caption }]) => (
              <figure key={name}>
                <img className="plot plot-lg" src={`/api/runs/${id}/file/${name}`} alt={alt} />
                <figcaption>{caption}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}
      {protection ? <Protection table={protection} /> : null}
      {power ? <Buses table={power} /> : null}
    </>
  );
}
