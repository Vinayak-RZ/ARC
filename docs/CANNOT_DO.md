# Cannot-do (seed)

Honest holes. Prefer a row here over fake gold. Expanded by B_NODES and later packs.

| ID | Ask | Why not | Workaround |
|----|-----|---------|------------|
| CD-PLC | Live PLC / plant actuation | Out of product (PID) | None |
| CD-CIVIL | Civil / mechanical / manufacturing | Never this product | None |
| CD-PG | Graduate-only optimal control as a public promise | UG bound | Later unpublished `--profile` |
| CD-PG-TIER | Full postgraduate EE tier (research EM, optimal control cores, analog IC flows) | Deferred; Learn/curriculum stays UG-first | Keep PG rows out of public Learn semesters |
| CD-LAPLACE-IMPROPER | Laplace inverse for non-proper F(s) | Solver assumes proper rational F(s) | Reduce improper part by hand; else unchecked |
| CD-STUDIO-NONLINEAR | Control Studio answers for saturation, ZOH, discrete or AGC-area blocks | The studio reduces a diagram to one continuous transfer function | Saturation runs as gain 1 and is marked unchecked; the others give an error, not a number |
| CD-SPWM-OVERMOD | SPWM overmodulation (ma > 1) closed-form RMS | Linear modulation formulas only | Cap ma ≤ 1 or label unchecked |
| CD-KMAP-GT6 | Karnaugh maps above 6 variables | Combinatorial explosion / UI bound | Quine–McCluskey offline or unchecked |
| CD-H4 | Electric Pi / Cordis / DSH as runtime | H4/H5 falsifier | H3 CLI + hosts |
| CD-BOOKS | Commercial textbooks in git | Copyright | BYO on the student machine |
| CD-EXAM-PDF | Third-party exam PDFs in git | Copyright | BYO; licence-clean reconstructions |
| CD-HTTP-MCP | HTTP/SSE MCP | Later graph | stdio MCP now |
| CD-BYOK | Hosted API keys in-product | Later graph | Host subscription or local OpenAI-compat |
| CD-CRASH | Resume a dead run from `out.json` | No crash-resume | Start a new run |
| CD-KICAD | Full schematic editor | Circuit Studio places and wires up to 16 parts and 24 wires. It is not a board or drawing tool | KiCad, or import the netlist |
| CD-SPICE-IMPORT | Draw every imported SPICE or LTspice part; read `.include`/`.lib` files; run `.control`/`.shell` | The drawing holds R, L, C, steady V/I, a plain diode and ground; imported files are untrusted | Unsupported parts are listed by line; the cleaned original netlist runs on ngspice or LTspice when it needs no other file. Running on LTspice is untested with a real copy |
| CD-IMG-GEN | Image generation of circuits | Forbidden default | schemdraw / matplotlib |
| CD-SIMULINK-PLANT | MATLAB-only Simulink plant models | Optional MATLAB; CI has none | OSS python-control / cannot-do |
| CD-TAPEOUT | Analog tape-out / PDK flows | Not UG coursework promise | None |
| CD-HANDWRITING | Full-page handwritten OCR | Later graph | Photo stub flags low confidence |
| CD-MNA | Transistors, F/H sources, SIN/PULSE sources, subcircuits, or diodes outside DC in the built-in solver | It models R, L, C, V, I, E, G, and diodes in DC; anything else is an error | ngspice, else unchecked |
| CD-LCAPY | Symbolic circuit via lcapy | Later graph | sympy check-numeric |
| CD-WIN-CI | Windows/macOS CI | CI runs on Ubuntu only | Tests are run by hand on Windows |
| CD-PYPI | Install from PyPI | Not published yet | uv/pip from a clone |
| CD-DESKTOP | An installer to download | Installers are built by the `desktop` workflow ([`desktop/README.md`](../desktop/README.md)); none is published or signed yet | Install from a clone, then `electrical-engineer ui` |
| CD-OWN-SPICE | A circuit simulator written by Arc | Circuit Studio is a screen in front of a real SPICE program | Install ngspice, or use the LTspice you have |
| CD-RAG-ANYTHING | RAG-Anything as locked **product** engine | Unmaintained risk | Optional multimodal adapter behind facade; default hybrid-graph path |
| CD-RAG-ENGINE | LightRAG/Docling not installed in CI | Missing deps; no licensed chapter in git | Hybrid BM25+dense+hops facade; BYO ingest |
| CD-RAG-PARSE | Full commercial-scan OCR / layout fidelity | Text/markdown + optional OCR path are in; heavy MinerU layout not CI-required | `rag add` on licence-clean text; optional `rag-ocr` extra; empty retrieve is visible |

**CD-KICAD interpretation:** Circuit Studio is a capped place-and-wire canvas (16 parts / 24 wires; R, L, C, voltage and current sources, switch, diode, VCVS, op-amp, mutual inductance, ground; orthogonal wires) that writes `graph.json`. That is composition of premade parts, not a KiCad clone. On a photo run, Confirm does not simulate.


| CD-SIGNALS-MATLAB | MATLAB-only DSP toolboxes as checked answers | UG OSS bound | OSS first; else unchecked |
| CD-MACHINES-FEA | Full FEA / Ansys Maxwell machine design | UG OSS bound | Phasor + equivalent-circuit OSS |
| CD-POWER-EMS | EMS / live grid dispatch | UG OSS bound | pandapower study-level or cannot-do |
| CD-ELEC-PDK | Foundry PDK / analog tape-out | UG OSS bound | Textbook device equations only |
| CD-MEAS-BENCH | Driving a physical instrument bench | UG OSS bound | Error-budget algebra |
| CD-EM-HFSS | Commercial full-wave solvers as the product path | UG OSS bound | Analytic UG identities |
| CD-PE-HIL | Hardware-in-the-loop converter benches | UG OSS bound | Averaged models / unchecked |
| CD-MATHS-CAS | A full CAS replacement for every exam identity | UG OSS bound | sympy when present else unchecked |
| CD-NO-PROVIDER | A requested capability has no installed provider | Honest hole, not a fake number | Exact token `unchecked`; later install/register a provider for that capability |
| CD-YAML-GAP | No named YAML row for this pack/genre | YAML is replay, not the bound | `propose_composition` of capability ids, or unmatched + `unchecked` |
