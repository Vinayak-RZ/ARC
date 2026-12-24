// UI slot stub: copy to ui/src/slots/<id>_studio/<Id>Studio.jsx and add a card to
// ui/src/studio-engine/catalog.js whose `tab` matches the StudioSpec's ui_tab.
// Use the Learning Lab / Cobalt tokens from ui/src/tokens.css (docs/design/DESIGN.md); no raw colours.
import { useEffect, useState } from "react";

export function ExampleStudio() {
  const [session, setSession] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    fetch("/api/example-studio/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((r) => r.json())
      .then(setSession);
  }, []);

  async function setValue(key, value) {
    const res = await fetch(`/api/example-studio/sessions/${session.session_id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: Number(value) }),
    });
    if (res.ok) {
      setSession(await res.json());
      setResult(await (await fetch(`/api/example-studio/sessions/${session.session_id}/compute`)).json());
    }
  }

  if (!session) return <p>Loading…</p>;
  return (
    <section aria-label="Example Studio">
      <label>
        R (Ω) <input type="number" defaultValue={session.diagram.r_ohm} onChange={(e) => setValue("r_ohm", e.target.value)} />
      </label>
      <label>
        C (F) <input type="number" defaultValue={session.diagram.c_farad} onChange={(e) => setValue("c_farad", e.target.value)} />
      </label>
      {result && (
        <p>
          τ = {result.tau_s.toExponential(3)} s, fc = {result.fc_hz.toFixed(2)} Hz
        </p>
      )}
    </section>
  );
}
