"""The engine behind Circuit Studio: a drawing in, a real ngspice run, results out.

Arc has no simulator of its own. ``parts`` says how each part is written to SPICE, ``schematic`` reads
the drawing, ``deck`` writes the netlist, ``run`` starts ngspice (or the student's LTspice) and
``results`` reads what came back. The request and the answer are described in docs/circuit/ENGINE.md.
"""
