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
  const keyed = (n, { label, min, max, step, get }, put, done) => {
    for (const [k, v] of Object.entries({ tabindex: 0, role: "slider", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max })) n.setAttribute(k, v);
    n.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (by) { e.preventDefault(); put(get() + by * step); }
      if (e.key === "Home" || e.key === "End") { e.preventDefault(); put(e.key === "Home" ? min : max); }
    });
    n.addEventListener("keyup", (e) => /^(Arrow|Page|Home|End)/.test(e.key) && done?.());
  };
  const say = (n, value, text) => { n.setAttribute("aria-valuenow", value); n.setAttribute("aria-valuetext", text(value)); };
  /* A round handle people can drag, or move with the arrow keys. toValue turns a pointer position into a value.
     Returns a function that puts the handle at x, y. done runs when they let go. */
  const grip = (parent, { toValue, set, text = String, done, ...o }) => {
    const g = svg("g", { class: "bc-grip" }, parent);
    svg("circle", { class: "hit", r: 40 }, g); svg("circle", { class: "ring", r: 30 }, g); svg("circle", { class: "knob", r: 23 }, g);
    const put = (v) => set(clamp(Math.round(v / o.step) * o.step, o.min, o.max));
    keyed(g, o, put, done);
    /* Chrome ignores touch-action on shapes inside an svg, so a finger on the handle would scroll the page instead. */
    g.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", (e) => { if (!g.hasPointerCapture(e.pointerId)) return; const r = g.ownerSVGElement.getBoundingClientRect(); put(toValue(e.clientX - r.left, e.clientY - r.top)); });
    g.addEventListener("lostpointercapture", () => done?.());
    return (x, y) => { g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`); say(g, o.get(), text); };
  };
  /* The whole object is the handle: push it sideways. Give it class "bc-hold" and a child with class "ring" for keyboard focus.
     travel is how many pixels cover the full range. Returns a function that updates what a screen reader hears. */
  const push = (n, { set, text = String, done, travel = 700, ...o }) => {
    let from = null;
    const put = (v) => set(clamp(Math.round(v / o.step) * o.step, o.min, o.max));
    keyed(n, o, put, done);
    (n.ownerSVGElement ?? n).style.touchAction = "pan-y"; // on the svg itself: Chrome ignores it on shapes inside
    n.addEventListener("pointerdown", (e) => { if (e.button) return; from = { x: e.clientX, v: o.get() }; n.setPointerCapture(e.pointerId); });
    n.addEventListener("pointermove", (e) => from && put(from.v + ((e.clientX - from.x) / travel) * (o.max - o.min)));
    n.addEventListener("lostpointercapture", () => { if (from) { from = null; done?.(); } });
    return () => say(n, o.get(), text);
  };
  /* Calls draw(seconds) every frame, but only while the picture is on screen. With reduced motion it starts paused on one still frame.
     Returns { playing }, which a Pause button can read and set. Anything that moves for more than five seconds needs that button. */
  const loop = (el, draw, stillAt = 0) => {
    const film = { playing: !calm.matches };
    let seen = true, t = stillAt, last = 0;
    calm.addEventListener("change", () => (film.playing = !calm.matches));
    new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(el);
    const tick = (now) => { if (seen && !document.hidden && film.playing) { t += Math.min(0.05, (now - last) / 1000); draw(t); } last = now; requestAnimationFrame(tick); };
    draw(stillAt); requestAnimationFrame(tick);
    return film;
  };
  return { calm, clamp, svg, curve, grip, push, loop };
})();
