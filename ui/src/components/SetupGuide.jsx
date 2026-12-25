import { useEffect, useRef, useState } from "react";
import { GraduationCap, ListChecks, Workflow } from "lucide-react";
import { HelpDialog } from "./HelpDialog.jsx";
import { AssistantConnect } from "./AssistantConnect.jsx";
import { EngineInstall, SystemPicker } from "./EngineInstall.jsx";
import { detectSystem, engineSummary, helpFor } from "../lib/engineHelp.js";
import "./SetupGuide.css";

const STEPS = ["Check this machine", "Connect an assistant", "Choose a start"];

function MachineStep({ engines, checking, onRecheck }) {
  const { core, ready, total } = engineSummary(engines);
  const [system, setSystem] = useState(detectSystem);
  return (
    <>
      <p>
        Arc already works. Each engine below lets it check more kinds of answer. Without one, those answers are marked
        Unchecked, never guessed.
      </p>
      {engines === null ? <p role="status">Checking this machine…</p> : null}
      {engines?.length === 0 ? <p role="alert">Arc could not read the engine list. Check that Arc is still running, then try again.</p> : null}
      {total && ready < total ? <SystemPicker value={system} onChange={setSystem} /> : null}
      <ul className="su-engines">
        {core.map((row) => {
          const help = helpFor(row.name);
          return (
            <li key={row.name}>
              <div className="su-engine-head">
                <strong>{help.plain}</strong>
                <span className={`rv-status${row.available ? "" : " is-open"}`}>{row.available ? "Ready" : "Not installed"}</span>
              </div>
              <p>{help.unlocks}</p>
              {row.available ? null : <EngineInstall help={help} system={system} />}
            </li>
          );
        })}
      </ul>
      <div className="su-recheck">
        <button type="button" className="button-secondary" onClick={onRecheck} disabled={checking}>
          {checking ? "Checking…" : "Check again"}
        </button>
        <span role="status">
          {total ? `${ready} of ${total} ready.` : ""} {total && ready < total ? "Restart Arc after installing something." : ""}
        </span>
      </div>
    </>
  );
}

function AssistantStep() {
  return (
    <>
      <p>
        Optional. With an assistant connected, you and it work on the same circuits and problems, and Arc checks its
        numbers too.
      </p>
      <AssistantConnect />
    </>
  );
}

function StartStep({ busy, onStart }) {
  const choices = [
    { id: "learn", Icon: GraduationCap, title: "Understand a topic", note: "Read the idea, then see its formulas and what it builds on." },
    { id: "solve", Icon: ListChecks, title: "See a solved problem", note: "Open a circuit step response with its working and its check." },
    { id: "build", Icon: Workflow, title: "Build a circuit", note: "Place parts, wire them up and run a simulation." },
  ];
  return (
    <>
      <p>What would you like to do first? You can reach all three from the sidebar at any time.</p>
      <ul className="su-choices">
        {choices.map(({ id, Icon, title, note }) => (
          <li key={id}>
            <button type="button" disabled={busy} onClick={() => onStart(id)}>
              <Icon size={18} strokeWidth={1.5} aria-hidden />
              <span>
                <strong>{title}</strong>
                <span>{note}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** First-run setup. Every step can be skipped, and Home can reopen it. */
export function SetupGuide({ engines, checking, busy, onRecheck, onStart, onSkip, onClose }) {
  const [step, setStep] = useState(0);
  const headingRef = useRef(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
  }, [step]);

  function go(next) {
    moved.current = true;
    setStep(next);
  }

  return (
    <HelpDialog title="Set up Arc" onClose={onClose} testId="setup-guide">
      <ol className="su-steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => go(i)}>
              <span aria-hidden="true">{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>
      <h3 className="su-heading" ref={headingRef} tabIndex={-1}>
        {STEPS[step]}
      </h3>
      {step === 0 ? <MachineStep engines={engines} checking={checking} onRecheck={onRecheck} /> : null}
      {step === 1 ? <AssistantStep /> : null}
      {step === 2 ? <StartStep busy={busy} onStart={onStart} /> : null}
      <footer className="su-foot">
        <button type="button" className="su-skip" onClick={onSkip}>
          Skip setup
        </button>
        <span className="su-foot-end">
          {step > 0 ? (
            <button type="button" className="button-secondary" onClick={() => go(step - 1)}>
              Back
            </button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <button type="button" className="button-primary" onClick={() => go(step + 1)}>
              Continue
            </button>
          ) : null}
        </span>
      </footer>
    </HelpDialog>
  );
}
