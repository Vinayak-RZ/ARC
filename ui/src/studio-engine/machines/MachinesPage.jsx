import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { useLayout } from "../../store.js";
import { Bench } from "../bench/Bench.jsx";
import "./machines.css";

// Each machine is loaded when it is chosen. The ones without a page of their own yet open as a small study.
const PLAY = { induction: lazy(() => import("./MachinesPlay.jsx")), dc: lazy(() => import("./DcPlay.jsx")), synchronous: lazy(() => import("./GeneratorPlay.jsx")) };
const MACHINES = [["induction", "Induction motor"], ["transformer", "Transformer"], ["synchronous", "Synchronous generator"], ["dc", "DC motor"]];

/** Machines: four of them to load, drag and spoil. */
export default function MachinesPage({ onNavigate }) {
  const [sent, setSent] = useState(() => { const s = useLayout.getState().studioPrefill; return s?.kind === "machine" ? s.values || {} : null; });
  const [kind, setKind] = useState(() => (sent && MACHINES.some(([id]) => id === sent.kind) ? sent.kind : "induction"));
  const Play = PLAY[kind];
  useEffect(() => { if (Play) useLayout.getState().setStudioPrefill(null); }, []); // used once; Bench does this for the others
  const choices = useRef(null), pressed = useRef(false);
  // On a phone the switch scrolls sideways. Keep the chosen machine in sight.
  // The bar belongs to the machine's own page, so it is a new one after each choice: the keyboard moves over to it.
  const show = (n) => {
    if (!n || n === choices.current) return;
    choices.current = n;
    const chosen = n.querySelector("[aria-pressed=true]");
    chosen.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (pressed.current) chosen.focus({ preventScroll: true });
  };
  const stage = (note) => (
    <StudioStage subject="machines" title="Machines">
      <div className="mx-switch" ref={show} role="group" aria-label="Machine">
        {MACHINES.map(([id, name]) => <button key={id} type="button" className={id === kind ? "chip is-pressed" : "chip"} aria-pressed={id === kind} onClick={() => { pressed.current = true; setSent(null); setKind(id); }}>{name}</button>)}
      </div>
      <p className="st-note" role="status">{note}</p>
    </StudioStage>
  );
  if (!Play) return <div className="studio-workspace-pane st-column">{stage("")}<Bench key={kind} studio="machine" only={kind} onNavigate={onNavigate} /></div>;
  return (
    <Suspense fallback={<div className="mx">{stage("")}<div className="mx-floor mx-wait" aria-busy="true" /></div>}>
      <Play key={kind} stage={stage} sent={sent} onSent={() => setSent(null)} onNavigate={onNavigate} />
    </Suspense>
  );
}
