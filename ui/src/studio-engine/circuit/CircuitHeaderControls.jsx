import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FileText, MoreHorizontal, Play, Share2 } from "lucide-react";

const PRESET_TITLES = {
  rlc: "Series RLC Transient Response",
  rc: "RC Low-Pass",
  prc: "Parallel RC",
  divider: "Load Divider",
  lamps: "Two Lamps and a Switch",
  fade: "Lamp That Fades",
};

export function defaultTitleForPreset(presetId) {
  return PRESET_TITLES[presetId] || "Untitled circuit";
}

/** Document title + Saved pill → #arc-topbar-center; overflow + Run → #arc-topbar-right. */
export function CircuitHeaderControls({
  docTitle,
  onTitleChange,
  saveState = "saved",
  simBusy,
  onRun,
  onShare,
  onImport,
  onCopyNetlist,
  onDownloadCir,
  onResetPreset,
  onClearCanvas,
  onRenameHint,
}) {
  const [centerHost, setCenterHost] = useState(null);
  const [rightHost, setRightHost] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(docTitle || "");
  const [docMenu, setDocMenu] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [runMenu, setRunMenu] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setCenterHost(document.getElementById("arc-topbar-center"));
    setRightHost(document.getElementById("arc-topbar-right"));
  }, []);

  useEffect(() => {
    if (!editing) setDraft(docTitle || "");
  }, [docTitle, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function commitTitle() {
    const next = (draft || "").trim() || defaultTitleForPreset("rlc");
    onTitleChange?.(next);
    setEditing(false);
    setDocMenu(false);
  }

  function cancelTitle() {
    setDraft(docTitle || "");
    setEditing(false);
  }

  const savePill =
    saveState === "saving" ? (
      <span className="cs-save-pill is-saving">Saving…</span>
    ) : saveState === "failed" ? (
      <span className="cs-save-pill is-failed">Save failed</span>
    ) : (
      <span className="cs-save-pill is-saved">
        <Check size={12} strokeWidth={2.5} aria-hidden />
        Saved
      </span>
    );

  const center = centerHost
    ? createPortal(
        <div className="cs-doc-cluster">
          <FileText size={15} strokeWidth={1.75} className="cs-doc-icon" aria-hidden />
          {editing ? (
            <input
              ref={inputRef}
              className="cs-doc-title-input"
              value={draft}
              aria-label="Document title"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle();
                if (e.key === "Escape") cancelTitle();
              }}
            />
          ) : (
            <button
              type="button"
              className="cs-doc-title-btn"
              onClick={() => setEditing(true)}
              title="Rename circuit"
            >
              {docTitle || "Untitled circuit"}
            </button>
          )}
          <div className="cs-doc-menu-wrap">
            <button
              type="button"
              className="cs-doc-chevron"
              aria-label="Document menu"
              aria-expanded={docMenu}
              onClick={() => setDocMenu((v) => !v)}
            >
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
            </button>
            {docMenu ? (
              <div className="cs-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDocMenu(false);
                    setEditing(true);
                    onRenameHint?.();
                  }}
                >
                  Rename circuit
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDocMenu(false);
                    onResetPreset?.();
                  }}
                >
                  Reset to preset
                </button>
              </div>
            ) : null}
          </div>
          {savePill}
        </div>,
        centerHost,
      )
    : null;

  const right = rightHost
    ? createPortal(
        <div className="cs-topbar-actions">
          <button type="button" className="cs-share-btn" onClick={onShare} title="Send this circuit as a link">
            <Share2 size={14} strokeWidth={1.75} aria-hidden />
            <span>Share</span>
          </button>
          <div className="cs-overflow-wrap">
            <button
              type="button"
              className="cs-overflow-btn"
              aria-label="More actions"
              aria-expanded={overflow}
              onClick={() => {
                setOverflow((v) => !v);
                setRunMenu(false);
              }}
            >
              <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden />
            </button>
            {overflow ? (
              <div className="cs-menu cs-menu-right" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflow(false);
                    onShare?.();
                  }}
                >
                  Share as a link
                </button>
                <button
                  type="button"
                  role="menuitem"
                  title="An LTspice .asc schematic, or a .cir, .net or .sp netlist"
                  onClick={() => {
                    setOverflow(false);
                    onImport?.();
                  }}
                >
                  Import from SPICE…
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflow(false);
                    onCopyNetlist?.();
                  }}
                >
                  Copy netlist
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflow(false);
                    onDownloadCir?.();
                  }}
                >
                  Download .cir
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflow(false);
                    onResetPreset?.();
                  }}
                >
                  Reset to preset
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflow(false);
                    onClearCanvas?.();
                  }}
                >
                  Clear canvas
                </button>
              </div>
            ) : null}
          </div>
          <div className="cs-run-split" role="group" aria-label="Run simulation">
            <button
              type="button"
              className="cs-simulate-btn studio-circuit-simulate-btn"
              data-testid="run-simulation"
              aria-label={simBusy ? "Simulating" : "Run simulation"}
              disabled={simBusy}
              onClick={onRun}
            >
              <Play size={13} strokeWidth={2} aria-hidden fill="currentColor" />
              <span className="cs-run-label">{simBusy ? "Simulating…" : "Run simulation"}</span>
            </button>
            <button
              type="button"
              className="cs-run-chevron"
              aria-label="Run options"
              disabled={simBusy}
              aria-expanded={runMenu}
              onClick={() => {
                setRunMenu((v) => !v);
                setOverflow(false);
              }}
            >
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
            </button>
            {runMenu ? (
              <div className="cs-menu cs-menu-right cs-run-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRunMenu(false);
                    onRun?.();
                  }}
                >
                  Run simulation (response over time)
                </button>
              </div>
            ) : null}
          </div>
        </div>,
        rightHost,
      )
    : null;

  return (
    <>
      {center}
      {right}
    </>
  );
}
