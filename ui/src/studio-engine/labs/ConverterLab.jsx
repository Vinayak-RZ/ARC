import { useMemo, useState } from "react";
import { LabShell } from "./LabShell.jsx";
import { Waveform } from "../renderers/Waveform.jsx";
import { converterMetrics, currentWave, voltageWave } from "./converter.js";
import { registerLab } from "./registry.js";
import { postProgress } from "../../hooks/useLearn.js";
import { openMatchingProblem } from "./openExample.js";

export function ConverterLab() {
  const [topology, setTopology] = useState("buck");
  const [vin, setVin] = useState(12);
  const [d, setD] = useState(0.5);
  const [lUh, setLUh] = useState(100);
  const [cUf, setCUf] = useState(47);
  const [fsKhz, setFsKhz] = useState(100);
  const [r, setR] = useState(5);

  useMemo(() => {
    postProgress({ lab: "converter" }).catch(() => {});
    return null;
  }, []);

  const { result, iL, vo } = useMemo(() => {
    const p = { topology, vin, d, l: lUh * 1e-6, c: cUf * 1e-6, fs: fsKhz * 1e3, r };
    const m = converterMetrics(p);
    return { result: m, iL: currentWave(m, d), vo: voltageWave(m, p) };
  }, [topology, vin, d, lUh, cUf, fsKhz, r]);

  const controls = (
    <>
      <fieldset className="lab-radios">
        <legend>Converter</legend>
        {[["buck", "Buck, down"], ["boost", "Boost, up"], ["buck-boost", "Buck-boost, both"]].map(([t, name]) => (
          <label key={t}>
            <input type="radio" name="topo" checked={topology === t} onChange={() => setTopology(t)} />
            {name}
          </label>
        ))}
      </fieldset>
      <label>
        Input voltage (V)
        <div className="lab-slider-row">
          <input type="range" min={5} max={48} step={0.5} value={vin} onChange={(e) => setVin(+e.target.value)} />
          <input type="number" value={vin} onChange={(e) => setVin(+e.target.value)} />
        </div>
      </label>
      <label>
        Duty, share of the time it is on
        <div className="lab-slider-row">
          <input type="range" min={0.1} max={0.9} step={0.01} value={d} onChange={(e) => setD(+e.target.value)} />
          <input type="number" step={0.01} value={d} onChange={(e) => setD(+e.target.value)} />
        </div>
      </label>
      <label>
        Inductor (µH)
        <div className="lab-slider-row">
          <input type="range" min={10} max={500} value={lUh} onChange={(e) => setLUh(+e.target.value)} />
          <input type="number" value={lUh} onChange={(e) => setLUh(+e.target.value)} />
        </div>
      </label>
      <label>
        Capacitor (µF)
        <div className="lab-slider-row">
          <input type="range" min={10} max={470} value={cUf} onChange={(e) => setCUf(+e.target.value)} />
          <input type="number" value={cUf} onChange={(e) => setCUf(+e.target.value)} />
        </div>
      </label>
      <label>
        Switching frequency (kHz)
        <div className="lab-slider-row">
          <input type="range" min={20} max={500} value={fsKhz} onChange={(e) => setFsKhz(+e.target.value)} />
          <input type="number" value={fsKhz} onChange={(e) => setFsKhz(+e.target.value)} />
        </div>
      </label>
      <label>
        Load (Ω)
        <div className="lab-slider-row">
          <input type="range" min={1} max={50} step={0.5} value={r} onChange={(e) => setR(+e.target.value)} />
          <input type="number" value={r} onChange={(e) => setR(+e.target.value)} />
        </div>
      </label>
    </>
  );

  return (
    <LabShell
      subject="pe"
      title="DC–DC converters"
      controls={controls}
      readouts={
        <>
          <div className="card">
            <div className="learn-code-label">Output</div>
            <strong>{result.Vo.toFixed(3)} V</strong>
          </div>
          <div className="card">
            <div className="learn-code-label">Current ripple</div>
            <strong>{result.deltaIl.toFixed(4)} A</strong>
          </div>
          <div className="card">
            <div className="learn-code-label">Voltage ripple</div>
            <strong>{result.deltaVo.toFixed(4)} V</strong>
          </div>
          <div className="card">
            <div className="learn-code-label">Current</div>
            <strong>{result.ccm ? "never stops" : "stops each cycle"}</strong>
          </div>
        </>
      }
      exampleId="converter"
      onOpenExample={openMatchingProblem}
      check={
        <p className="hint">
          {result.ccm
            ? `The inductor current never reaches zero (continuous, CCM). Below ${(result.Lcrit * 1e6).toFixed(0)} µH it would.`
            : `The inductor is under ${(result.Lcrit * 1e6).toFixed(0)} µH, so its current stops in every cycle (discontinuous, DCM). The output is higher than the usual formula gives.`}
        </p>
      }
    >
      <Waveform
        panel={{
          title: "Inductor current",
          kind: "waveform",
          x: { label: "t", unit: "periods", scale: "linear" },
          y: { label: "iL", unit: "A", scale: "linear" },
          series: [{ id: "il", label: "current", points: iL, style: "primary" }],
        }}
      />
      <Waveform
        panel={{
          title: "Output voltage",
          kind: "waveform",
          x: { label: "t", unit: "periods", scale: "linear" },
          y: { label: "vo", unit: "V", scale: "linear" },
          series: [{ id: "vo", label: "output", points: vo, style: "primary" }],
          hlines: [{ y: result.Vo, label: "average" }],
        }}
      />
    </LabShell>
  );
}

registerLab({
  id: "converter",
  title: "DC–DC converters",
  pack: "power_electronics",
  subject: "eec-303",
  Component: ConverterLab,
});
