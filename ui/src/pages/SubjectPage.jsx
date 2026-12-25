import { useEffect, useMemo, useRef, useState } from "react";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import { useCurriculum, useAchievements, postProgress, tryRecipe } from "../hooks/useLearn.js";
import { MascotState } from "../components/MascotState.jsx";
import { lessonsForCourse } from "../explore/registry.js";
import { enough, kindsFor, newNumber } from "../revision/paper.js";
import { useForms } from "../solve/useForms.js";
import { useRevisionGraph } from "../revision/useRevision.js";
import { bcSubject, useStageTopBar } from "../bcSubject.js";
import "./subject-bc.css";

const CONTENT_TABS = [
  { id: "notes", label: "Notes" },
  { id: "practice", label: "Practice" },
  { id: "labs", label: "Labs" },
];

const LANE_ORDER = ["maths", "electronics", "signals", "circuits", "control", "machines", "measure", "power", "pe"];
const LANE_NAME = {
  maths: "Maths",
  electronics: "Electronics",
  signals: "Signals",
  circuits: "Circuits",
  control: "Control",
  machines: "Machines",
  measure: "Measurement",
  power: "Power",
  pe: "Power electronics",
  comms: "Communications",
  ml: "Machine learning",
};

const { PI, sin, cos, exp, sqrt, abs, max, min, round } = Math;
const fmt = (v, d = 1) => Number(v).toFixed(d).replace(/\.0+$/, "");
const plotPath = (fn, x0 = 0, x1 = 600, n = 160) => {
  let s = "";
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * (i / n);
    s += `${i ? "L" : "M"}${x.toFixed(1)} ${fn(x).toFixed(1)}`;
  }
  return s;
};
const arrowPath = (x1, y1, x2, y2) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}M${(x2 - 14 * cos(a - 0.5)).toFixed(1)} ${(y2 - 14 * sin(a - 0.5)).toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}L${(x2 - 14 * cos(a + 0.5)).toFixed(1)} ${(y2 - 14 * sin(a + 0.5)).toFixed(1)}`;
};
const ringPath = (cx, cy, r) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}`;

