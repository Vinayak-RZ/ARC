import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** A copyable command or config snippet. Says "Copied" only when the clipboard took it. */
export function Command({ text, block = false, wrap = false, label = "Copy" }) {
  const [state, setState] = useState("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1600);
  }
  return (
    <div className={`rv-command${block ? " is-block" : ""}${wrap ? " is-wrap" : ""}`}>
      <code>{text}</code>
      <button type="button" className="button-quiet settings-copy" onClick={copy} aria-label={label === "Copy" ? `Copy ${text}` : label}>
        {state === "copied" ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
        <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : label}</span>
      </button>
    </div>
  );
}
