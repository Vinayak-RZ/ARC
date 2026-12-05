import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { useLayout } from "../store.js";
import { applyTheme } from "../shell/theme.js";
import { ArcMascot } from "../mascot/index.js";

const TABS = [
  { id: "agents", label: "Agents" },
  { id: "engines", label: "Engines" },
  { id: "appearance", label: "Appearance" },
  { id: "data", label: "Data" },
  { id: "about", label: "About" },
];

export function SettingsPage({ onRunsChange, initialTab = "agents" }) {
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const [tab, setTab] = useState(initialTab);
  const [engines, setEngines] = useState([]);
  const [version, setVersion] = useState("");
  const [dataMsg, setDataMsg] = useState("");

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch("/api/engines")
      .then((r) => r.json())
      .then((d) => {
        setEngines(d.engines || []);
        setVersion(d.version || "");
      })
      .catch(() => setEngines([]));
  }, []);

  function setTheme(mode) {
    setThemeMode(mode);
    applyTheme(mode);
  }

  async function clearSamples() {
    setDataMsg("");
    const r = await fetch("/api/runs/samples", { method: "DELETE" });
    const body = await r.json();
    setDataMsg(`Removed ${body.removed || 0} sample run(s).`);
    onRunsChange?.();
  }

  async function reseedSamples() {
    setDataMsg("Seeding…");
    const r = await fetch("/api/runs/samples", { method: "POST" });
    const body = await r.json();
    if (!r.ok) {
      setDataMsg(body.error || "Seed failed");
      return;
    }
    setDataMsg(`Seeded ${body.seeded || 0} sample run(s).`);
    onRunsChange?.();
  }

  function copy(text) {
    navigator.clipboard?.writeText(text);
  }

  return (
    <div className="page-column settings-page settings-page-rail">
      <header className="page-header page-header-row settings-hero">
        <div className="page-header-copy">
          <h1>Settings</h1>
          <p className="home-lede">Local lab preferences. Nothing leaves this machine unless you copy it.</p>
        </div>
        <ArcMascot mode="ambient" size={48} label="Arc" />
      </header>
      <div className="settings-layout">
        <nav className="settings-rail" aria-label="Settings sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="settings-rail-item"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="settings-main">
          {tab === "agents" ? (
            <section className="settings-section card-surface">
              <h2>Agents</h2>
              <p className="hint">Connect a coding agent via MCP. Config stays on your machine.</p>
              <div className="home-cli-wrap">
                <pre className="home-cli">electrical-engineer mcp</pre>
                <button type="button" className="button-quiet settings-copy" onClick={() => copy("electrical-engineer mcp")}>
                  <Copy size={14} aria-hidden /> Copy
                </button>
              </div>
              <div className="home-cli-wrap">
                <pre className="home-cli">electrical-engineer hosts install --host all</pre>
                <button
                  type="button"
                  className="button-quiet settings-copy"
                  onClick={() => copy("electrical-engineer hosts install --host all")}
                >
                  <Copy size={14} aria-hidden /> Copy
                </button>
              </div>
            </section>
          ) : null}
          {tab === "engines" ? (
            <section className="settings-section card-surface">
              <h2>Engines</h2>
              <p className="hint">Live availability from this Python environment.</p>
              <table className="settings-engine-table">
                <thead>
                  <tr>
                    <th>Engine</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {engines.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>
                        <span className={`engine-tag${row.available ? " is-on" : ""}`}>
                          {row.available ? "Available" : row.detail || "Not installed"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}
          {tab === "appearance" ? (
            <section className="settings-section card-surface">
              <h2>Appearance</h2>
              <p className="hint">Choose a theme or follow your device setting automatically.</p>
              <div className="settings-segmented" role="group" aria-label="Theme">
                {["automatic", "light", "dark"].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="settings-segmented-btn"
                    aria-pressed={themeMode === m ? "true" : "false"}
                    onClick={() => setTheme(m)}
                  >
                    {m === "automatic" ? "Automatic" : m.charAt(0).toUpperCase() + m.slice(1)}
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {tab === "data" ? (
            <section className="settings-section card-surface">
              <h2>Data</h2>
              <p className="hint">Runs live under ./runs in the working directory.</p>
              <div className="settings-data-actions">
                <button type="button" className="button-secondary" onClick={clearSamples}>
                  Clear samples
                </button>
                <button type="button" className="button-primary" onClick={reseedSamples}>
                  Re-add samples
                </button>
              </div>
              {dataMsg ? <p className="hint">{dataMsg}</p> : null}
            </section>
          ) : null}
          {tab === "about" ? (
            <section className="settings-section card-surface">
              <h2>About</h2>
              <p className="hint">
                Your Electrical Engineering Workspace · <strong>electrical-engineer {version || "…"}</strong>
              </p>
              <p className="hint">
                <a href="https://github.com/Vinayak-RZ/Electrical-Engineer" target="_blank" rel="noreferrer">
                  Source on GitHub
                </a>
                {" · "}
                <a href="/api/frontier/scorecard" target="_blank" rel="noreferrer">
                  Frontier scorecard (JSON)
                </a>
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
