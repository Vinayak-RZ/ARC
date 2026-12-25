/* Small helpers for a Big colour stage. Plain script, no dependencies. In the app, port the idea, not the file. */
const BC = (() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const svg = (tag, attrs = {}, parent) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent?.append(n); return n;
  };
  /* y = f(x) as a path, in screen pixels */
  const curve = (f, x0, x1, n = 240) => {
    let d = "";
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; d += `${i ? "L" : "M"}${x.toFixed(1)} ${f(x).toFixed(1)}`; }
    return d;
  };
  /* A round handle people can drag, or move with the arrow keys. toValue turns a pointer position into a value. */
  const grip = (parent, { label, min, max, step, get, set, toValue, text = String }) => {
    const g = svg("g", { class: "bc-grip", tabindex: 0, role: "slider", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max }, parent);
    svg("circle", { class: "hit", r: 40 }, g); svg("circle", { class: "ring", r: 30 }, g); svg("circle", { class: "knob", r: 23 }, g);
    const put = (v) => set(clamp(Math.round(v / step) * step, min, max));
    const move = (e) => { const r = g.ownerSVGElement.getBoundingClientRect(); put(toValue(e.clientX - r.left, e.clientY - r.top)); };
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", (e) => g.hasPointerCapture(e.pointerId) && move(e));
    g.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (by) { e.preventDefault(); put(get() + by * step); }
      if (e.key === "Home" || e.key === "End") { e.preventDefault(); put(e.key === "Home" ? min : max); }
    });
    return (x, y) => { g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`); g.setAttribute("aria-valuenow", get()); g.setAttribute("aria-valuetext", text(get())); };
  };
  /* Calls draw(seconds) every frame, but only while the picture is on screen. Reduced motion gets one still frame. */
  const loop = (el, draw, stillAt = 0) => {
    let seen = true, t = stillAt, last = 0;
    new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(el);
    const tick = (now) => { if (seen && !document.hidden && !calm.matches) { t += Math.min(0.05, (now - last) / 1000); draw(t); } last = now; requestAnimationFrame(tick); };
    draw(stillAt); requestAnimationFrame(tick);
  };
  return { calm, clamp, svg, curve, grip, loop };
})();
