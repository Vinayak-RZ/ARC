import { useEffect, useState } from "react";
import { Bot, Check, Cpu, Database, Info, Keyboard, Palette } from "lucide-react";
import { AssistantConnect } from "../components/AssistantConnect.jsx";
import { Command } from "../components/Command.jsx";
import { EngineInstall, SystemPicker } from "../components/EngineInstall.jsx";
import "../components/SetupGuide.css";
import { detectSystem, engineSummary, helpFor } from "../lib/engineHelp.js";
import { useLayout } from "../store.js";
import { applyTheme } from "../shell/theme.js";
import { applyAppearance, DEFAULTS, FONTS, getAppearance, MOTION, TEXT_SIZES } from "../shell/appearance.js";

const TABS = [
  { id: "appearance", label: "Appearance", Icon: Palette, desc: "Theme, font, text size and motion. Remembered on this machine." },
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

const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Same as system" },
];

function ThemeArt({ mode }) {
  const parts = <><i className="a" /><i className="b" /><i className="c" /><i className="d" /></>;
  if (mode !== "system") return <span className={`rv-theme-art is-${mode}`} aria-hidden="true">{parts}</span>;
  return (
    <span className="rv-theme-art is-light" aria-hidden="true">
      {parts}
      <span className="rv-theme-art half is-dark">{parts}</span>
    </span>
  );
}

function Choice({ label, options, value, onChange }) {
  return (
    <div className="rv-segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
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

export function SettingsPage({ onRunsChange, initialTab = "agents" }) {
  const [tab, setTab] = useState(initialTab);
  const [engines, setEngines] = useState(null);
  const [version, setVersion] = useState("");
  const [system, setSystem] = useState(detectSystem);
  const [dataMsg, setDataMsg] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const sidebarCollapsed = useLayout((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useLayout((s) => s.setSidebarCollapsed);
  const [look, setLook] = useState(getAppearance);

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

  function changeLook(patch) {
    const next = { ...look, ...patch };
    setLook(next);
    applyAppearance(next);
  }

  function resetLook() {
    changeLook(DEFAULTS);
    pickTheme("light");
    setSidebarCollapsed(false);
  }

  const { ready, total } = engineSummary(engines);
  const active = TABS.some((t) => t.id === tab) ? tab : "agents";
  const current = TABS.find((t) => t.id === active);

  return (
    <div className="page-column settings-page rv-settings">
            <div className="bc-page-stage" data-subject="circuits">
        <div className="bc-page-stage-in">
          <h1 className="bc-page-stage-title">Settings.</h1>
        </div>
      </div>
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
              <SettingRow stack title="Theme" desc="Same as system follows your computer, and changes when it does.">
                <div className="rv-themes" role="radiogroup" aria-label="Theme">
                  {THEMES.map((t) => (
                    <button key={t.id} type="button" role="radio" aria-checked={themeMode === t.id} className="rv-theme" onClick={() => pickTheme(t.id)}>
                      <ThemeArt mode={t.id} />
                      <span className="rv-theme-label">
                        {t.label}
                        {themeMode === t.id ? <Check size={14} aria-hidden /> : null}
                      </span>
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow stack title="Font" desc="Used everywhere except formulas and code.">
                <div className="rv-fonts" role="radiogroup" aria-label="Font">
                  {FONTS.map((f) => (
                    <button key={f.id} type="button" role="radio" aria-checked={look.font === f.id} className="rv-font" style={{ fontFamily: f.stack }} onClick={() => changeLook({ font: f.id })}>
                      <strong>{f.label}</strong>
                      <span>{f.note}</span>
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow title="Text size" desc="Pages, menus and dialogs. Studio canvases have their own zoom.">
                <Choice label="Text size" options={TEXT_SIZES} value={look.text} onChange={(text) => changeLook({ text })} />
              </SettingRow>
              <SettingRow title="Motion" desc="Reduced turns off animations and transitions.">
                <Choice label="Motion" options={MOTION} value={look.motion} onChange={(motion) => changeLook({ motion })} />
              </SettingRow>
              <SettingRow title="Sidebar" desc="Ctrl+B switches it from anywhere. On a laptop, studios start with icons to leave more room.">
                <Choice
                  label="Sidebar"
                  options={[{ id: "names", label: "Names" }, { id: "icons", label: "Icons only" }]}
                  value={sidebarCollapsed ? "icons" : "names"}
                  onChange={(v) => setSidebarCollapsed(v === "icons")}
                />
              </SettingRow>
              <SettingRow title="Start over" desc="Puts everything on this page back to how it came.">
                <button type="button" className="button-secondary" onClick={resetLook}>
                  Reset appearance
                </button>
              </SettingRow>
            </div>
          ) : null}

          {active === "shortcuts" ? (
            <div className="rv-card">
              <SettingRow title="Search" desc="Find any lesson, formula, problem or page.">
                <span className="rv-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
              </SettingRow>
              <SettingRow title="Toggle sidebar" desc="Collapse the sidebar to icons.">
                <span className="rv-keys"><kbd>Ctrl</kbd><kbd>B</kbd></span>
              </SettingRow>
            </div>
          ) : null}

          {active === "agents" ? (
            <div className="rv-card">
              <SettingRow stack title="Connect your assistant" desc="It then works on the same circuits and problems as you.">
                <AssistantConnect />
              </SettingRow>
              <SettingRow
                stack
                title="Add specialist helpers (optional)"
                desc="Run this inside your coursework folder. It adds one helper per subject for Claude Code, Cursor and Codex."
              >
                <Command text="electrical-engineer hosts install --into . --host all" />
              </SettingRow>
            </div>
          ) : null}

          {active === "engines" ? (
            <>
              <p className="rv-summary">
                <strong>{engines === null ? "…" : ready}</strong> of {engines ? total : "…"} ready. MATLAB and Simulink are optional. Restart Arc after installing something.
              </p>
              <SystemPicker value={system} onChange={setSystem} />
              <div className="rv-card">
                {(engines || []).map((row) => {
                  const help = helpFor(row.name);
                  return (
                    <SettingRow key={row.name} title={row.name} desc={help.unlocks}>
                      <div className="rv-engine-state">
                        <span className={`rv-status${row.available ? "" : " is-open"}`}>
                          {row.available ? "Ready" : "Not installed"}
                        </span>
                        {row.available ? null : <EngineInstall help={help} system={system} />}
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
                <a className="rv-link" href="https://github.com/Vinayak-RZ/ARC" target="_blank" rel="noreferrer">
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
