import { useEffect, useState } from "react";
import { Bot, Check, Copy, Cpu, Database, Info, Keyboard, Palette } from "lucide-react";
import { PageHeader } from "../components/PageHeader.jsx";
import { useLayout } from "../store.js";
import { applyTheme } from "../shell/theme.js";

const TABS = [
  { id: "appearance", label: "Appearance", Icon: Palette, desc: "How Arc looks on this machine." },
  { id: "shortcuts", label: "Shortcuts", Icon: Keyboard, desc: "Move around without the mouse." },
  { id: "agents", label: "Agents", Icon: Bot, desc: "Let Cursor, Claude Code, Codex or ChatGPT desktop run Arc's workflows over MCP." },
  { id: "engines", label: "Engines", Icon: Cpu, desc: "A result that needs a missing engine is marked Unchecked, never guessed." },
  { id: "data", label: "Data", Icon: Database, desc: "Everything runs on this machine. Nothing leaves it unless you copy it." },
  { id: "about", label: "About", Icon: Info, desc: "Version, source and scorecard." },
];
const GROUPS = [
  { label: "Workspace", ids: ["appearance", "shortcuts", "data"] },
  { label: "Connections", ids: ["agents", "engines"] },
  { label: "Product", ids: ["about"] },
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
  const current = TABS.find((t) => t.id === active);

  return (
    <div className="page-column settings-page rv-settings">
      <PageHeader title="Settings" />
      <div className="rv-settings-layout">
        <nav className="rv-settings-nav" aria-label="Settings sections">
          {GROUPS.map((g) => (
            <div key={g.label} className="rv-settings-group">
              <p className="rv-settings-group-label">{g.label}</p>
              {g.ids.map((id) => {
                const t = TABS.find((x) => x.id === id);
                const Icon = t.Icon;
                return (
                  <button
                    key={id}
                    type="button"
                    className="rv-settings-nav-item"
                    aria-current={active === id ? "page" : undefined}
                    onClick={() => setTab(id)}
                  >
                    <Icon size={16} strokeWidth={1.5} aria-hidden />
                    {t.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="rv-settings-main">
          <header className="rv-settings-head">
            <h2>{current.label}</h2>
            <p>{current.desc}</p>
          </header>

          {active === "appearance" ? (
            <div className="rv-card">
              <SettingRow stack title="Theme" desc="Choose how Arc looks. It is remembered on this machine.">
                <div className="rv-themes" role="radiogroup" aria-label="Theme">
                  {["light", "dark"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={themeMode === m}
                      className="rv-theme"
                      onClick={() => pickTheme(m)}
                    >
                      <span className={`rv-theme-art is-${m}`} aria-hidden="true">
                        <i className="a" />
                        <i className="b" />
                        <i className="c" />
                        <i className="d" />
                      </span>
                      <span className="rv-theme-label">
                        {m === "light" ? "Light" : "Dark"}
                        {themeMode === m ? <Check size={14} aria-hidden /> : null}
                      </span>
                    </button>
                  ))}
                </div>
              </SettingRow>
            </div>
          ) : null}

          {active === "shortcuts" ? (
            <div className="rv-card">
              <SettingRow title="Command palette" desc="Jump to any page, problem or studio.">
                <span className="rv-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
              </SettingRow>
              <SettingRow title="Toggle sidebar" desc="Collapse the sidebar to icons.">
                <span className="rv-keys"><kbd>Ctrl</kbd><kbd>B</kbd></span>
              </SettingRow>
              <SettingRow title="Solve from Home" desc="Send the problem in the composer.">
                <span className="rv-keys"><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
              </SettingRow>
            </div>
          ) : null}

          {active === "agents" ? (
            <div className="rv-card">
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
              <SettingRow title="Connection status" desc="Arc cannot see whether an agent is connected. Check inside the agent.">
                <span className="rv-row-meta">Cursor · Claude Code · Codex · ChatGPT desktop</span>
              </SettingRow>
            </div>
          ) : null}

          {active === "engines" ? (
            <>
              <p className="rv-summary">
                <strong>{engines === null ? "…" : ready}</strong> of {engines ? engines.length : "…"} ready
              </p>
              <div className="rv-card">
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
              </div>
            </>
          ) : null}

          {active === "data" ? (
            <div className="rv-card">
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
            </div>
          ) : null}

          {active === "about" ? (
            <div className="rv-card">
              <SettingRow title="Version" desc="Your Electrical Engineering Workspace.">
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
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
