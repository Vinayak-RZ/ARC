# Studio progress

> Record of one pass in November and December 2026. For today, read [`../STATE_OF_ARC.md`](../STATE_OF_ARC.md).

Shipped in this pass:

- Shared session op_log helper (`studio_kernel/session.py`).
- Control Studio accepts a rational `G(s)`, lead, lag, and lead-lag blocks, and treats a feedback block as `H(s)`. The results dock includes Nyquist. Simulate reports a Routh table and the step error.
- Circuit graphs may include a switch, diode, VCVS, op-amp, and mutual inductance. Simulate is no longer limited to a series R–L–C.
- Syllabus studios for DC–DC (volt-second balance), rectifiers, inverters (`ma > 1` is unchecked), machines, a two-bus power study, signals, Smith reflection coefficient, bridges, IDMT, and a gate-chain timing strip. Each returns a figure. UI cards call `POST /api/syllabus/{kind}`. Agents use `syllabus_simulate` or `electrical-engineer syllabus`.

Not in this pass: a Computer Use desktop walkthrough. Playwright `syllabus-collab.spec.ts` records the DC–DC agent-then-human pass when the UI server is up. The four old lab cards are off the Studio home. Their direct `?tab=labs` routes still open.