const LIVE = {
  maths: {
    label: "Turn the arrow",
    box: "130 0 340 320",
    wide: false,
    f(t, p) {
      const s = 51;
      const th = p * PI;
      const v = [cos(th), sin(th)];
      const w = [2 * v[0] + v[1], v[0] + 2 * v[1]];
      const turn = (Math.acos(min(1, (v[0] * w[0] + v[1] * w[1]) / Math.hypot(...w))) * 180) / PI;
      let e = "";
      for (let i = 0; i <= 60; i++) {
        const a = (i / 30) * PI;
        const x = cos(a);
        const y = sin(a);
        e += `${i ? "L" : "M"}${(300 + s * (2 * x + y)).toFixed(1)} ${(160 - s * (x + 2 * y)).toFixed(1)}`;
      }
      return {
        fa: e,
        hi: arrowPath(300, 160, 300 + s * w[0], 160 - s * w[1]),
        ma: arrowPath(300, 160, 300 + s * v[0], 160 - s * v[1]),
        cap: turn < 1.2
          ? `They line up. The matrix only stretches this arrow, by ${fmt(Math.hypot(...w), 0)}. That is an eigenvector.`
          : `The matrix turns this arrow by ${fmt(turn, 0)}°. Find the two directions it cannot turn.`,
      };
    },
  },
  electronics: {
    label: "Turn up the input",
    box: "0 0 600 320",
    wide: true,
    f(t, p) {
      const V = 0.2 + 4.8 * p;
      const k = 27;
      const v = (x) => V * sin(x / 48 - t * 1.6);
      return {
        fa: plotPath((x) => 160 - k * v(x), 0, 600, 180),
        hi: plotPath((x) => 160 - k * max(0, v(x) - 0.7), 0, 600, 220),
        cap: V <= 0.7
          ? `${fmt(V)} V in, nothing out. A silicon diode needs about 0.7 V.`
          : `${fmt(V)} V in, ${fmt(V - 0.7)} V out. The diode keeps about 0.7 V, and the lower half never gets through.`,
      };
    },
  },
  signals: {
    label: "Add sine waves",
    box: "0 0 600 320",
    wide: true,
    f(t, p) {
      const n = 1 + round(p * 11);
      const s = (x) => {
        let y = 0;
        const a = x / 62 - t * 0.7;
        for (let i = 0; i < n; i++) y += sin((2 * i + 1) * a) / (2 * i + 1);
        return 160 - ((105 * 4) / PI) * y;
      };
      return {
        fa: plotPath((x) => 160 - 105 * (sin(x / 62 - t * 0.7) > 0 ? 1 : -1), 0, 600, 260),
        hi: plotPath(s, 0, 600, 300),
        cap: n === 1
          ? "One sine wave. Add more and watch a square appear."
          : `${n} sine waves make this shape. The small overshoot at each corner never goes away.`,
      };
    },
  },
  circuits: {
    label: "Delay the current",
    box: "0 0 600 320",
    wide: false,
    f(t, p) {
      const ph = (p * PI) / 2;
      const a = t * 1.5;
      const cx = 118;
      const cy = 160;
      const k = 1 / 46;
      return {
        fa: ringPath(cx, cy, 108),
        ma: arrowPath(cx, cy, cx + 104 * cos(a), cy - 104 * sin(a)) + plotPath((x) => 160 - 104 * sin(a - (x - 262) * k), 262, 600, 100),
        hi: arrowPath(cx, cy, cx + 72 * cos(a - ph), cy - 72 * sin(a - ph)) + plotPath((x) => 160 - 72 * sin(a - ph - (x - 262) * k), 262, 600, 100),
        cap: `The current runs ${fmt(p * 90, 0)}° behind the voltage. Power factor cos φ = ${fmt(cos(ph), 2)}.`,
      };
    },
  },
  control: {
    label: "Add damping",
    box: "0 0 600 320",
    wide: false,
    f(t, p) {
      const z = 0.08 + 0.92 * p;
      const wd = sqrt(max(0, 1 - z * z));
      const y = (s) => (z > 0.995 ? 1 - exp(-s) * (1 + s) : 1 - exp(-z * s) * (cos(wd * s) + (z / wd) * sin(wd * s)));
      const Y = (x) => 296 - 142 * y((x - 20) / 30);
      const x = 20 + ((t * 105) % 700);
      const mp = z > 0.995 ? 0 : 100 * exp((-PI * z) / wd);
      return {
        fa: "M20 296H590M20 154H590",
        hi: plotPath(Y, 20, 590, 180),
        dot: x < 590 ? [x, Y(x)] : null,
        cap: `Damping ratio ${fmt(z, 2)}. ${mp < 0.5 ? "It reaches the target without going past it." : `It shoots ${fmt(mp, 0)} % past the target before it settles.`}`,
      };
    },
  },
  machines: {
    label: "Load the motor",
    box: "130 0 340 320",
    wide: false,
    f(t, p, m) {
      const s = p * 0.2;
      m.a = (m.a || 0) - 1.3 * (1 - s) * (m.dt || 0);
      const a = -1.3 * t;
      const bars = Array.from({ length: 8 }, (_, i) => {
        const b = m.a + (i * PI) / 4;
        return `M${(300 + 60 * cos(b)).toFixed(1)} ${(160 + 60 * sin(b)).toFixed(1)}L${(300 + 84 * cos(b)).toFixed(1)} ${(160 + 84 * sin(b)).toFixed(1)}`;
      }).join("");
      return {
        fa: ringPath(300, 160, 150),
        ma: ringPath(300, 160, 92) + bars + arrowPath(300, 160, 300 + 48 * cos(m.a), 160 + 48 * sin(m.a)),
        hi: arrowPath(300 + 104 * cos(a), 160 + 104 * sin(a), 300 + 146 * cos(a), 160 + 146 * sin(a)),
        cap: s < 0.002
          ? "Slip 0. The rotor keeps up with the field, so there is no torque."
          : `Slip ${fmt(s * 100, 0)} %. With 4 poles at 50 Hz the field turns at 1500 rpm and the rotor at ${fmt(1500 * (1 - s), 0)} rpm.`,
      };
    },
  },
  measure: {
    label: "Known resistor",
    box: "95 35 410 275",
    wide: false,
    f(t, p, m) {
      const R = 40 * 9 ** p;
      const to = (52 * (R / (R + 120) - 0.5)) / 0.25;
      const dt = m.dt || 0;
      m.v = (m.v || 0) + (70 * (to - (m.n ?? to)) - 7 * (m.v || 0)) * dt;
      m.n = (m.n ?? to) + m.v * dt;
      const q = (d, r) => `${(300 + r * sin((d * PI) / 180)).toFixed(1)} ${(290 - r * cos((d * PI) / 180)).toFixed(1)}`;
      return {
        fa: `M${q(-52, 235)}A235 235 0 0 1 ${q(52, 235)}`,
        ma: [-52, -26, 0, 26, 52].map((d) => `M${q(d, 235)}L${q(d, d ? 212 : 196)}`).join(""),
        hi: `M300 290L${q(m.n, 218)}`,
        dot: [300, 290],
        cap: abs(R - 120) < 2.6
          ? "Zero. The bridge is balanced, so the unknown resistor is 120 Ω as well."
          : `Known resistor ${fmt(R, 0)} Ω. The needle is ${R > 120 ? "right" : "left"} of zero, so turn it ${R > 120 ? "down" : "up"}.`,
      };
    },
  },
  power: {
    label: "Change the load",
    box: "0 0 600 320",
    wide: true,
    f(t, p) {
      const r = 2 * p - 1;
      const L = 560;
      const s = -90 + ((t * 260) % (2 * L + 180));
      const g = (x) => exp(-((x / 34) ** 2));
      const z = (1 + r) / (1 - r);
      return {
        fa: "M10 205H560",
        hi: plotPath((x) => 205 - 88 * (g(x - s) + r * g(x - (2 * L - s))), 10, 560, 180),
        ma: "M560 170V240M560 170h26v70h-26",
        cap: abs(r) < 0.02
          ? "The load matches the line. Nothing comes back."
          : r > 0.98
            ? "Open end. The whole wave comes back."
            : r < -0.98
              ? "Shorted end. The whole wave comes back upside down."
              : `The load is ${fmt(z, z < 1 ? 2 : 1)} times the line's own impedance. ${fmt(abs(r) * 100, 0)} % comes back${r < 0 ? ", upside down" : ""}.`,
      };
    },
  },
  pe: {
    label: "Delay the firing",
    box: "0 0 600 320",
    wide: true,
    f(t, p) {
      const a = p * PI;
      const th = (x) => (((x / 58 + t * 0.55) % PI) + PI) % PI;
      const av = (1 + cos(a)) / PI;
      return {
        fa: plotPath((x) => 285 - 250 * sin(th(x)), 0, 600, 220) + "M0 285H600",
        ma: plotPath((x) => 285 - 250 * (th(x) >= a ? sin(th(x)) : 0), 0, 600, 260),
        hi: `M0 ${(285 - 250 * av).toFixed(1)}H600`,
        cap: `Fire at ${fmt(p * 180, 0)}°. The average output is ${fmt((1 + cos(a)) * 50, 0)} % of full, for a resistive load.`,
      };
    },
  },
};

