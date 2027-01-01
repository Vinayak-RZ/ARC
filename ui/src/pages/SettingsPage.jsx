import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Bot, Check, Cpu, Database, Info, Keyboard, Palette, RefreshCw, User } from "lucide-react";
import { Command } from "../components/Command.jsx";
import { EngineInstall, SystemPicker } from "../components/EngineInstall.jsx";
import { detectSystem, engineSummary, helpFor } from "../lib/engineHelp.js";
import { YouSettings } from "../onboarding/YouSettings.jsx";
import { useLayout } from "../store.js";
import { applyTheme } from "../shell/theme.js";
import { applyAppearance, DEFAULTS, FONTS, getAppearance, MOTION, TEXT_SIZES } from "../shell/appearance.js";
import "./settings-bc.css";

const TABS = [
  { id: "appearance", label: "Appearance", Icon: Palette, desc: "Theme, font, text size and motion saved on this device." },
  { id: "you", label: "You", Icon: User, desc: "What you told Arc when it first opened. It stays on this device." },
  { id: "engines", label: "Engines & Solvers", Icon: Cpu, desc: "A result that needs a missing engine stays marked Unchecked instead of guessed." },
  { id: "shortcuts", label: "Shortcuts", Icon: Keyboard, desc: "Move around Arc and scrub controls without the mouse." },
  { id: "data", label: "Data & Storage", Icon: Database, desc: "Everything runs locally. Nothing leaves this machine unless you copy it." },
  { id: "about", label: "About", Icon: Info, desc: "Version, source repository and frontier scorecard." },
];

const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "Same as system" },
];

function ThemeSwatch({ mode }) {
  if (mode === "system") {
    return (
      <div className="st-theme-swatch is-system" aria-hidden="true">
        <div className="st-sys-light">
          <div className="st-swatch-stage" />
          <div className="st-swatch-paper" />
        </div>
        <div className="st-sys-dark">
          <div className="st-swatch-stage" style={{ background: "#2c3849" }} />
          <div className="st-swatch-paper" style={{ background: "#0f151e", borderTopColor: "#283649" }} />
        </div>
      </div>
    );
  }
  return (
    <div className={`st-theme-swatch is-${mode}`} aria-hidden="true">
      <div className="st-swatch-rail" />
      <div className="st-swatch-body">
        <div className="st-swatch-stage" />
        <div className="st-swatch-paper" />
      </div>
    </div>
  );
}

