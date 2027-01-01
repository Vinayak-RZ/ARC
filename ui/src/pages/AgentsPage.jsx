import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CheckCircle2, FolderOpen, RefreshCw, ShieldAlert, Workflow } from "lucide-react";
import { Command } from "../components/Command.jsx";
import { engineSummary } from "../lib/engineHelp.js";
import { displayTitle, subjectTag } from "../runDisplay.js";
import { isDesktop, workspaces } from "../workspaces/desktop.js";
import "./agents-bc.css";
import { useHosted } from "../lib/hosted.js";

const PROMPT = `Connect Arc to yourself on this computer.

Arc is a local electrical engineering workspace (https://github.com/Vinayak-RZ/ARC). It is already installed, and its command is electrical-engineer.

1. Find the full path of electrical-engineer. Look in this project's .venv first, then on PATH.
2. Add an MCP server called electrical-engineer to your own MCP configuration. Use stdio, that full path as the command, and mcp as the only argument. Keep every server I already have.
3. Check that it starts and lists its tools. If I need to restart you first, tell me.
4. Run "electrical-engineer hosts doctor" and tell me which simulators are missing. Ask me before you install anything.

From then on, use Arc's tools for electrical engineering numbers. If Arc marks a result unchecked, tell me it is unchecked.`;

const MCP_JSON = `{
  "mcpServers": {
    "electrical-engineer": { "command": "electrical-engineer", "args": ["mcp"] }
  }
}`;

const MCP_TOML = `[mcp_servers.electrical_engineer]
command = "electrical-engineer"
args = ["mcp"]`;

const HOSTS = [
  {
    id: "prompt",
    tag: "Auto setup",
    label: "Let my agent do it",
    how: "Paste this prompt into your coding agent. It finds Arc, configures MCP and checks your solvers.",
    text: PROMPT,
    note: "Needs an agent that can run commands on this computer. A browser-only chat cannot reach your local Arc server.",
  },
  {
    id: "claude",
    tag: "Terminal",
    label: "Claude Code",
    how: "Run this inside your project or coursework folder:",
    text: "claude mcp add electrical-engineer -- electrical-engineer mcp",
    note: "If electrical-engineer is not on PATH, pass the full path inside your Python virtual environment.",
  },
  {
    id: "cursor",
    tag: "JSON",
    label: "Cursor",
    how: "Add this to .cursor/mcp.json in your workspace:",
    text: MCP_JSON,
    note: "Restart MCP in Cursor Settings after saving. Keep any other servers you already configured.",
  },
  {
    id: "codex",
    tag: "TOML",
    label: "Codex",
    how: "Add this to ~/.codex/config.toml:",
    text: MCP_TOML,
    note: "Codex picks up stdio MCP servers on its next run.",
  },
  {
    id: "chatgpt",
    tag: "STDIO",
    label: "ChatGPT desktop",
    how: "Open Settings, then MCP servers, choose STDIO and use this command:",
    text: "electrical-engineer mcp",
    note: "Point to the full binary path if ChatGPT cannot resolve your shell PATH.",
  },
  {
    id: "helpers",
    tag: "Skills",
    label: "CLI helpers",
    how: "Add subject-specific helper instructions into your coursework folder:",
    text: "electrical-engineer hosts install --into . --host all",
    note: "Optional. Works with Claude Code, Cursor and Codex so each subject uses the right solver workflow.",
  },
];

const SUBJECT_COLORS = {
  Circuits: "#285fc5",
  Electronics: "#17706f",
  Signals: "#dc6d34",
  Control: "#b93832",
  Machines: "#2f7340",
  Power: "#ffc53d",
  "Power systems": "#ffc53d",
  "Power electronics": "#80502f",
  Measurements: "#4a596c",
  Maths: "#6c5ba8",
  Communication: "#a13c66",
  General: "#4a596c",
};

