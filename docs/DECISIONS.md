# Studio decisions

Syllabus studios call the engines already in this repo. A missing engine returns `unchecked` and `CD-NO-PROVIDER`.

| Studio | Engine |
|---|---|
| Control | python-control. Lead, lag, and lead-lag are transfer functions. |
| Circuits | ngspice, or LTspice when ngspice is not installed. Switches, diodes, dependent sources, and mutual inductance compile into the netlist. |
| DC-DC | Averaged volt-second models. |
| Rectifiers | Closed-form controlled-rectifier laws. |
| Inverters | Six-step and linear SPWM. `ma > 1` is `CD-SPWM-OVERMOD`. |
| Machines | `machine-model` solvers. |
| Power | pandapower when installed. |
| Signals | NumPy sequences. |
| Smith | scikit-rf when installed, otherwise the reflection coefficient is analytic and `unchecked`. |
| Measurements | Bridge balance algebra, including Kelvin and Hay. |

Closed holes stay closed: live PLC, full-wave EM, machine FEA, converter hardware-in-the-loop, foundry PDK.
