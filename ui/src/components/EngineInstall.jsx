import { Command } from "./Command.jsx";
import { SYSTEMS } from "../lib/engineHelp.js";
import "./EngineInstall.css";

export function SystemPicker({ value, onChange }) {
  return (
    <div className="su-hosts" role="group" aria-label="Your computer">
      {SYSTEMS.map((s) => (
        <button key={s.id} type="button" className="chip" aria-pressed={value === s.id} onClick={() => onChange(s.id)}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** Copyable install steps for one engine on one system. */
export function EngineInstall({ help, system }) {
  const steps = help.install?.[system];
  if (!steps) return help.note ? <p className="su-note">{help.note}</p> : null;
  return steps.map((step) => (
    <div key={step.text} className="su-install">
      <p>{step.label}</p>
      <Command text={step.text} block={step.text.includes("\n")} />
    </div>
  ));
}