function SubjectLiveToy({ lane }) {
  const key = LIVE[lane] ? lane : "circuits";
  const spec = LIVE[key];
  const [hand, setHand] = useState(null);
  const svgRef = useRef(null);
  const inputRef = useRef(null);
  const outRef = useRef(null);
  const memRef = useRef({});
  const handRef = useRef(null);
  handRef.current = hand;

  useEffect(() => {
    memRef.current = {};
    let raf = 0;
    let time = 1.3;
    let last = 0;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const step = (now) => {
      const dt = last ? Math.min(0.04, (now - last) / 1000) : 0.016;
      last = now;
      if (!calm) time += dt;
      memRef.current.dt = dt;
      const p = handRef.current ?? (0.5 + 0.36 * sin(time * 0.42 + LANE_ORDER.indexOf(key) * 0.9));
      const r = spec.f(time, p, memRef.current);
      const svg = svgRef.current;
      if (svg) {
        const [fa, ma, hi, dot] = svg.children;
        fa?.setAttribute("d", r.fa || "");
        ma?.setAttribute("d", r.ma || "");
        hi?.setAttribute("d", r.hi || "");
        if (dot) {
          if (r.dot) {
            dot.setAttribute("cx", r.dot[0]);
            dot.setAttribute("cy", r.dot[1]);
            dot.style.display = "";
          } else {
            dot.style.display = "none";
          }
        }
      }
      if (outRef.current && outRef.current.textContent !== r.cap) outRef.current.textContent = r.cap;
      if (inputRef.current && handRef.current == null) inputRef.current.value = String(p);
      if (!calm) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key, spec]);

  function dragSvg(e) {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHand(p);
    if (inputRef.current) inputRef.current.value = String(p);
  }

  return (
    <div className="bc-subj-toy">
      <svg
        ref={svgRef}
        viewBox={spec.box}
        data-wide={spec.wide ? "1" : "0"}
        preserveAspectRatio={spec.wide ? "none" : undefined}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          dragSvg(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons & 1) dragSvg(e);
        }}
      >
        <path className="fa" />
        <path className="ma" />
        <path className="hi" />
        <circle r="15" />
      </svg>
      <label>
        <span>{spec.label}</span>
        <input
          ref={inputRef}
          type="range"
          min="0"
          max="1"
          step="0.005"
          defaultValue="0.5"
          onInput={(e) => setHand(Number(e.currentTarget.value))}
          onChange={(e) => setHand(Number(e.currentTarget.value))}
        />
      </label>
      <output ref={outRef} aria-live="off" />
    </div>
  );
}