const CAPABILITIES = [
  {
    subject: "circuits",
    title: "Circuits",
    desc: "Netlists, transient RLC sweeps, Thevenin checks and SPICE waveforms.",
    tool: "solve-circuit-problem",
  },
  {
    subject: "control",
    title: "Control",
    desc: "Step response, PID tuning, Bode margins and Routh stability verification.",
    tool: "run-python-control",
  },
  {
    subject: "power",
    title: "Power systems",
    desc: "Load flow, per-unit conversions, fault studies and relay timing.",
    tool: "power-flow-check",
  },
  {
    subject: "electronics",
    title: "Digital & Signals",
    desc: "Truth tables, FSM timing hazards, FFT spectra and aliasing bounds.",
    tool: "digital-studio",
  },
];

const EXAMPLE_RUNS = [
  {
    id: "ex-rlc",
    title: "Series RLC damping check",
    subject: "Circuits",
    recipe_id: "series-rlc-transient",
    relative_time: "Example",
    unchecked: false,
    is_studio_session: false,
    example: true,
    note: "Verified zeta = 0.35 and ringing frequency against the analytic transient.",
  },
  {
    id: "ex-pid",
    title: "PID loop on DC motor",
    subject: "Control",
    recipe_id: "control-studio",
    relative_time: "Example",
    unchecked: false,
    is_studio_session: true,
    example: true,
    note: "Step overshoot 8.4% and phase margin 54 deg checked with python-control.",
  },
  {
    id: "ex-spice",
    title: "Full-wave rectifier ripple",
    subject: "Power electronics",
    recipe_id: "run-spice",
    relative_time: "Example",
    unchecked: true,
    is_studio_session: false,
    example: true,
    note: "Flagged unchecked because ngspice is not installed on this machine.",
  },
  {
    id: "ex-fsm",
    title: "101 sequence detector timing",
    subject: "Signals",
    recipe_id: "digital-studio",
    relative_time: "Example",
    unchecked: false,
    is_studio_session: true,
    example: true,
    note: "Verified Mealy state transitions and zero setup/hold violations.",
  },
];

const PREFS_KEY = "arc-agent-prefs";
const DEFAULT_PREFS = {
  requireBadge: true,
  flagMissing: true,
  autoLinkStudio: true,
};

function readPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return { ...DEFAULT_PREFS, ...(raw && typeof raw === "object" ? raw : {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function studioTabForRun(run) {
  const r = String(run?.recipe_id || "").toLowerCase();
  if (r.includes("control") || String(run?.id || "").startsWith("cs-")) return "control";
  if (r.includes("digital")) return "digital";
  if (r.includes("rectifier")) return "rectifier";
  if (r.includes("inverter")) return "inverter";
  if (r.includes("dcdc") || r.includes("buck") || r.includes("boost")) return "dcdc";
  if (r.includes("power") || r.includes("flow")) return "power";
  if (r.includes("machine") || r.includes("motor")) return "machine";
  if (r.includes("signal") || r.includes("fft")) return "signals";
  if (r.includes("smith")) return "smith";
  if (r.includes("bridge") || r.includes("meter")) return "bridge";
  if (r.includes("circuit") || r.includes("rlc") || r.includes("spice")) return "circuits";
  return null;
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "verified", label: "Verified" },
  { id: "check", label: "Needs check" },
  { id: "studio", label: "Studios" },
];

export function AgentsPage(props) {
  // An assistant connects to the Arc on a student's own computer; it cannot reach the website.
  if (useHosted()) {
    return (
      <div className="bc-agents">
        <section className="ag-stage" aria-label="Agents overview">
          <div className="ag-in">
            <h1 className="ag-title">Agents.</h1>
            <p className="ag-lede">
              Working with Cursor, Claude Code, Codex or ChatGPT needs Arc on your own computer. Everything else works here.
            </p>
          </div>
        </section>
      </div>
    );
  }
  return <LocalAgentsPage {...props} />;
}

function LocalAgentsPage({ runs = [], onOpenProblem, onNavigate }) {
  const [hostId, setHostId] = useState("prompt");
  const [engines, setEngines] = useState(null);
  const [version, setVersion] = useState("");
  const [health, setHealth] = useState(null);
  const [probe, setProbe] = useState({ state: "idle", ms: null, checkedAt: "", error: "" });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [showExample, setShowExample] = useState(false);
  const [recentWs, setRecentWs] = useState([]);
  const [prefs, setPrefs] = useState(readPrefs);

  const runProbe = useCallback(async () => {
    setProbe((p) => ({ ...p, state: "checking", error: "" }));
    const t0 = performance.now();
    try {
      const [hRes, eRes] = await Promise.all([fetch("/api/health"), fetch("/api/engines")]);
      const hJson = hRes.ok ? await hRes.json() : null;
      const eJson = eRes.ok ? await eRes.json() : null;
      const ms = Math.max(1, Math.round(performance.now() - t0));
      setHealth(hJson);
      setEngines(eJson?.engines || []);
      setVersion(eJson?.version || "");
      const when = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setProbe({
        state: hJson?.ok ? "ok" : "warn",
        ms,
        checkedAt: when,
        error: hJson?.ok ? "" : "Server answered without ok status.",
      });
    } catch {
      setEngines([]);
      setHealth(null);
      setProbe({
        state: "error",
        ms: null,
        checkedAt: "",
        error: "Could not reach the local Arc server at /api/health.",
      });
    }
  }, []);

  useEffect(() => {
    runProbe();
  }, [runProbe]);

  useEffect(() => {
    if (!isDesktop) return;
    workspaces.recent().then(setRecentWs, () => setRecentWs([]));
  }, []);

  const togglePref = (key) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage failures */
      }
      return next;
    });
  };

  const { ready, total } = engineSummary(engines);
  const realVerified = useMemo(() => runs.filter((r) => !r.unchecked).length, [runs]);
  const realUnchecked = useMemo(() => runs.filter((r) => Boolean(r.unchecked)).length, [runs]);
  const pickHost = HOSTS.find((h) => h.id === hostId) || HOSTS[0];

  const sourceRuns = showExample ? EXAMPLE_RUNS : runs;
  const shownRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceRuns.filter((r) => {
      if (filter === "verified" && r.unchecked) return false;
      if (filter === "check" && !r.unchecked) return false;
      if (filter === "studio" && !r.is_studio_session) return false;
      if (!q) return true;
      const hay = `${displayTitle(r)} ${subjectTag(r)} ${r.recipe_id || ""} ${r.note || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [sourceRuns, filter, query]);

  const jumpToConnect = () => {
    document.getElementById("ag-connect")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const jumpToWorkspaces = () => {
    if (isDesktop) onNavigate?.({ view: "workspaces" });
    else document.getElementById("ag-workspaces")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const engineLabel = engines === null ? "..." : `${ready}/${total}`;
  const wireActive = probe.state === "ok";

  return (
    <div className="bc-agents">
      <section className="ag-stage" aria-label="Agents overview">
        <div className="ag-in">
          <div className="ag-stage-grid">
            <div>
              <h1 className="ag-title">Agents.</h1>
              <p className="ag-lede">
                Connect Cursor, Claude Code, Codex or ChatGPT desktop over MCP. Every calculation runs through Arc's real solvers, and missing checks stay flagged.
              </p>
              <div className="ag-stage-actions">
                <button type="button" className="ag-pill is-white" onClick={jumpToConnect}>
                  Connect an agent
                </button>
                <button type="button" className="ag-pill is-sun" onClick={runProbe} disabled={probe.state === "checking"}>
                  <RefreshCw size={16} aria-hidden />
                  {probe.state === "checking" ? "Checking..." : "Test connection"}
                </button>
                <button type="button" className="ag-pill is-block" onClick={jumpToWorkspaces}>
                  <FolderOpen size={16} aria-hidden />
                  Open a workspace
                </button>
              </div>
              <div className="ag-probe-bar" role="status" aria-live="polite">
                <span className={`ag-probe-dot ${probe.state === "ok" ? "is-ok" : "is-warn"}`} aria-hidden />
                {probe.state === "checking" ? <span>Checking local Arc server and solvers...</span> : null}
                {probe.state === "ok" ? (
                  <span>
                    Arc engine ready on {health?.bind || "127.0.0.1"} ({probe.ms} ms, checked {probe.checkedAt}). MCP clients connect over stdio when launched.
                  </span>
                ) : null}
                {probe.state === "warn" ? <span>{probe.error}</span> : null}
                {probe.state === "error" ? <span>{probe.error}</span> : null}
              </div>
            </div>

            <div className="ag-stage-right">
              <div className="ag-metrics-strip">
                <div className="ag-metric">
                  <div className="ag-metric-num is-accent">{engineLabel}</div>
                  <div className="ag-metric-label">Core solvers ready</div>
                </div>
                <div className="ag-metric">
                  <div className="ag-metric-num">{realVerified}</div>
                  <div className="ag-metric-label">Verified runs</div>
                </div>
                <div className="ag-metric">
                  <div className="ag-metric-num">{realUnchecked}</div>
                  <div className="ag-metric-label">Need check</div>
                </div>
              </div>

              <div className="ag-wire-frame">
                <svg className="ag-wire-svg" viewBox="0 0 600 132" role="img" aria-label="Wire linking your coding agent to the Arc engine and verified bench">
                  <line x1="94" y1="66" x2="226" y2="66" stroke="#4a596c" strokeWidth="10" strokeLinecap="round" />
                  <line x1="374" y1="66" x2="506" y2="66" stroke="#4a596c" strokeWidth="10" strokeLinecap="round" />
                  <line x1="94" y1="66" x2="226" y2="66" stroke={wireActive ? "#ffd77a" : "#8fa0b5"} strokeWidth="6" className={wireActive ? "ag-wire-beads" : undefined} />
                  <line x1="374" y1="66" x2="506" y2="66" stroke={wireActive ? "#ffd77a" : "#8fa0b5"} strokeWidth="6" className={wireActive ? "ag-wire-beads" : undefined} />

                  <rect x="10" y="24" width="128" height="84" fill="#285fc5" stroke="#ffffff" strokeWidth="2.5" />
                  <text x="74" y="61" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="700">Your agent</text>
                  <text x="74" y="83" textAnchor="middle" fill="#ffd77a" fontSize="12" fontWeight="600">MCP / stdio</text>

                  <rect x="226" y="20" width="148" height="92" fill="#204c9e" stroke="#ffd77a" strokeWidth="3" />
                  <text x="300" y="60" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="700">Arc engine</text>
                  <text x="300" y="84" textAnchor="middle" fill="#ffd77a" fontSize="13" fontWeight="600">{wireActive ? `${ready} solvers live` : "Checking..."}</text>

                  <rect x="462" y="24" width="128" height="84" fill="#2f7340" stroke="#ffffff" strokeWidth="2.5" />
                  <text x="526" y="61" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="700">Verified</text>
                  <text x="526" y="83" textAnchor="middle" fill="#ffe27a" fontSize="12" fontWeight="600">{runs.length} saved runs</text>
                </svg>
                <div className="ag-wire-caption">
                  <span>MCP transport: stdio</span>
                  <span>{version ? `electrical-engineer ${version}` : "Local solver bench"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="ag-connect" className="ag-band" aria-label="Connect your session">
        <div className="ag-in">
          <div className="ag-band-head">
            <div>
              <h2 className="ag-h2">Connect your session</h2>
              <p className="ag-sub">
                Pick your editor or agent below. Setup lives here now instead of Settings, alongside live solver checks.
              </p>
            </div>
          </div>

          <div className="ag-hosts" role="group" aria-label="Coding agent hosts">
            {HOSTS.map((h) => (
              <button
                key={h.id}
                type="button"
                className="ag-host-tile"
                aria-pressed={hostId === h.id}
                onClick={() => setHostId(h.id)}
              >
                <span className="ag-host-tag">{h.tag}</span>
                <span className="ag-host-name">{h.label}</span>
              </button>
            ))}
          </div>

          <div className="ag-connect-panel">
            <div className="ag-connect-code">
              <p className="ag-connect-how">{pickHost.how}</p>
              <Command
                key={pickHost.id}
                text={pickHost.text}
                block={pickHost.text.includes("\n")}
                wrap={pickHost.id === "prompt"}
                label={pickHost.id === "prompt" ? "Copy prompt" : "Copy"}
              />
              <p className="ag-connect-note">{pickHost.note}</p>
            </div>

            <div className="ag-connect-status">
              <div>
                <h3 className="ag-status-title">Local engine check</h3>
                <ul className="ag-status-list">
                  <li>
                    <span>HTTP API (/api/health)</span>
                    <span className={`ag-state-pill ${probe.state === "ok" ? "is-verified" : "is-check"}`}>
                      {probe.state === "ok" ? "Reachable" : "Offline"}
                    </span>
                  </li>
                  <li>
                    <span>Core solvers</span>
                    <span className={`ag-state-pill ${engines && ready > 0 ? "is-verified" : "is-neutral"}`}>
                      {engines === null ? "Checking" : `${ready} of ${total} ready`}
                    </span>
                  </li>
                  <li>
                    <span>MCP client presence</span>
                    <span className="ag-state-pill is-neutral">Check in host</span>
                  </li>
                </ul>
              </div>
              <p className="ag-connect-note">
                Arc only sees an MCP client when it invokes a tool and saves a run. Use the activity feed below to inspect every result.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="ag-band is-soft" aria-label="Agent activity and verification feed">
        <div className="ag-in">
          <div className="ag-band-head">
            <div>
              <h2 className="ag-h2">Activity &amp; verification</h2>
              <p className="ag-sub">
                Every saved tool run and studio session with its solver verdict. Open any row to inspect the maths or replay it in a studio.
              </p>
            </div>
          </div>

          <div className="ag-feed-controls">
            <div className="ag-filter-pills" role="group" aria-label="Filter activity">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="ag-filter-pill"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="ag-feed-right">
              <input
                type="search"
                className="ag-search"
                placeholder="Filter runs or recipes"
                aria-label="Filter runs or recipes"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                type="button"
                className="ag-filter-pill"
                aria-pressed={showExample}
                onClick={() => setShowExample((v) => !v)}
              >
                {showExample ? "Showing example" : "Example session"}
              </button>
            </div>
          </div>

          {showExample ? (
            <div className="ag-example-banner" role="note">
              <span>Example session only. These 4 sample entries show how verified and unchecked agent steps appear.</span>
              <button type="button" className="ag-row-btn" onClick={() => setShowExample(false)}>
                Back to real runs ({runs.length})
              </button>
            </div>
          ) : null}

          {shownRuns.length ? (
            <div className="ag-feed-list">
              {shownRuns.map((run) => {
                const subj = subjectTag(run);
                const dotColor = SUBJECT_COLORS[subj] || "#4a596c";
                const studioTab = studioTabForRun(run);
                return (
                  <article key={run.id} className="ag-feed-row">
                    <div className="ag-feed-main">
                      <div className="ag-feed-title-line">
                        <span className="ag-subj-dot" style={{ background: dotColor }} aria-hidden />
                        <span className="ag-feed-title">{displayTitle(run)}</span>
                        {run.example ? <span className="ag-state-pill is-neutral">Example</span> : null}
                      </div>
                      <div className="ag-feed-meta">
                        <span>{subj}</span>
                        {run.recipe_id ? <span className="ag-feed-code">{run.recipe_id}</span> : null}
                        {run.note ? <span>{run.note}</span> : null}
                      </div>
                    </div>

                    {prefs.requireBadge ? (
                      <span className={`ag-state-pill ${run.unchecked ? "is-check" : "is-verified"}`}>
                        {run.unchecked ? (
                          <><ShieldAlert size={14} aria-hidden /> Needs check</>
                        ) : (
                          <><CheckCircle2 size={14} aria-hidden /> Verified by engine</>
                        )}
                      </span>
                    ) : null}

                    <span className="ag-feed-time">{run.relative_time || "Saved"}</span>

                    <div className="ag-feed-actions">
                      {!run.example ? (
                        <button
                          type="button"
                          className="ag-row-btn is-primary"
                          onClick={() => onOpenProblem?.(run.id)}
                        >
                          Open run <ArrowUpRight size={14} aria-hidden />
                        </button>
                      ) : null}
                      {prefs.autoLinkStudio && studioTab ? (
                        <button
                          type="button"
                          className="ag-row-btn"
                          onClick={() => onNavigate?.({ view: "studio", tab: studioTab })}
                        >
                          <Workflow size={14} aria-hidden /> Open studio
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="ag-empty-box">
              <p>
                {runs.length
                  ? "No runs match the current filter."
                  : "No agent runs recorded yet. Connect your editor above, or preview how tool logs look with the Example session button."}
              </p>
              {runs.length ? (
                <button type="button" className="ag-pill is-outline" onClick={() => { setFilter("all"); setQuery(""); }}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="ag-pill is-ink" onClick={() => setShowExample(true)}>
                  Preview example session
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section id="ag-workspaces" className="ag-band is-last" aria-label="Capabilities, workspaces and guardrails">
        <div className="ag-in">
          <div className="ag-band-head">
            <div>
              <h2 className="ag-h2">What Arc checks for your agent</h2>
              <p className="ag-sub">
                Each subject routes tool calls through deterministic Python or SPICE checks instead of letting a model guess numbers.
              </p>
            </div>
          </div>

          <div className="ag-cap-grid">
            {CAPABILITIES.map((cap) => (
              <div key={cap.subject} className="ag-cap-tile" data-subject={cap.subject}>
                <div>
                  <h3 className="ag-cap-title">{cap.title}</h3>
                  <p className="ag-cap-desc">{cap.desc}</p>
                </div>
                <span className="ag-cap-tool">{cap.tool}</span>
              </div>
            ))}
          </div>

          <div className="ag-lower-split">
            <div className="ag-ws-pane">
              <h3 className="ag-pane-title">Workspaces</h3>
              <p className="ag-pane-desc">
                {isDesktop
                  ? "Open a local course or project folder so your agent and Arc read the same PDFs, notes and saved results."
                  : "Direct folder access runs in the Arc desktop app. On the web, inspect saved runs in Problems or run the CLI helper inside your folder."}
              </p>
              {isDesktop && recentWs.length ? (
                <ul className="ag-ws-list">
                  {recentWs.slice(0, 4).map((w) => (
                    <li key={w.id} className="ag-ws-item">
                      <div>
                        <button type="button" className="ag-ws-item-btn" onClick={() => onNavigate?.({ view: "workspaces" })}>
                          {w.name}
                        </button>
                        <div className="ag-ws-path">{w.path}</div>
                      </div>
                      <span className="ag-state-pill is-neutral">{w.available ? "Ready" : "Moved"}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="ag-stage-actions">
                {isDesktop ? (
                  <button type="button" className="ag-pill is-ink" onClick={() => onNavigate?.({ view: "workspaces" })}>
                    <FolderOpen size={16} aria-hidden /> Open Workspaces
                  </button>
                ) : (
                  <button type="button" className="ag-pill is-ink" onClick={() => onNavigate?.({ view: "problems" })}>
                    Browse saved runs <ArrowUpRight size={16} aria-hidden />
                  </button>
                )}
                <button type="button" className="ag-pill is-outline" onClick={() => onNavigate?.({ view: "settings", tab: "engines" })}>
                  Check solvers
                </button>
              </div>
            </div>

            <div className="ag-guard-pane">
              <h3 className="ag-pane-title">Review guardrails</h3>
              <p className="ag-pane-desc">
                Saved locally in this browser to control how agent activity is displayed.
              </p>
              <div className="ag-guard-list">
                <div className="ag-guard-row">
                  <div className="ag-guard-copy">
                    <strong>Require verification badge</strong>
                    <span>Show solver status clearly beside every saved run.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.requireBadge}
                    aria-label="Require verification badge"
                    className="ag-toggle"
                    onClick={() => togglePref("requireBadge")}
                  />
                </div>
                <div className="ag-guard-row">
                  <div className="ag-guard-copy">
                    <strong>Flag missing solvers</strong>
                    <span>Mark outputs Needs check when ngspice or pandapower is missing.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.flagMissing}
                    aria-label="Flag missing solvers"
                    className="ag-toggle"
                    onClick={() => togglePref("flagMissing")}
                  />
                </div>
                <div className="ag-guard-row">
                  <div className="ag-guard-copy">
                    <strong>Show studio replay links</strong>
                    <span>Add one-click Open studio pills on matching runs.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.autoLinkStudio}
                    aria-label="Show studio replay links"
                    className="ag-toggle"
                    onClick={() => togglePref("autoLinkStudio")}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
