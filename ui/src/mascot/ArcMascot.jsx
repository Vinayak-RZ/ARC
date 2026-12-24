/**
 * Arc mascot: pointy-top hexagon with eyes, driven by the pure engine + behaviour layer.
 *
 * <ArcMascot mode="thinking" />
 * <ArcMascot state="wink" />
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { NEUTRAL_FACE, STATE_INFO, blendFace, faceOf, render, sample } from "./engine";
import { MascotBehaviour, seeded } from "./behaviour";
import { useReducedMotion } from "../shell/appearance.js";
import "./mascot.css";

const RESTING = {
  ambient: "idle",
  listening: "listening",
  thinking: "thinking",
  answering: "answering",
  success: "idle",
  warning: "warning",
  error: "error",
  asleep: "doze",
};

/**
 * The mascot redraws many times a second. In the app's own React tree every one of those redraws interrupts
 * whatever else is being drawn, and a heavy page could stay on its loading state for good. So it gets a tree of its own.
 */
export function ArcMascot(props) {
  const host = useRef(null);
  const own = useRef(null);
  useLayoutEffect(() => {
    if (!own.current) {
      const el = host.current.appendChild(document.createElement("span"));
      own.current = { el, root: createRoot(el) };
    }
    own.current.root.render(<MascotDrawing {...props} />);
  });
  useEffect(() => () => {
    const old = own.current;
    own.current = null;
    // React does not allow one tree to be removed while another is being drawn.
    setTimeout(() => {
      old?.root.unmount();
      old?.el.remove();
    });
  }, []);
  const size = props.size ?? 64;
  return <span ref={host} className="arc-mascot-host" style={{ width: size, height: size }} />;
}