function TileArt({ idx, kind }) {
  const motifs = [
    <path key="0" d="M4 34h12l8-20 8 30 8-20 8 10h20" />,
    <><circle key="1a" cx="24" cy="25" r="14" /><circle key="1b" cx="44" cy="25" r="14" /></>,
    <><path key="2a" d="M8 38V12h54" /><path key="2b" d="M8 38C18 14 28 24 40 20s18-2 22-4" /></>,
    <><path key="3a" d="M6 26h14l4-10 6 20 6-20 6 20 4-10h20" /></>,
    <><rect key="4a" x="12" y="14" width="48" height="22" /><path key="4b" d="M22 25h28M36 14v22" /></>,
  ];
  return (
    <svg viewBox="0 0 72 50" aria-hidden="true">
      {motifs[idx % motifs.length]}
    </svg>
  );
}

/** SDSLabs' StudyPortal (IIT Roorkee) files material under the same course codes. */
function studyPortalUrl(code) {
  return /^[A-Z]{3}-\d{3}$/.test(code || "") ? `https://studyportal.sdslabs.co/files/${code}` : null;
}

function syncEmbeddedTheme(event) {
  event.currentTarget.contentWindow?.postMessage(
    { type: "arc-theme", theme: document.documentElement.dataset.theme || "light" },
    "*",
  );
}

