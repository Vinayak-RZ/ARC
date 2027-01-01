import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { useLayout } from "../../store.js";
import "./machines.css";

// Each machine is loaded when it is chosen.
const MACHINES = [
  ["induction", "Induction motor", lazy(() => import("./MachinesPlay.jsx"))],
  ["transformer", "Transformer", lazy(() => import("./TransformerPlay.jsx"))],
  ["synchronous", "Synchronous generator", lazy(() => import("./GeneratorPlay.jsx"))],
  ["dc", "DC motor", lazy(() => import("./DcPlay.jsx"))],
];

/** The machine the address asks for, so that Back and a link open the one that was there. Without one it is the induction motor. */
const asked = () => new URLSearchParams(window.location.search).get("machine");

/** Machines: four of them to load, drag and spoil. */
export default function MachinesPage({ onNavigate }) {
  const [sent, setSent] = useState(() => { const s = useLayout.getState().studioPrefill; return s?.kind === "machine" ? s.values || {} : null; });
  const [kind, setKind] = useState(() => { const want = sent ? sent.kind : asked(); return MACHINES.some(([id]) => id === want) ? want : "induction"; });
  const Play = MACHINES.find(([id]) => id === kind)[2];
  useEffect(() => useLayout.getState().setStudioPrefill(null), []); // used once
  useEffect(() => {
    const url = new URL(window.location.href);
    if (kind === "induction") url.searchParams.delete("machine"); else url.searchParams.set("machine", kind);
    window.history.replaceState(window.history.state, "", url);
  }, [kind]);
  const choices = useRef(null), pressed = useRef(false);
  const kept = useRef({}).current; // what each machine was set to, while the student looks at another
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
  return (
    <Suspense fallback={<div className="mx">{stage("")}<div className="mx-floor mx-wait" aria-busy="true" /></div>}>
      <Play key={kind} kept={(kept[kind] ||= {})} stage={stage} sent={sent} onSent={() => setSent(null)} onNavigate={onNavigate} />
    </Suspense>
  );
}
