import { useEffect, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { useLayout } from "../../store.js";
import { Bench } from "../bench/Bench.jsx";
import { BENCH } from "../bench/fields.js";
import { MachinesPlay } from "./MachinesPlay.jsx";
import { sentMotor } from "./motor.js";
import "./machines.css";

const OTHERS = BENCH.machine.kinds;
const MACHINES = [["induction", "Induction motor"], ...Object.entries(OTHERS).map(([id, k]) => [id, k.name])];
/** Machines: the induction motor you can load and stall, and a small study for each of the other three. */
export default function MachinesPage({ onNavigate }) {
  const [sent] = useState(() => { const s = useLayout.getState().studioPrefill; return s?.kind === "machine" ? s.values || {} : null; });
  const [kind, setKind] = useState(() => (sent && Object.hasOwn(OTHERS, sent.kind) ? sent.kind : "induction"));
  const [motor] = useState(() => (sent && kind === "induction" ? sentMotor(sent) : null));
  useEffect(() => { if (kind === "induction") useLayout.getState().setStudioPrefill(null); }, []); // used once; Bench does this for the others
  const stage = (note) => (
    <StudioStage subject="machines" title="Machines">
      <div className="mx-switch" role="group" aria-label="Machine">
        {MACHINES.map(([id, name]) => <button key={id} type="button" className={id === kind ? "chip is-pressed" : "chip"} aria-pressed={id === kind} onClick={() => setKind(id)}>{name}</button>)}
      </div>
      <p className="st-note" role="status">{note}</p>
    </StudioStage>
  );
  if (kind === "induction") return <MachinesPlay stage={stage} sent={motor} onNavigate={onNavigate} />;
  return <div className="studio-workspace-pane st-column">{stage("")}<Bench studio="machine" only={kind} onNavigate={onNavigate} /></div>;
}
