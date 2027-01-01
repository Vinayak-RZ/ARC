"""Well-known semiconductors, written by Arc from published datasheet figures.

No vendor model file was used. Each model below was worked out by hand from the numbers in the
datasheet it names: two or three points of a curve give the saturation current, the emission
coefficient and the series resistance; gain at three currents gives the gain and where it falls off;
capacitance at two voltages gives the junction's shape. ``points`` lists the figures used, and
tests/integration/test_circuit_models.py runs every model against them. Where the datasheet gives
only a limit, the model stays inside it. ``guess`` names settings the datasheet does not give.

They are typical parts at 25 degrees. A real one varies, and a student may paste the maker's own.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Model:
    name: str
    family: str  # the part kind it fits
    label: str
    text: str  # everything after ".model NAME ", or "" for a built-in behavioural part
    source: str
    points: tuple[tuple[str, ...], ...] = ()
    guess: str = ""
    numbers: dict[str, float] = field(default_factory=dict)


_LIST = [
    Model(
        "1N4148", "diode", "Small signal diode, 100 V",
        "D(IS=7.5n N=2 RS=0.4 CJO=3p M=0.3 VJ=0.6 TT=6n BV=100 IBV=100u)",
        "Vishay 1N4148, document 81857, rev. 1.6: table, figure 1 and figure 3",
        (("forward", "0.1m", "0.49"), ("forward", "1m", "0.61"), ("forward", "10m", "0.735"), ("forward", "100m", "0.885")),
        "TT is set from the 4 ns recovery limit.",
    ),
    Model(
        "1N4007", "diode", "Mains rectifier, 1000 V 1 A",
        "D(IS=61n N=2 RS=0.042 CJO=31p M=0.35 VJ=0.6 TT=4u BV=1000 IBV=5u)",
        "Vishay 1N4001 to 1N4007, document 88503: table, figure 4 and figure 6",
        (("forward", "10m", "0.62"), ("forward", "100m", "0.74"), ("forward", "1", "0.91"), ("forward", "10", "1.4")),
        "TT: the sheet gives no recovery time, and a few microseconds is usual for this kind.",
    ),
    Model(
        "1N5819", "schottky", "Schottky rectifier, 40 V 1 A",
        "D(IS=10.6u N=1.25 RS=0.037 CJO=270p M=0.45 VJ=0.5 EG=0.69 XTI=2 BV=40 IBV=1m)",
        "Vishay 1N5817 to 1N5819, document 88525: figure 3 and figure 6",
        (("forward", "100m", "0.28"), ("forward", "1", "0.41")),
        "EG and XTI are the usual values for a Schottky junction.",
    ),
    Model(
        "LED_RED", "led", "Red LED, 2.1 V at 20 mA",
        "D(IS=6.1e-19 N=2 RS=6.7 CJO=40p EG=1.9)",
        "Cree C503B-RCS: table and figure 1",
        (("forward", "6m", "1.95"), ("forward", "20m", "2.1"), ("forward", "70m", "2.5")),
        "CJO. The model has no reverse breakdown; the real part is rated for 5 V in reverse.",
    ),
    Model(
        "LED_GREEN", "led", "Green LED, 3.2 V at 20 mA",
        "D(IS=6.5e-22 N=2.5 RS=15 CJO=40p EG=2.4)",
        "Cree C503B-GAN: typical forward voltage at 20 mA",
        (("forward", "20m", "3.2"),),
        "N, RS and CJO: only the 20 mA figure was used, so far from 20 mA it is a rough guide.",
    ),
    Model(
        "LED_BLUE", "led", "Blue LED, 3.2 V at 20 mA",
        "D(IS=6.5e-22 N=2.5 RS=15 CJO=40p EG=2.6)",
        "Cree C503B-BAN: typical forward voltage at 20 mA",
        (("forward", "20m", "3.2"),),
        "N, RS and CJO: only the 20 mA figure was used, so far from 20 mA it is a rough guide.",
    ),
    Model(
        "2N3904", "npn", "General purpose NPN, 40 V 200 mA",
        "NPN(IS=1.2e-14 BF=230 IKF=20m ISE=6.1p NE=1.91 VAF=110 BR=1 RB=10 RC=2.5 CJE=4.5p CJC=3.6p TF=400p TR=250n)",
        "onsemi 2N3903/2N3904: table and figures 3, 12, 15 and 17",
        (("gain", "0.1m", "1", "40", "110"), ("gain", "1m", "1", "70", "200"), ("gain", "10m", "1", "100", "300"),
         ("gain", "50m", "1", "60", "150"), ("gain", "100m", "1", "30", "80"), ("vbe", "1m", "1", "0.65"),
         ("saturation", "10m", "1m", "0.2"), ("ft", "10m", "20", "300meg")),
        "RB and TR.",
    ),
    Model(
        "2N3906", "pnp", "General purpose PNP, 40 V 200 mA",
        "PNP(IS=3.8e-15 BF=240 IKF=25m ISE=1f NE=1.22 VAF=60 BR=1 RB=10 RC=2.5 CJE=6.5p CJC=7p MJC=0.35 TF=500p TR=250n)",
        "onsemi 2N3906: table and figures 3, 10, 13 and 15",
        (("gain", "0.1m", "1", "60", "200"), ("gain", "1m", "1", "80", "250"), ("gain", "10m", "1", "100", "300"),
         ("gain", "50m", "1", "60", "150"), ("gain", "100m", "1", "30", "80"), ("vbe", "1m", "1", "0.68"),
         ("saturation", "10m", "1m", "0.25"), ("ft", "10m", "20", "250meg")),
        "RB and TR.",
    ),
    Model(
        "2N2222A", "npn", "Switching NPN, 40 V 600 mA",
        "NPN(IS=1.5e-14 BF=280 IKF=0.28 ISE=2.6e-13 NE=1.53 VAF=90 BR=1 RB=5 RC=0.5 CJE=22p CJC=14p TF=400p TR=200n)",
        "onsemi P2N2222A: table and figure 3",
        (("gain", "0.1m", "10", "35", "160"), ("gain", "1m", "10", "50", "220"), ("gain", "10m", "10", "75", "300"),
         ("gain", "150m", "10", "100", "300"), ("gain", "500m", "10", "40", "150"),
         ("saturation", "150m", "15m", "0.3"), ("ft", "20m", "20", "300meg")),
        "IS, RB and TR: the sheet has no curve of base voltage at small currents.",
    ),
    Model(
        "BC547B", "npn", "Small signal NPN, 45 V 100 mA",
        "NPN(IS=3.5e-14 BF=350 IKF=0.11 ISE=1.85e-13 NE=1.59 VAF=80 BR=1 RB=10 RC=1 CJE=12p CJC=4p TF=490p TR=200n)",
        "onsemi BC546/BC547/BC548: table and figures 1 and 2",
        (("gain", "10u", "5", "100", "200"), ("gain", "2m", "5", "200", "450"), ("gain", "100m", "5", "120", "240"),
         ("vbe", "2m", "5", "0.64"), ("saturation", "10m", "0.5m", "0.25"), ("ft", "10m", "5", "150meg")),
        "VAF, RB and TR.",
    ),
    Model(
        "2N7000", "nmos", "Small N-channel MOSFET, 60 V 200 mA",
        "VDMOS(NCHAN VTO=2 KP=0.25 RD=0.6 RS=0.1 RG=20 CGS=16p CGDMAX=30p CGDMIN=4p A=0.5 CJO=40p M=0.5 VJ=0.8 IS=1p BV=60)",
        "onsemi 2N7000/2N7002: table of typical values",
        (("threshold", "1m", "2.1"), ("on", "0.5", "10", "1.2"), ("gm", "0.2", "10", "0.32")),
        "RG, CGDMAX and the body diode.",
    ),
    Model(
        "IRF540N", "nmos", "Power N-channel MOSFET, 100 V 33 A",
        "VDMOS(NCHAN VTO=3 KP=20 RD=20m RS=5m RG=2 CGS=1120p CGDMAX=1200p CGDMIN=100p A=0.5 CJO=1100p M=0.5 VJ=0.8 IS=10p RB=5m BV=100)",
        "Fairchild IRF540N, rev. C: table",
        (("threshold", "250u", "3.0"), ("on", "33", "10", "0.033")),
        "KP, RG, CGDMAX: the table has no transconductance. Its threshold is given as 2 to 4 V, and 3 V is used.",
    ),
]  # fmt: skip

# Zener diodes by the BZX55C table: voltage at 5 mA, and the largest dynamic resistance there.
# The model takes half that resistance as typical.
for _volts, _ohms in ((3.3, 85), (4.7, 60), (5.1, 35), (6.2, 10), (9.1, 10), (12.0, 20), (15.0, 30)):
    _code = f"BZX55C{_volts:g}".replace(".", "V") if _volts % 1 else f"BZX55C{_volts:g}"
    _LIST.append(
        Model(
            _code, "zener", f"Zener diode, {_volts:g} V at 5 mA",
            f"D(IS=1e-14 N=1.1 RS=0.5 CJO=100p BV={_volts:g} IBV=5m NBV={_ohms / 2 * 5e-3 / 0.02585:.3g})",
            "Vishay BZX55 series, document 85604: table",
            (("zener", "5m", f"{_volts:g}", f"{_ohms}"),),
            "IS, N, RS and CJO, and the resistance: the sheet gives only its largest value.",
        )
    )  # fmt: skip

# Op-amps are behavioural: these numbers go into the one op-amp circuit in parts.py.
_LIST += [
    Model(
        "LM741", "opamp", "The classic op-amp: 1 MHz, 0.5 V/us", "",
        "TI LM741, SNOSC25D, table 6.7 (LM741C): gain, swing, slew rate, supply current; rise time 0.3 us gives the bandwidth",
        numbers={"gain": 2e5, "gbw": 1e6, "slew": 0.5e6, "rin": 2e6, "rout": 75, "ilim": 25e-3, "high_drop": 1, "low_drop": 1, "iq": 1.7e-3},
        guess="rout.",
    ),
    Model(
        "TL072", "opamp", "JFET-input op-amp: 3 MHz, 20 V/us", "",
        "TI TL07x, SLOS080W, tables 5.8 and 5.9 (TL07xC): gain 200 V/mV, 3 MHz, 20 V/us, swing 13.5 V on 15 V, 1.4 mA",
        numbers={"gain": 2e5, "gbw": 3e6, "slew": 20e6, "rin": 1e12, "rout": 125, "ilim": 26e-3, "high_drop": 1.5, "low_drop": 1.5, "iq": 1.4e-3},
        guess="rout.",
    ),
    Model(
        "LM358", "opamp", "Single-supply op-amp: 0.7 MHz, 0.3 V/us", "",
        "TI LM358, electrical characteristics: gain 100 V/mV, 0.7 MHz, 0.3 V/us, 1.5 to 2 V below the positive rail (1.5 V is used), 40 mA, 350 uA",
        numbers={"gain": 1e5, "gbw": 0.7e6, "slew": 0.3e6, "rin": 1e7, "rout": 300, "ilim": 40e-3, "high_drop": 1.5, "low_drop": 0.02, "iq": 0.35e-3},
        guess="rin and rout.",
    ),
]  # fmt: skip

LIBRARY: dict[str, Model] = {m.name.lower(): m for m in _LIST}
OTHER_NAMES = {"2n2222": "2n2222a", "bc547": "bc547b", "irf540": "irf540n", "ua741": "lm741", "741": "lm741", "1n914": "1n4148"}


def find(name: str) -> Model | None:
    low = name.strip().lower()
    return LIBRARY.get(OTHER_NAMES.get(low, low))
