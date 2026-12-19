import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { ArcMascot } from "../mascot/index.js";
import { PageHeader } from "../components/PageHeader.jsx";
import { useLayout } from "../store.js";
import { applyTheme } from "../shell/theme.js";

const TABS = [
  { id: "appearance", label: "Appearance" },
  { id: "agents", label: "Agents" },
  { id: "engines", label: "Engines" },
  { id: "data", label: "Data" },
  { id: "about", label: "About" },
];

/** What each engine unlocks and how to get it. Facts from docs/ARCHITECTURE.md and the install extras. */
const ENGINE_HELP = [
  { match: "numeric", unlocks: "Algebraic checks on every workflow.", fix: "" },
  { match: "spice", unlocks: "Circuit transient and AC simulation checks. Also needs the ngspice program installed.", fix: "uv sync --extra sim" },
  { match: "control", unlocks: "Step, Bode and margin checks in Control Studio.", fix: "uv sync --extra control" },
  { match: "pandapower", unlocks: "Load flow and fault studies.", fix: "uv sync --extra power" },
  { match: "matlab", unlocks: "Optional second opinion through Arc.", fix: "Needs a licensed MATLAB on this machine. Arc works without it." },
  { match: "simulink", unlocks: "Optional plant models through Arc.", fix: "Needs the Simulink Agentic Toolkit. Arc works without it." },
];

function helpFor(name) {
  const n = name.toLowerCase();
  return ENGINE_HELP.find((h) => n.includes(h.match)) || { unlocks: "", fix: "" };
}

function SettingRow({ title, desc, children, stack = false }) {
  return (
    <div className={`rv-setting${stack ? " is-stack" : ""}`}>
      <div className="rv-setting-copy">
        <h3>{title}</h3>
        {desc ? <p>{desc}</p> : null}
      </div>
      <div className="rv-setting-control">{children}</div>
    </div>
  );
}