function ChoicePills({ label, options, value, onChange }) {
  return (
    <div className="st-choice-pills" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className="st-choice"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPage({ onRunsChange, onNavigate, initialTab = "appearance" }) {
  const safeInitial = TABS.some((t) => t.id === initialTab) ? initialTab : "appearance";
  const [tab, setTab] = useState(safeInitial);
  const [engines, setEngines] = useState(null);
  const [health, setHealth] = useState(null);
  const [version, setVersion] = useState("");
  const [checkedAt, setCheckedAt] = useState("");
  const [checking, setChecking] = useState(false);
  const [system, setSystem] = useState(detectSystem);
  const [dataMsg, setDataMsg] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const themeMode = useLayout((s) => s.themeMode);
  const setThemeMode = useLayout((s) => s.setThemeMode);
  const sidebarCollapsed = useLayout((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useLayout((s) => s.setSidebarCollapsed);
  const [look, setLook] = useState(getAppearance);

  useEffect(() => {
    if (TABS.some((t) => t.id === initialTab)) setTab(initialTab);
  }, [initialTab]);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      const [eRes, hRes] = await Promise.all([fetch("/api/engines"), fetch("/api/health")]);
      const eJson = eRes.ok ? await eRes.json() : null;
      const hJson = hRes.ok ? await hRes.json() : null;
      setEngines(eJson?.engines || []);
      setVersion(eJson?.version || "");
      setHealth(hJson);
      setCheckedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch {
      setEngines([]);
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  async function clearSamples() {
    setConfirmClear(false);
    try {
      const r = await fetch("/api/runs/samples", { method: "DELETE" });
      const body = await r.json();
      setDataMsg(`Removed ${body.removed || 0} sample problem(s).`);
      onRunsChange?.();
    } catch {
      setDataMsg("Could not remove sample problems while offline.");
    }
  }

  async function reseedSamples() {
    setDataMsg("Adding samples...");
    try {
      const r = await fetch("/api/runs/samples", { method: "POST" });
      const body = await r.json();
      if (!r.ok) {
        setDataMsg(body.error || "Could not add samples.");
        return;
      }
      setDataMsg(`Added ${body.seeded || 0} sample problem(s).`);
      onRunsChange?.();
    } catch {
      setDataMsg("Could not add sample problems while offline.");
    }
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
  const current = TABS.find((t) => t.id === tab) || TABS[0];

  return (
    <div className="bc-settings">
      <section className="st-stage" aria-label="Settings overview">
        <div className="st-in">
          <div className="st-stage-top">
            <div>
              <h1 className="st-title">Settings.</h1>
              <p className="st-lede">
                Appearance, solver health and local storage controls. Agent setup and activity now live on the Agents page.
              </p>
              <div className="st-stage-actions">
                <button type="button" className="st-pill is-white" onClick={runCheck} disabled={checking}>
                  <RefreshCw size={15} aria-hidden />
                  {checking ? "Checking..." : "Run check"}
                </button>
                <button
                  type="button"
                  className="st-pill is-block"
                  onClick={() => onNavigate?.({ view: "agents" })}
                >
                  <Bot size={16} aria-hidden /> Open Agents
                </button>
              </div>
            </div>

            <div className="st-health-card">
              <div className="st-health-num">{engines === null ? "..." : `${ready}/${total}`}</div>
              <div className="st-health-copy">
                <strong>{health?.ok ? (health.hosted ? "Arc is online" : "Local server healthy") : engines === null ? "Checking engines..." : "Server unreachable"}</strong>
                <span>
                  {health?.ok
                    ? health.hosted
                      ? "Your work is saved for this browser only."
                      : `Bound on ${health.bind || "127.0.0.1"}. Optional engines never block core checks.`
                    : "Run Arc locally for live Python and SPICE verification."}
                </span>
              </div>
              <div className="st-health-foot">
                <span>{version ? `electrical-engineer ${version}` : health?.hosted ? "Online" : "Local workspace"}</span>
                <span>{checkedAt ? `Checked ${checkedAt}` : "Not checked yet"}</span>
              </div>
            </div>
          </div>

          <div className="st-tabbar" role="tablist" aria-label="Settings sections">
            {TABS.map((t) => {
              const Icon = t.Icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  className="st-tab"
                  aria-selected={current.id === t.id}
                  onClick={() => setTab(t.id)}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="st-body">
        <div className="st-in">
          <div className="st-sec-head">
            <div>
              <h2 className="st-h2">{current.label}</h2>
              <p className="st-sec-desc">
            {health?.hosted && current.id === "data" ? "Your work is saved on this website, for this browser only." : current.desc}
          </p>
            </div>
          </div>

          {current.id === "appearance" ? (
            <div className="st-panel">
              <div className="st-row is-stack">
                <div className="st-row-copy">
                  <h3>Theme</h3>
                  <p>Same as system follows your computer automatically when it switches.</p>
                </div>
                <div className="st-themes" role="radiogroup" aria-label="Theme">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={themeMode === t.id}
                      className="st-theme-tile"
                      onClick={() => pickTheme(t.id)}
                    >
                      <ThemeSwatch mode={t.id} />
                      <span className="st-theme-label">
                        {t.label}
                        {themeMode === t.id ? <Check size={16} aria-hidden /> : null}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="st-row is-stack">
                <div className="st-row-copy">
                  <h3>Font</h3>
                  <p>Used across interface text. Formulas and code keep Geist Mono.</p>
                </div>
                <div className="st-fonts" role="radiogroup" aria-label="Font">
                  {FONTS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="radio"
                      aria-checked={look.font === f.id}
                      className="st-font-tile"
                      style={{ fontFamily: f.stack }}
                      onClick={() => changeLook({ font: f.id })}
                    >
                      <strong>{f.label}</strong>
                      <span>{f.note}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Text size</h3>
                  <p>Applies to pages, menus and dialogs. Studio canvases keep their own zoom.</p>
                </div>
                <ChoicePills label="Text size" options={TEXT_SIZES} value={look.text} onChange={(text) => changeLook({ text })} />
              </div>

              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Motion</h3>
                  <p>Reduced pauses animated wire beads and transitions.</p>
                </div>
                <ChoicePills label="Motion" options={MOTION} value={look.motion} onChange={(motion) => changeLook({ motion })} />
              </div>

              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Sidebar</h3>
                  <p>Ctrl+B switches between names and icons from anywhere.</p>
                </div>
                <ChoicePills
                  label="Sidebar"
                  options={[{ id: "names", label: "Names" }, { id: "icons", label: "Icons only" }]}
                  value={sidebarCollapsed ? "icons" : "names"}
                  onChange={(v) => setSidebarCollapsed(v === "icons")}
                />
              </div>

              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Start over</h3>
                  <p>Reset theme, font, text size, motion and sidebar to defaults.</p>
                </div>
                <button type="button" className="st-pill is-outline" onClick={resetLook}>
                  Reset appearance
                </button>
              </div>
            </div>
          ) : null}

          {current.id === "you" ? <YouSettings /> : null}

          {current.id === "engines" ? (
            <>
              <div className="st-engine-toolbar">
                <SystemPicker value={system} onChange={setSystem} />
                <button type="button" className="st-pill is-ink" onClick={runCheck} disabled={checking}>
                  <RefreshCw size={15} aria-hidden />
                  {checking ? "Checking..." : "Re-check solvers"}
                </button>
              </div>

              <div className="st-engine-grid">
                {(engines || []).map((row) => {
                  const help = helpFor(row.name);
                  const badgeClass = row.available ? "is-ready" : row.optional ? "is-optional" : "is-missing";
                  const badgeText = row.available ? "Ready" : row.optional ? "Optional" : "Not installed";
                  return (
                    <article key={row.name} className="st-engine-tile">
                      <div className="st-engine-top">
                        <div>
                          <h3 className="st-engine-name">{row.name}</h3>
                          <p className="st-engine-desc">{help.unlocks}</p>
                        </div>
                        <span className={`st-engine-pill ${badgeClass}`}>{badgeText}</span>
                      </div>
                      {row.detail ? <p className="st-engine-desc">{row.detail}</p> : null}
                      {row.available ? null : <EngineInstall help={help} system={system} />}
                    </article>
                  );
                })}
              </div>

              <div className="st-panel" style={{ marginTop: 20 }}>
                <div className="st-row">
                  <div className="st-row-copy">
                    <h3>{health?.hosted ? "Server diagnostics" : "Local server diagnostics"}</h3>
                    <p>
                      {health?.ok
                        ? `API reachable${health.hosted ? "" : ` at ${health.bind || "127.0.0.1"}`}. Version ${version || "unknown"}.`
                        : "Server check did not respond with ok."}
                    </p>
                  </div>
                  <span className={`st-engine-pill ${health?.ok ? "is-ready" : "is-missing"}`}>
                    {health?.ok ? "Healthy" : "Offline"}
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {current.id === "shortcuts" ? (
            <div className="st-panel">
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Search everything</h3>
                  <p>Jump to any lesson, formula, problem, studio or agent run.</p>
                </div>
                <span className="st-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
              </div>
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Toggle sidebar</h3>
                  <p>Collapse navigation to icons for wider studio canvases.</p>
                </div>
                <span className="st-keys"><kbd>Ctrl</kbd><kbd>B</kbd></span>
              </div>
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Scrub live controls</h3>
                  <p>Move sliders, resistor knobs and the Roadmap wire token cleanly.</p>
                </div>
                <span className="st-keys"><kbd>Left</kbd><kbd>Right</kbd></span>
              </div>
            </div>
          ) : null}

          {current.id === "data" ? (
            <div className="st-panel">
              {health?.hosted ? null : (
                <>
                  <div className="st-row">
                    <div className="st-row-copy">
                      <h3>Where your work lives</h3>
                      <p>Every problem is saved as a folder you can open, copy or back up.</p>
                    </div>
                    <Command text="./runs" />
                  </div>
                  <div className="st-row">
                    <div className="st-row-copy">
                      <h3>Sample problems</h3>
                      <p>Worked examples that populate an empty workspace. Your own runs stay untouched.</p>
                      {dataMsg ? <p className="st-data-msg" role="status">{dataMsg}</p> : null}
                    </div>
                    <div className="st-actions-inline">
                      <button type="button" className="st-pill is-outline" onClick={reseedSamples}>
                        Add samples
                      </button>
                      {confirmClear ? (
                        <>
                          <button type="button" className="st-pill is-danger" onClick={clearSamples}>
                            Remove samples
                          </button>
                          <button type="button" className="st-pill is-outline" onClick={() => setConfirmClear(false)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button type="button" className="st-pill is-outline" onClick={() => setConfirmClear(true)}>
                          Clear samples
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>{health?.hosted ? "Display preferences" : "Local display preferences"}</h3>
                  <p>Clear appearance and sidebar choices saved in this browser.</p>
                </div>
                <button type="button" className="st-pill is-outline" onClick={resetLook}>
                  Reset preferences
                </button>
              </div>
            </div>
          ) : null}

          {current.id === "about" ? (
            <div className="st-panel">
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Version</h3>
                  <p>Arc Electrical Engineering Workspace.</p>
                </div>
                <span>electrical-engineer {version || "..."}</span>
              </div>
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Source repository</h3>
                  <p>Apache-2.0. No commercial textbooks are shipped.</p>
                </div>
                <a className="st-link" href="https://github.com/Vinayak-RZ/ARC" target="_blank" rel="noreferrer">
                  GitHub <ArrowUpRight size={14} aria-hidden />
                </a>
              </div>
              <div className="st-row">
                <div className="st-row-copy">
                  <h3>Frontier scorecard</h3>
                  <p>JSON summary of what Arc can and cannot verify today.</p>
                </div>
                <a className="st-link" href="/api/frontier/scorecard" target="_blank" rel="noreferrer">
                  Open scorecard <ArrowUpRight size={14} aria-hidden />
                </a>
              </div>
            </div>
          ) : null}

          <div className="st-agents-callout">
            <div>
              <strong>Looking for MCP or coding agent setup?</strong>
              <p>Connection snippets, live tests and the activity feed now live on their own Agents page.</p>
            </div>
            <button type="button" className="st-pill is-white" onClick={() => onNavigate?.({ view: "agents" })}>
              Open Agents
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
