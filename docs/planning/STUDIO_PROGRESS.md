# Studio progress

Shipped in this pass:

- Shared session op_log helper (`studio_kernel/session.py`).
- Control Studio accepts a rational `G(s)`, lead, lag, and lead-lag blocks, and treats a feedback block as `H(s)`. The results dock includes Nyquist. Simulate reports a Routh table and the step error.
- Circuit graphs may include a switch, diode, VCVS, op-amp, and mutual inductance. Simulate is no longer limited to a series R–L–C.
- Syllabus studios for DC–DC (volt-second balance), rectifiers, inverters (`ma > 1` is unchecked), machines, a two-bus power study, signals, Smith reflection coefficient, bridges, IDMT, and a gate-chain timing strip. Each returns a figure. UI cards call `POST /api/syllabus/{kind}`. Agents use `syllabus_simulate` or `electrical-engineer syllabus`.

Not in this pass: Playwright collab videos, a Computer Use walkthrough, and a full Impeccable visual pass. The existing rectifier, converter, IDMT, and lead labs are still on the Studio home.
