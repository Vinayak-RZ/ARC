# UI Digital Studio — host method skill

Load when the student must **author or simulate** an FSM, transition table, truth table, or K-map in Arc’s localhost Digital Studio (`127.0.0.1:8765`), not only a library plot.

Family name: **Studios** (shared human+agent editable labs). Digital Studio is the sequential/combinational Studio beside Control Studio and Circuit.

## When to use

| Student need | Path |
|--------------|------|
| Draw / edit FSM + transition table | MCP `digital_studio_create` (+ golden) then mutate; `open_ui ?view=studio&tab=digital&session=` |
| Minimize Boolean function | `digital_studio_set_minterms` → `digital_studio_minimize` |
| Step an input string on an FSM | `digital_studio_simulate` with `input_string` |
| Read-only study figure only | Prefer `skills/ui-diagrams` run artifacts — not Digital Studio |

**Rule:** Checked SOP / sequence traces come from the kernel (`kmap_minimize`, sequence simulate). Do not invent groupings or next-states in chat.

## Agent construction steps

1. `digital_studio_create` with `golden` one of: `sequence_detector_101`, `traffic_light`, `kmap_three_var` (or blank title).
2. Optionally `digital_studio_add_state` / `digital_studio_add_transition` / `digital_studio_set_minterms`.
3. `digital_studio_validate` — fix errors before claiming correctness.
4. `digital_studio_simulate` with `input_string` (e.g. `1011`) or `digital_studio_minimize`.
5. Open `ui_url` from the tool result so the student sees the same session.

CLI mirror: `electrical-engineer digital-studio create|validate|simulate|minimize|export --session …`.

## Caps

- 16 states, 32 transitions, ≤3 FSM input bits
- K-map 2–6 variables (`CD-KMAP-GT6` above 6)
- Sim input string ≤64

## Human UX

Toolbar: Moore/Mealy, Validate, Minimize, **Simulate**. Dock tabs: Transition table · Truth table · K-map · Sim (timing strip + Step/Play/Reset). Results stale when the diagram revision moves past the last simulate.