export function SubjectPage({ subjectId, onBack, onNavigate }) {
  const { data, error, loading, reload } = useCurriculum();
  const { reload: reloadAchievements } = useAchievements();
  const [topicId, setTopicId] = useState(null);
  const [tab, setTab] = useState("notes");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [labModal, setLabModal] = useState(null);
  const [resourceModal, setResourceModal] = useState(null);
  const [selectedNotesUrl, setSelectedNotesUrl] = useState("");
  const [showMaterial, setShowMaterial] = useState(false);

  const subject = useMemo(() => {
    if (!data) return null;
    for (const sem of data.semesters || []) {
      const hit = (sem.subjects || []).find((s) => s.id === subjectId);
      if (hit) return { ...hit, semester: sem.n };
    }
    return null;
  }, [data, subjectId]);

  const layoutRef = useRef(null);
  const navSplit = useResizable({
    key: "learn.nav",
    cssVar: "--learn-nav-w",
    axis: "x",
    defaultPx: 280,
    minPx: 200,
    maxPx: 520,
    side: "start",
    containerRef: layoutRef,
    minOtherPx: 420,
    enabled: Boolean(showMaterial && subject?.topics?.length),
  });

  useEffect(() => {
    if (subject?.topics?.length && !topicId) setTopicId(subject.topics[0].id);
  }, [subject, topicId]);

  useEffect(() => {
    if (!subject) return;
    const notes = (subject.notes || []).filter((n) => n.kind === "notes" && n.available);
    if (!notes.length && tab === "notes") setTab("practice");
  }, [subject, tab]);

  const topic = (subject?.topics || []).find((t) => t.id === topicId) || null;
  const notesFiles = (subject?.notes || []).filter((n) => n.kind === "notes" && n.available);
  const notesFile = notesFiles.find((n) => n.url === selectedNotesUrl) || notesFiles[0];
  const practiceFiles = (subject?.notes || []).filter((n) => n.kind === "practice" && n.available);
  const originalLabs = (subject?.notes || []).filter((n) => n.kind === "lab" && n.available);
  const hasMaterial = Boolean(notesFiles.length || practiceFiles.length || originalLabs.length || subject?.topics?.some((t) => t.recipes?.length || t.labs?.length));
  const iframeSrc = notesFile?.url || "";

  const { index: revIndex } = useRevisionGraph();
  const { forms } = useForms();

  const laneKey = bcSubject(subject?.pack || subject?.title);
  useEffect(useStageTopBar(laneKey), [laneKey]);

  const mapTopics = useMemo(() => {
    if (!revIndex?.topics || !subject) return [];
    const byId = revIndex.topics.filter((t) => t.course === subject.id || t.courses?.includes?.(subject.id));
    if (byId.length) return byId;
    return revIndex.topics.filter((t) => bcSubject(t.lane) === laneKey).slice(0, 12);
  }, [revIndex, subject, laneKey]);

  const buildsOnLanes = useMemo(() => {
    if (!revIndex?.edges || !revIndex?.topics || !mapTopics.length) return [];
    const tMap = new Map(revIndex.topics.map((t) => [t.id, t]));
    const own = new Set(mapTopics.map((t) => t.id));
    const found = new Set();
    for (const e of revIndex.edges) {
      if (own.has(e.to)) {
        const src = tMap.get(e.from);
        const l = src ? bcSubject(src.lane) : null;
        if (l && l !== laneKey && LANE_NAME[l]) found.add(l);
      }
    }
    return LANE_ORDER.filter((l) => found.has(l));
  }, [revIndex, mapTopics, laneKey]);

  async function toggleDone(t, done) {
    try {
      await postProgress({ topic: t.id, done });
      reload();
      await reloadAchievements();
    } catch {
      setToast("Could not save progress");
      setTimeout(() => setToast(""), 3000);
    }
  }

  async function onTry(recipeId) {
    setBusy(true);
    try {
      const r = await tryRecipe(recipeId);
      await reloadAchievements();
      onNavigate({ view: "problems", runId: r.run_id });
    } catch {
      setToast("Sample run failed (recipe may not be ready yet)");
      setTimeout(() => setToast(""), 3000);
    } finally {
      setBusy(false);
    }
  }

  async function openLab(labId) {
    try {
      await postProgress({ lab: labId });
      await reloadAchievements();
    } catch {
      /* ignore */
    }
    onNavigate({ view: "studio", tab: "labs", lab: labId });
  }

  if (loading) {
    return (
      <div className="bc-subj" data-lane="circuits" role="status" aria-busy="true" aria-label="Loading subject">
        <div className="bc-subj-hero">
          <div className="bc-subj-say">
            <p className="bc-subj-eyebrow">Loading…</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !subject) {
    return (
      <div className="bc-subj" data-lane="circuits">
        <div className="bc-subj-say" style={{ maxWidth: 680 }}>
          <div className="bc-subj-crumbs">
            <button type="button" onClick={onBack}>All subjects</button>
          </div>
          {error ? (
            <MascotState kind="error" title="This course did not load" actionLabel="Try again" onAction={reload} />
          ) : (
            <MascotState kind="error" title="There is no such course" actionLabel="Back" onAction={onBack} />
          )}
        </div>
      </div>
    );
  }

  const courseLessons = lessonsForCourse(subject.code);
  const tileItems = [
    ...courseLessons.map((l) => ({
      id: `lesson:${l.id}`,
      title: l.title,
      sub: `${l.minutes || 5} min lesson`,
      kind: "lesson",
      onClick: () => onNavigate?.({ view: "learn", tab: "explore", lesson: l.id }),
    })),
    ...mapTopics.map((t) => ({
      id: `topic:${t.id}`,
      title: t.title,
      sub: t.idea || "",
      kind: "topic",
      onClick: () => onNavigate?.({ view: "learn", tab: "revision", focus: t.id }),
    })),
  ];
  const cols = tileItems.length > 7 ? Math.ceil(tileItems.length / 2) : Math.max(1, tileItems.length);
  const labIds = topic?.labs?.length
    ? topic.labs
    : [...new Set((subject.topics || []).flatMap((t) => t.labs || []))];

  return (
    <div className="bc-subj" data-lane={laneKey}>
      <section className="bc-subj-hero">
        <div className="bc-subj-say">
          <div className="bc-subj-crumbs">
            <button type="button" onClick={onBack}>All subjects</button>
            <button type="button" onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>Revision map</button>
          </div>
          <p className="bc-subj-eyebrow">
            Semester {subject.semester}{subject.code ? ` · ${subject.code}` : ""}
          </p>
          <h1>{subject.title}</h1>
          {buildsOnLanes.length ? (
            <>
              <p className="bc-subj-builds-label">Builds on</p>
              <div className="bc-subj-chips">
                {buildsOnLanes.map((l) => (
                  <button
                    key={l}
                    type="button"
                    className="bc-subj-chip"
                    data-lane={l}
                    onClick={() => onNavigate?.({ view: "learn", tab: "revision", focus: `lane:${l}` })}
                  >
                    {LANE_NAME[l]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="bc-subj-builds-label">Needs nothing earlier. You can start here.</p>
          )}
          <div className="bc-subj-actions">
            {hasMaterial ? (
              <button
                type="button"
                className="bc-subj-pill"
                onClick={() => setShowMaterial((v) => !v)}
              >
                {showMaterial ? "Hide course notes" : notesFile ? "Open course notes" : "Practice & labs"}
              </button>
            ) : null}
            {mapTopics.some((t) => t.formulas?.length) ? (
              <button type="button" className="bc-subj-textlink" onClick={() => onNavigate?.({ view: "learn", tab: "formulas", focus: subject.id })}>
                Formula sheet
              </button>
            ) : null}
            {forms && enough(kindsFor(forms, mapTopics, subject.id)) ? (
              <button type="button" className="bc-subj-textlink" onClick={() => onNavigate?.({ view: "learn", tab: "paper", focus: `${subject.id}:${newNumber()}` })}>
                Practice paper
              </button>
            ) : null}
            {studyPortalUrl(subject.code) ? (
              <a href={studyPortalUrl(subject.code)} target="_blank" rel="noreferrer">
                StudyPortal
              </a>
            ) : null}
          </div>
        </div>
        <SubjectLiveToy lane={laneKey} />
      </section>

      {tileItems.length ? (
        <div className="bc-subj-tiles" style={{ "--n": Math.min(6, cols) }} aria-label="Topics and lessons">
          {tileItems.map((item, idx) => (
            <button key={item.id} type="button" className="bc-subj-tile" onClick={item.onClick}>
              {idx === 0 ? <span className="bc-subj-tag">Next</span> : null}
              <TileArt idx={idx} kind={item.kind} />
              <span>
                {item.title}
                {item.sub ? <small>{item.sub}</small> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {hasMaterial && showMaterial ? (
        <section className="bc-subj-material" aria-label="Course material">
          <div ref={layoutRef} className={subject.topics?.length ? "learn-subject-layout" : "learn-subject-layout is-single"}>
            {subject.topics?.length ? (
              <aside className="learn-outline" aria-label="Topics">
                <ol>
                  {(subject.topics || []).map((t) => (
                    <li key={t.id} className={t.id === topicId ? "is-active" : undefined}>
                      <div className="learn-topic-row">
                        <label className="learn-topic-check">
                          <input
                            type="checkbox"
                            checked={!!t.done}
                            onChange={(e) => toggleDone(t, e.target.checked)}
                          />
                          <span className="visually-hidden">Done</span>
                        </label>
                        <button type="button" className="learn-outline-topic" onClick={() => setTopicId(t.id)}>
                          {t.title}
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              </aside>
            ) : null}

            <div className="learn-subject-main">
              <div className="tabs" role="tablist">
                {CONTENT_TABS.map((t) => {
                  if (t.id === "notes" && !notesFile) return null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === t.id}
                      className={tab === t.id ? "tab is-active" : "tab"}
                      onClick={() => setTab(t.id)}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {tab === "notes" && notesFile ? (
                <>
                  {notesFiles.length > 1 ? (
                    <label className="learn-resource-picker">
                      <span>Study material</span>
                      <select
                        value={notesFile.url}
                        onChange={(event) => setSelectedNotesUrl(event.target.value)}
                      >
                        {notesFiles.map((file) => (
                          <option key={file.url} value={file.url}>{file.label}</option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <iframe
                    className="learn-notes-frame"
                    title={`${subject.code || subject.title}: ${notesFile.label}`}
                    sandbox="allow-scripts"
                    src={iframeSrc}
                    onLoad={syncEmbeddedTheme}
                  />
                </>
              ) : null}

              {tab === "practice" ? (
                <div className="learn-practice">
                  {practiceFiles.length ? (
                    <section className="learn-resource-list" aria-label="Course practice materials">
                      <h2>Course materials</h2>
                      {practiceFiles.map((file) => (
                        <button key={file.url} type="button" className="button-secondary" onClick={() => setResourceModal(file)}>
                          {file.label}
                        </button>
                      ))}
                    </section>
                  ) : null}
                  {!topic?.recipes?.length ? (
                    practiceFiles.length ? null : <p className="hint">No Arc recipe for this topic yet.</p>
                  ) : (
                    <ul className="learn-recipe-list">
                      {topic.recipes.map((r) => (
                        <li key={r.id}>
                          <div>
                            <strong>{r.title}</strong>
                            {subject.pack ? <span className="tag copper">{subject.pack}</span> : null}
                          </div>
                          <div className="learn-recipe-actions">
                            <button type="button" className="button-primary" disabled={busy} onClick={() => onTry(r.id)}>
                              Try sample
                            </button>
                            <button type="button" className="button-secondary" onClick={() => onNavigate({ view: "home" })}>
                              Ask your own
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {tab === "labs" ? (
                <div className="learn-labs">
                  {!labIds.length && !originalLabs.length ? (
                    <p className="hint">No labs linked for this subject.</p>
                  ) : null}
                  <div className="learn-lab-grid">
                    {labIds.map((lab) => (
                      <button key={lab} type="button" className="learn-lab-card" onClick={() => openLab(lab)}>
                        <strong>{lab}</strong>
                        <span className="hint">Open in Studio</span>
                      </button>
                    ))}
                  </div>
                  {originalLabs.map((lab) => (
                    <button key={lab.url} type="button" className="button-secondary" onClick={() => setLabModal(lab)}>
                      Open original lab
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <Splitter
              resizable={navSplit}
              label="Resize topics column"
              media="(min-width: 901px)"
              frameStyle={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "var(--learn-nav-w, 280px)" }}
            />
          </div>
        </section>
      ) : null}

      {toast ? <div className="learn-toast" role="status">{toast}</div> : null}

      {labModal ? (
        <div className="learn-modal" role="dialog" aria-modal="true">
          <div className="learn-modal-panel">
            <header>
              <strong>{labModal.label}</strong>
              <button type="button" className="button-secondary" onClick={() => setLabModal(null)}>Close</button>
            </header>
            <iframe title={labModal.label} sandbox="allow-scripts" src={labModal.url} className="learn-notes-frame" onLoad={syncEmbeddedTheme} />
          </div>
        </div>
      ) : null}
      {resourceModal ? (
        <div className="learn-modal" role="dialog" aria-modal="true" aria-label={resourceModal.label}>
          <div className="learn-modal-panel">
            <header>
              <strong>{resourceModal.label}</strong>
              <button type="button" className="button-secondary" onClick={() => setResourceModal(null)}>Close</button>
            </header>
            <iframe title={resourceModal.label} sandbox="allow-scripts" src={resourceModal.url} className="learn-notes-frame" onLoad={syncEmbeddedTheme} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