function Command({ text }) {
  const [done, setDone] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1600);
  }
  return (
    <div className="rv-command">
      <code>{text}</code>
      <button type="button" className="button-quiet settings-copy" onClick={copy} aria-label={`Copy ${text}`}>
        {done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function SettingsPage({ onRunsChange, initialTab = "agents" }) {
  const [tab, setTab] = useState(initialTab);
  const [engines, setEngines] = useState(null);
  const [version, setVersion] = useState("");
  const [dataMsg, setDataMsg] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);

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

  async function clearSamples() {
    setConfirmClear(false);
    const r = await fetch("/api/runs/samples", { method: "DELETE" });
    const body = await r.json();
    setDataMsg(`Removed ${body.removed || 0} sample problem(s).`);
    onRunsChange?.();
  }

  async function reseedSamples() {
    setDataMsg("Adding samples…");
    const r = await fetch("/api/runs/samples", { method: "POST" });
    const body = await r.json();
    if (!r.ok) {
      setDataMsg(body.error || "Could not add samples.");
      return;
    }
    setDataMsg(`Added ${body.seeded || 0} sample problem(s).`);
    onRunsChange?.();
  }

  function pickTheme(mode) {
    setThemeMode(mode);
    applyTheme(mode);
  }

  const ready = engines ? engines.filter((e) => e.available).length : 0;
  const active = TABS.some((t) => t.id === tab) ? tab : "agents";

  return (
    <div className="page-column settings-page rv-settings">
      <PageHeader
        title="Settings"
        lede="Everything runs on this machine. Nothing leaves it unless you copy it."
        aside={<ArcMascot mode="ambient" size={48} label="Arc" />}
      />
      <div className="rv-settings-layout">
        <nav className="rv-settings-nav" aria-label="Settings sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="rv-settings-nav-item"
              aria-current={active === t.id ? "page" : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="rv-settings-main">
          {active === "appearance" ? (
            <section aria-labelledby="set-appearance">
              <h2 id="set-appearance">Appearance</h2>
              <SettingRow title="Theme" desc="Light is the default. Dark suits late-night work.">
                <div className="rv-seg" role="group" aria-label="Theme">
                  {["light", "dark"].map((m) => (
                    <button key={m} type="button" aria-pressed={themeMode === m} onClick={() => pickTheme(m)}>
                      {m === "light" ? "Light" : "Dark"}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow title="Keyboard" desc="Move without the mouse.">
                <dl className="rv-keys">
                  <div>
                    <dt>Command palette</dt>
                    <dd><kbd>Ctrl</kbd> <kbd>K</kbd></dd>
                  </div>
                  <div>
                    <dt>Toggle sidebar</dt>
                    <dd><kbd>Ctrl</kbd> <kbd>B</kbd></dd>
                  </div>
                  <div>
                    <dt>Solve from Home</dt>
                    <dd><kbd>Ctrl</kbd> <kbd>Enter</kbd></dd>
                  </div>
                </dl>
              </SettingRow>
            </section>
          ) : null}

          {active === "agents" ? (
            <section aria-labelledby="set-agents">
              <h2 id="set-agents">Agents</h2>
              <p className="rv-lede">
                Cursor, Claude Code, Codex and ChatGPT desktop can run Arc's workflows over MCP. Arc cannot see whether one is
                connected, so check inside the agent.
              </p>
              <SettingRow
                stack
                title="1. Install Arc's agent cards"
                desc="Copies the specialist agent cards into the agent folders of your coursework project, never this repository."
              >
                <Command text="electrical-engineer hosts install --host all" />
              </SettingRow>
              <SettingRow
                stack
                title="2. Start the MCP server"
                desc="Your agent starts this itself once it is configured. Run it by hand to check that it starts."
              >
                <Command text="electrical-engineer mcp" />
              </SettingRow>
            </section>
          ) : null}

          {active === "engines" ? (
            <section aria-labelledby="set-engines">
              <h2 id="set-engines">Engines</h2>
              <p className="rv-lede">
                {engines === null
                  ? "Checking this Python environment…"
                  : `${ready} of ${engines.length} engines are ready. A result that needs a missing engine is marked Unchecked, never guessed.`}
              </p>
              {(engines || []).map((row) => {
                const help = helpFor(row.name);
                return (
                  <SettingRow key={row.name} title={row.name} desc={help.unlocks}>
                    <div className="rv-engine-state">
                      <span className={`rv-status${row.available ? "" : " is-open"}`}>
                        {row.available ? "Ready" : "Not installed"}
                      </span>
                      {!row.available && help.fix ? (
                        help.fix.startsWith("uv ") ? <Command text={help.fix} /> : <span className="rv-row-meta">{help.fix}</span>
                      ) : null}
                    </div>
                  </SettingRow>
                );
              })}
            </section>
          ) : null}

          {active === "data" ? (
            <section aria-labelledby="set-data">
              <h2 id="set-data">Data</h2>
              <SettingRow title="Where your work lives" desc="Every problem is saved as a folder you can open, copy or delete.">
                <Command text="./runs" />
              </SettingRow>
              <SettingRow title="Sample problems" desc="Worked examples that fill an empty Home. Your own problems are never touched.">
                <div className="rv-actions">
                  <button type="button" className="button-secondary" onClick={reseedSamples}>
                    Add samples
                  </button>
                  {confirmClear ? (
                    <>
                      <button type="button" className="button-primary" onClick={clearSamples}>
                        Remove samples
                      </button>
                      <button type="button" className="button-quiet" onClick={() => setConfirmClear(false)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" className="button-secondary" onClick={() => setConfirmClear(true)}>
                      Clear samples
                    </button>
                  )}
                </div>
                {dataMsg ? <p className="rv-note" role="status">{dataMsg}</p> : null}
              </SettingRow>
            </section>
          ) : null}

          {active === "about" ? (
            <section aria-labelledby="set-about">
              <h2 id="set-about">About</h2>
              <SettingRow title="Arc" desc="Your Electrical Engineering Workspace. Learn, solve, simulate and build.">
                <span className="rv-row-meta">electrical-engineer {version || "…"}</span>
              </SettingRow>
              <SettingRow title="Source" desc="Apache-2.0. No commercial textbooks are shipped.">
                <a className="rv-link" href="https://github.com/Vinayak-RZ/Electrical-Engineer" target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </SettingRow>
              <SettingRow title="Frontier scorecard" desc="What Arc can and cannot check today, as JSON.">
                <a className="rv-link" href="/api/frontier/scorecard" target="_blank" rel="noreferrer">
                  Open scorecard
                </a>
              </SettingRow>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
