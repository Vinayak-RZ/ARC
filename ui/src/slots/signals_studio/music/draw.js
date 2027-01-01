/* The pictures: the sound over time, and how much of each frequency is in it. */
import { ALL, say, share, toF, toX } from "./model.js";

function size(c) {
  const d = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const g = c.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}

/** Returns `draw(sound, set, playing, calm)`. `root` gives the subject's colours and holds the instruments' dots. */
export function pictures(root, wave, bars) {
  const css = getComputedStyle(root), INK = css.getPropertyValue("--on").trim(), BLOCK = css.getPropertyValue("--block").trim(), FONT = css.getPropertyValue("--bc-font");
  const a = new Float32Array(4096), b = new Float32Array(4096), A = new Float32Array(2048), B = new Float32Array(2048), L = new Float32Array(1024);
  let peak = 0.3; // follows the loudness slowly, so a quiet moment still fills the picture

  function line(g, y, from, w, h, colour, thick) {
    g.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const v = y[from + Math.floor((x / w) * 1100)] || 0, yy = h / 2 - Math.max(-1, Math.min(1, (v / peak) * 0.9)) * (h / 2 - 5);
      if (x) g.lineTo(x, yy); else g.moveTo(x, yy);
    }
    g.strokeStyle = colour; g.lineWidth = thick; g.lineJoin = "round"; g.stroke();
  }

  return function draw(sound, set, playing, calm) {
    const n = playing ? sound.nodes : null;
    if (n) {
      n.seen.getFloatTimeDomainData(a); n.plain.getFloatTimeDomainData(b); n.seen.getFloatFrequencyData(A); n.plain.getFloatFrequencyData(B);
    } else {
      a.fill(0); b.fill(0); A.fill(-200); B.fill(-200);
    }
    let z = 0;
    for (let i = 1; i < 2600; i += 1) if (b[i - 1] <= 0 && b[i] > 0) { z = i; break; } // start at a rising crossing, so the wave stands still
    if (n) {
      let m = 0.08;
      for (let i = 0; i < 4096; i += 4) m = Math.max(m, Math.abs(b[i]));
      peak += (m - peak) * (m > peak ? 0.3 : 0.02);
    }
    { const [g, w, h] = size(wave); line(g, b, z, w, h, "#ffffff", 2.5); line(g, a, z, w, h, INK, 4.5); }

    const [g, w, h] = size(bars), floor = h - 26, count = w < 560 ? 30 : 56, rate = sound.rate;
    g.fillStyle = BLOCK; g.fillRect(0, 0, toX(set.hp) * w, floor); g.fillRect(toX(set.lp) * w, 0, w, floor);
    for (let i = 0; i < count; i += 1) {
      const f0 = toF(i / count), f1 = toF((i + 1) / count), lo = Math.max(1, Math.floor((f0 * 4096) / rate)), hi = Math.max(lo + 1, Math.ceil((f1 * 4096) / rate));
      let p = -200, q = -200;
      for (let k = lo; k < hi && k < 2048; k += 1) { p = Math.max(p, A[k]); q = Math.max(q, B[k]); }
      const tall = (v) => share((v + 92 + 9 * toX(f0)) / 68) * (floor - 6), x = (i / count) * w, step = w / count;
      g.fillStyle = "#ffffff"; g.fillRect(x + 1, floor - tall(q), step - 2, tall(q));
      g.fillStyle = INK; g.fillRect(x + step * 0.22, floor - tall(p), step * 0.56, tall(p));
    }
    if (set.fs < ALL) {
      const x = toX(set.fs / 2) * w;
      g.fillStyle = INK;
      for (let y = 0; y < floor; y += 16) g.fillRect(x - 2, y, 4, 9);
      g.font = `650 15px ${FONT}`; g.textAlign = x > w * 0.7 ? "right" : "left";
      g.fillText("half the sampling rate", x + (x > w * 0.7 ? -10 : 10), 18);
    }
    g.fillStyle = INK; g.fillRect(0, floor, w, 2); g.font = `600 15px ${FONT}`; g.textAlign = "center";
    for (const f of w < 560 ? [100, 1000, 10000] : [50, 100, 200, 500, 1000, 2000, 5000, 10000]) g.fillText(say(f).replace(".0", ""), toX(f) * w, h - 5);

    root.querySelectorAll(".mu-stem i").forEach((dot, i) => {
      let s = 0;
      if (n && !calm) { n.level[i].getFloatTimeDomainData(L); s = Math.sqrt(L.reduce((m, v) => m + v * v, 0) / 1024); }
      dot.style.transform = `scale(${(0.25 + Math.min(0.75, s * 4.2)).toFixed(3)})`;
    });
  };
}