function MascotDrawing({
  mode = "ambient",
  state,
  expression,
  size = 64,
  arrive = false,
  label,
  className,
  live = true,
  seed,
  idleTimes,
  onBehaviour,
  replay = false,
  showAntenna = true,
}) {
  const id = useId().replace(/:/g, "");
  const still = useReducedMotion();
  const svg = useRef(null);
  const small = size < 40;
  const [visible, setVisible] = useState(true);
  const [, tick] = useState(0);
  const [ready, setReady] = useState(false);
  const beh = useRef(null);
  if (!beh.current) {
    beh.current = new MascotBehaviour({
      rng: seed === undefined ? Math.random : seeded(seed),
      small,
      fixed: state,
      boredAfter: idleTimes?.bored,
      sleepyAfter: idleTimes?.sleepy,
      dozeAfter: idleTimes?.doze,
    });
  }
  const c = useRef({
    t0: 0,
    shown: arrive ? "arrival" : (state ?? RESTING[mode]),
    since: 0,
    from: undefined,
    last: undefined,
    face: NEUTRAL_FACE,
    faceFrom: NEUTRAL_FACE,
    faceId: "neutral",
    faceAt: 0,
    reported: 0,
    frame: undefined,
  }).current;
  const cb = useRef(onBehaviour);
  cb.current = onBehaviour;

  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    beh.current?.setMode(mode, performance.now() / 1000);
  }, [mode]);
  useEffect(() => {
    beh.current?.setFixed(state);
  }, [state]);

  useEffect(() => {
    const el = svg.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (small || still || !live) return;
    const move = (e) => {
      const el = svg.current;
      const b = beh.current;
      if (!el || !b) return;
      const now = performance.now() / 1000;
      b.poke(now);
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < r.width * 4) b.lookAt((dx / r.width) * 9, (-dy / r.height) * 7, now);
    };
    const key = () => beh.current?.poke(performance.now() / 1000);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
    };
  }, [small, still, live]);

  useEffect(() => {
    if (still || !visible) {
      tick((n) => n + 1);
      return;
    }
    if (small) {
      // Twelve frames a second is plenty at this size, and lets the processor rest in between.
      const h = setInterval(() => { if (!document.hidden) tick((v) => (v + 1) % 1e6); }, 80);
      return () => clearInterval(h);
    }
    let raf = 0;
    const loop = () => {
      tick((v) => (v + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [still, visible, small]);

  const now = ready && typeof performance !== "undefined" ? performance.now() / 1000 : 0;
  if (ready && !c.t0) {
    c.t0 = now || 0.0001;
    c.since = c.t0;
  }
  const t = c.t0 ? now - c.t0 : 0;

  let target;
  let life;
  let faceId = expression ?? "neutral";
  if (still) target = state ?? RESTING[mode];
  else if (c.shown === "arrival" && t < 1.3) target = "arrival";
  else if (!live || !ready) target = state ?? RESTING[mode];
  else {
    const f = beh.current.update(now);
    c.frame = f;
    target = state ?? f.state;
    if (!expression) faceId = f.expression;
    life = { dYaw: f.dYaw, dPitch: f.dPitch, dRoll: f.dRoll, lid: f.lid, breath: f.breath };
    if (cb.current && now - c.reported > 0.25) {
      c.reported = now;
      cb.current(f);
    }
  }
  if (replay && state && target === c.shown && !STATE_INFO[state].loops && now - c.since > STATE_INFO[state].duration + 1.2) {
    c.since = now;
    c.from = c.last;
  }
  if (target !== c.shown) {
    c.from = c.last;
    c.since = now;
    c.shown = target;
  }
  if (faceId !== c.faceId) {
    c.faceFrom = c.face;
    c.faceId = faceId;
    c.faceAt = now;
  }
  const fk = Math.min(1, (now - c.faceAt) / 0.4);
  c.face = still ? faceOf(faceId) : blendFace(c.faceFrom, faceOf(faceId), 1 - (1 - fk) ** 3);

  const pose = sample(c.shown, now - c.since, t, c.from, still, life, c.face);
  c.last = pose;
  const f = render(pose, { eyeBoost: small ? 1.45 : 1 });
  const fill =
    f.desat > 0.01
      ? `color-mix(in srgb, var(--arc-mascot-body, var(--ee-color-primary, #2f6feb)) ${Math.round((1 - f.desat) * 100)}%, #8C8A86)`
      : "var(--arc-mascot-body, var(--ee-color-primary, #2f6feb))";
  const body = "var(--arc-mascot-body, var(--ee-color-primary, #2f6feb))";
  // Brand mark: stub antenna on the hex tip, plus the README lightning slash clipped to the body.
  // Apex ≈ R * 1.02 with R=100; stem digs into the fill; ball sits just above the tip.
  // Bolt path matches assets/brand/arc-mascot-readme.svg (lower body, clear of the eyes).
  const hexApexY = -100;
  const tipR = small ? 13 : 17;
  const stemW = small ? 12 : 15;
  const tipCy = hexApexY - tipR - (small ? 4 : 6);
  const stemBottom = hexApexY + (small ? 22 : 28);
  // viewBox must clear tipCy - tipR (≈ -130 small / -140 large)
  const viewBox = small ? "-112 -148 224 260" : "-160 -176 320 336";

  return (
    <svg
      ref={svg}
      className={`arc-mascot${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox={viewBox}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-state={c.shown}
      data-expression={faceId}
      data-mode={mode}
    >
      <defs>
        <clipPath id={`bolt${id}`}>
          <path d={f.body} />
        </clipPath>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="-160" y="-160" width="320" height="320">
          <path d={f.body} fill="#fff" />
          <g opacity={f.spoke}>{f.spokes.map((d, i) => <path key={i} d={d} fill="#000" />)}</g>
          {f.hub > 0.5 ? <circle r={f.hub} fill="#fff" /> : null}
          <g opacity={f.eyeAlpha}>
            {f.eyes.map((e, i) => (
              <path key={i} d={e.d} transform={e.transform} fill="#000" />
            ))}
          </g>
          {f.notif ? <circle cx={f.notif.x} cy={f.notif.y} r={f.notif.notch} fill="#000" /> : null}
        </mask>
        {f.arcs.map((a) => (
          <linearGradient key={a.id} id={`g${id}${a.id}`} gradientUnits="userSpaceOnUse" x1={a.grad.x1} y1={a.grad.y1} x2={a.grad.x2} y2={a.grad.y2}>
            {a.grad.stops.map((s, i) => (
              <stop key={i} offset={i / (a.grad.stops.length - 1)} stopColor={s} />
            ))}
          </linearGradient>
        ))}
      </defs>
      {f.arcs.map((a) => (
        <path key={`b${a.id}`} d={a.back} fill="none" stroke={`url(#g${id}${a.id})`} strokeWidth={a.width} strokeLinecap="round" opacity={a.o * 0.9} />
      ))}
      <g transform={f.transform}>
        <rect x="-160" y="-160" width="320" height="320" fill={fill} mask={`url(#m${id})`} />
        {showAntenna ? (
          <g aria-hidden="true">
            {/* Stem into circle center + full tip circle (avoids arc-chord flats / viewBox clips). */}
            <path
              d={`M ${-stemW / 2} ${stemBottom} L ${-stemW / 2} ${tipCy} L ${stemW / 2} ${tipCy} L ${stemW / 2} ${stemBottom} Z`}
              fill={fill}
            />
            <circle cx="0" cy={tipCy} r={tipR} fill={fill} />
          </g>
        ) : null}
        <path
          d="M -16.27 78.84 L 50.45 37.17 L 51.71 47.01 L 78.42 29.92 L 55.29 62.06 L 54.03 52.22 L -15.11 81.44 Z"
          fill="#fff"
          clipPath={`url(#bolt${id})`}
        />
      </g>
      {f.arcs.map((a) => (
        <path key={`f${a.id}`} d={a.front} fill="none" stroke={`url(#g${id}${a.id})`} strokeWidth={a.width} strokeLinecap="round" opacity={a.o} />
      ))}
      {f.dots.map((d, i) =>
        d.d ? (
          <path key={i} d={d.d} transform={d.transform} opacity={d.o} fill={body} />
        ) : (
          <circle key={i} cx={d.x} cy={d.y} r={d.r} opacity={d.o} fill={body} />
        ),
      )}
      {f.notif ? <circle cx={f.notif.x} cy={f.notif.y} r={f.notif.r} fill="var(--arc-mascot-notify, #2496E8)" /> : null}
      {f.particles.map((p, i) => (
        <circle key={`p${i}`} cx={p.x} cy={p.y} r={p.r} opacity={p.o} fill={body} />
      ))}
      {f.badge > 0.01 ? (
        <g transform={`translate(${small ? 72 : 98} ${small ? -72 : -98}) scale(${(f.badge * (small ? 1.2 : 1)).toFixed(3)})`}>
          <circle r="34" fill="var(--arc-mascot-warn, #D98E04)" />
          <rect x="-5" y="-20" width="10" height="24" rx="5" fill="#fff" />
          <circle cy="15" r="5.5" fill="#fff" />
        </g>
      ) : null}
    </svg>
  );
}

export function SequenceMascot({ steps, size = 28, label }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (i >= steps.length - 1) return;
    const h = setTimeout(() => setI(i + 1), steps[i][1] * 1000);
    return () => clearTimeout(h);
  }, [i, steps]);
  return <ArcMascot mode={steps[i][0]} size={size} label={label} />;
}
