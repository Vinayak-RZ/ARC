# Signals Studio — Lite execution plan

> Nawab **lite** profile. Issue: [Vinayak-RZ/ARC#74](https://github.com/Vinayak-RZ/ARC/issues/74).
> Authority: [`docs/PRD.md`](../PRD.md) §3.5, [`docs/design/DESIGN.md`](../design/DESIGN.md), [`ISSUE_BACKLOG.md`](ISSUE_BACKLOG.md).

---

## §0 Plan metadata

| Field | Value |
|-------|-------|
| **Profile** | lite |
| **Mode** | feature (rebuild one studio) |
| **Stack** | React 18 + Vite + zustand + plain CSS tokens (`ui/`); FastAPI + Python solvers (`src/electrical_engineer/`) |
| **Base branch** | `main` |
| **Feature branch** | `cursor/signals-studio` |
| **User commit budget** | not set — §9 assumes 8 |
| **Delivery** | this file |
| **Supersedes** | the `signals` entry in `SyllabusStudio` |

---

## §1 North star & scope boundary

### Objective

A student changes a signal or a system and immediately sees what that does in time, frequency, and the s-plane. Convolution, Fourier, and Laplace are three views of one LTI story, not three forms.

### Where it stands today

| Piece | Location | State |
|-------|----------|-------|
| Studio UI | `ui/src/pages/StudioPage.jsx` → `SyllabusStudio kind="signals"` | Shared form + figure. Three modes: convolution (number lists), sampling (two numbers), Fourier series (harmonic count, square wave only). |
| Live API | `POST /api/syllabus/signals` → `studio_kernel/syllabus.py::signals` | Discrete convolution, alias frequency, odd-harmonic square-wave sum. |
| Checked solvers | `engines/solvers/signals.py` | `fourier_series_std`, `dt_convolution`, `dft_spectrum`, `sampling_alias`, `laplace_inverse_pf`. |
| Recipes | `workflows/signals/*.yaml` | convolution, Fourier series, DFT spectrum, Laplace inverse, sampling/aliasing, explain, solve. |
| Gold eval | `eval/gold/signals/lti-path-01` | One task. |

The checked solvers already cover what the studio needs to verify. What's missing is the studio itself.

### Deliverables (P0)

1. **A standalone Signals Studio**, mounted as its own slot (`signals.studio`), like Control and Digital Studio. The syllabus shell is removed for `signals`.
2. **Shared signal builder.** A library of standard signals (rect, triangle, step, ramp, one-sided exponential, sinc, sine/cosine, square, sawtooth, impulse, Gaussian). Each has amplitude, width, time shift, time scale and reversal. CT/DT toggle.
3. **Convolution view.** Flip-and-slide: drag τ (or n), see h(t−τ) move, the overlap product shaded, its area, and y(t) drawn up to the current point. Play/pause animation. CT and DT.
4. **Fourier series view.** Pick a periodic signal and N harmonics. Partial-sum overlay with the Gibbs overshoot visible, plus a line spectrum (|cₙ| and ∠cₙ).
5. **Fourier transform view.** Signal on top, |X(f)| and ∠X(f) underneath, linked. Property toggles show their effect live: time shift → linear phase, time scale → spectrum stretch, modulation → spectrum shift, and duality (rect ↔ sinc).
6. **Laplace / s-plane view.** Drag-and-drop pole-zero editor with a gain, and an ROC band for the chosen causality. Linked outputs: impulse and step response, plus |H(jω)| as the jω-axis slice, which shows "Fourier = Laplace on the jω axis". Stability is flagged when a pole crosses into the right half-plane.
7. **Sampling view.** Choose fₛ against the signal bandwidth. Shows the spectral replicas and the alias, with reconstruction marked as unchecked if fₛ < 2B.
8. **Checked readouts.** Key numbers are verified by the existing Python solvers through one endpoint. Anything not verified carries the exact `unchecked` token. Examples: y[n] samples, cₙ, alias frequency, partial-fraction residues, f(t₀).

### Non-goals

- Desktop packaging, workspace save folders (ARC-002/003/008), the in-app assistant (ARC-020).
- A symbolic CAS. Laplace and Fourier work on the signal library and rational H(s), not arbitrary expressions.
- Replacing MATLAB, or a z-transform / filter-design suite (z-plane is P1).

### Priority

| Priority | Items |
|----------|-------|
| **P0** | Deliverables 1–8 above |
| **P1** | Z-transform / DTFT twin of the s-plane view. Correlation. A 3-D \|H(s)\| surface (heatmap first). MCP ops `arc_signals_*` once ARC-018 defines the shared studio API. Presets of standard textbook problems. A gold eval per view. |

---

## §2 Architecture

```text
ui/src/slots/signals_studio/            slot `signals.studio`, registered like control_studio
  SignalsStudio.jsx                     toolbar with view tabs (Convolution · Fourier series ·
                                        Fourier transform · Laplace / s-plane · Sampling), ?sv= in the URL
  parts.jsx                             ViewLayout (formula band + plots | inspector, readout dock),
                                        KaTeX <Tex>, Readouts + useChecks, sliders, signal picker
  Plot.jsx                              SVG line / stem / area / dots, drag to move the cursor
  ConvolutionView.jsx  FourierSeriesView.jsx  FourierTransformView.jsx
  LaplaceView.jsx (includes the draggable s-plane)  SamplingView.jsx
ui/src/studio-engine/signals/           pure JS maths, unit-tested with node --test
  library.js     signal definitions + closed-form transforms where known
  convolve.js    numeric CT (trapezoid) + exact DT
  fourier.js     series coefficients, DFT/FFT, alias + sampling
  laplace.js     rational H(s): poles/zeros ↔ coeffs, residues, impulse/step, H(jω)
src/electrical_engineer/ui_server/syllabus_routes.py
  POST /api/signals/check  → engines/solvers/signals.py  (verify, never draw)
```

Formulas are typeset with **KaTeX**, which is the only new dependency.

**Why the maths is split this way.** The plots must follow a drag at 60 fps, so they're computed in the browser. Those numbers are *illustrations*. The few numbers we claim as answers go to `POST /api/signals/check` (debounced) and come back with the solver's value. The JS value and the solver value are compared within a tolerance. When they agree, the readout shows **Verified**. When they disagree, or the backend is unreachable, it shows `unchecked`. This keeps the rule "if a number was not verified, Arc labels it unchecked" without slowing the interaction.

**Plotting.** One small SVG `Plot` covers every view, because each one needs a draggable cursor and `Waveform.jsx` has none. There's no chart dependency. Reach for uPlot only if a view stops keeping up with a drag.

**Design.** Follow `docs/design/DESIGN.md` tokens (`ui/src/tokens.css`). Cobalt is the primary trace and copper the secondary or alias trace. Read the `product-thinking` skill before layout work.

---

## §9 Commit matrix

As landed on `feat/signals-studio` (PR Vinayak-RZ/ARC#80). The frame and the convolution view shipped together, so the frame was never empty, and a solver fix was found along the way.

| # | Commit | Contents | Gate |
|---|--------|----------|------|
| 1 | `feat(signals): signal library and transform maths` | `studio-engine/signals/*.js` + tests (already covered by the `test:unit` glob) | `npm run test:unit` |
| 1a | `fix(signals): correct rectified-sine Fourier coefficients` | `fourier_series_std` harmonics + explicit `a0`; numeric-integration test | `pytest tests/unit/test_solvers_signals.py` |
| 2 | `feat(signals): checked endpoint for studio readouts` | `/api/signals/check` in `syllabus_routes.py` + pytest | `pytest tests/unit/test_signals_check.py` |
| 3–4 | `feat(signals): standalone studio frame with convolution view` | frame, slot, routing, KaTeX, Plot, CT + DT convolution | build + browser check |
| 5 | `feat(signals): Fourier series and Fourier transform views` | partial sums + Gibbs, spectra, FT pairs + properties + modulation | build + browser check |
| 6 | `feat(signals): Laplace s-plane view with draggable poles and zeros` | s-plane, ROC, stability, impulse/step, \|H(jω)\| | build + browser check |
| 7 | `feat(signals): sampling and aliasing view` | tone + band-limited pulse, copies, alias | build + browser check |
| 8 | `chore(signals): retire syllabus signals UI, add e2e` | drop `signals` from `syllabusFields.js`, `signals-studio.spec.ts`, preview image | `npm run test:e2e` |

The backend `studio_kernel.syllabus.signals` stays, because `electrical-engineer syllabus signals` and the studio MCP tool still use it.

---

## §16 Exit criteria

### P0 (issue #74 "Done when", plus this plan)

- Signals opens as its own studio, not the shared syllabus shell.
- In every view, changing a supported parameter changes what the student sees within one frame of input.
- The old syllabus layout is gone from this studio.
- Every numeric readout shows either Verified (solver agrees within tolerance) or `unchecked`.
- The studio works with no agent connected and with the backend unreachable (plots still draw; readouts go `unchecked`).
- `npm run test:unit`, `npm run build`, `ruff check .` and the new pytest pass.

### P1

- z-plane view, MCP ops, presets, gold evals per view.

---

## §18 Risks

| Risk | Mitigation |
|------|------------|
| Numeric CT convolution or FFT drifts from closed form at the edges | Use closed-form pairs for library signals where they exist; the tolerance check flags drift as `unchecked` instead of hiding it |
| Laplace scope creep into a symbolic CAS | Limit P0 to rational H(s) defined by poles, zeros and gain |
| Five views become five separate pages | One shared signal builder and one linked time/frequency stage across views |
| Visual polish stalls the maths | Commits 1–2 land maths and verification before any layout work |

---

## Agents (MCP)

An agent can read and change everything the student sees. The studio's values live in one shared
document, `.electrical-engineer/signals_studio/state.json` (ignored by git), which both the web
server and the separate `electrical-engineer mcp` process read and write.

| Tool | What it does |
|---|---|
| `signals_studio_get_state` | Every view's values, which view is open, and the readouts the studio last computed, each `verified` or `unchecked`, flagged `stale` until the studio has recomputed them |
| `signals_studio_set` | Change any fields of one view, in any valid range, and open it; bad values are refused with a reason and nothing changes |
| `signals_studio_load_example` | Load a course example (the same ones as the studio's lists, plus RLC and unstable presets) |
| `signals_studio_show` | Open a view and/or start or stop the animation |
| `signals_studio_reset` | Put one view or all views back to defaults |

The studio polls the state about once a second and shows "Agent set … in …" when an agent changed
it; student edits are saved after a half-second pause (so animation frames aren't sent). It posts
its readouts back with the revision they belong to, so an agent never presents old numbers as
current. Field names and limits: `src/electrical_engineer/signals_studio/schema.py`.

## Using Google Stitch

Use Stitch to **explore layouts**, not to produce shipped code. Generate two or three takes on the 3-zone frame and the linked plot stage, pick one, and rebuild it by hand in `ui/src` with the existing tokens. Why not paste its output in:

- Arc is React with plain CSS tokens and no Tailwind. Stitch's exports (HTML/Tailwind, Figma, and reportedly React) would add a second styling system and break the `DESIGN.md` token rule.
- The value of this studio is the interactive plots (drag τ, drag poles). Stitch produces static screens; those parts are hand-built either way.
