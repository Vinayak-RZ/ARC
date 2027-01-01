import { useEffect, useRef, useState } from "react";
import { StudioStage } from "./StudioStage.jsx";
import "./textbook-page.css";

// Every studio page has these parts, with these names, in this order (design-system/PATTERNS.md, "Textbook studio").
const SECTIONS = [
  ["picture", "Picture"],
  ["numbers", "Numbers"],
  ["setup", "Set up"],
  ["graphs", "Graphs"],
  ["working", "Working"],
  ["notes", "Notes"],
];

const coarse = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
/** Scroll a sideways row so that one of its buttons is in sight. */
const showIn = (row, el) => row.scrollTo?.({ left: el.offsetLeft - row.offsetLeft - 24 });

/** For a React Flow canvas on this page: the wheel and a one-finger swipe scroll the page, pinch and the buttons zoom. */
export const FLOW_IN_PAGE = { zoomOnScroll: false, preventScrolling: false, panOnDrag: !coarse };

/**
 * A studio as one page you read from top to bottom. The coloured top holds the name and the switches (`header`),
 * `children` is one TextbookBody. A new `resetKey` starts again at the top.
 */
export function TextbookPage({ subject, title, header, resetKey, className = "", children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.scrollTo?.(0, 0);
    // On a phone the switches scroll sideways: keep the chosen one in sight.
    for (const on of ref.current?.querySelectorAll(".tb-pills .is-pressed") || []) showIn(on.parentElement, on);
  }, [resetKey]);
  return (
    <section ref={ref} className={`tb-page ${className}`} {...rest}>
      <StudioStage subject={subject} title={title}>
        {header}
      </StudioStage>
      {children}
    </section>
  );
}

/**
 * say: one plain sentence on what is happening now. keys: two to four numbers that stay in sight, [{ name, value, tone }].
 * tools: small controls beside a section's heading, by section id. The six sections are nodes; leave one out and it is not listed.
 */
export function TextbookBody({ say, keys = [], tools = {}, ...sections }) {
  const bodyRef = useRef(null);
  const [here, setHere] = useState("picture");
  const [pinned, setPinned] = useState(false);
  const shown = SECTIONS.filter(([id]) => sections[id]);

  useEffect(() => {
    const body = bodyRef.current;
    const page = body?.closest(".tb-page");
    if (!page) return undefined;
    const read = () => {
      const top = page.getBoundingClientRect().top;
      const all = [...body.querySelectorAll(":scope > .tb-sec")];
      // Set up sits beside the picture on a wide page, so it counts only when it has a row of its own.
      const own = all.filter((s) => s.dataset.sec !== "setup" || s.offsetLeft === all[0].offsetLeft);
      const atEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 2;
      const now = atEnd ? own.at(-1) : own.filter((s) => s.getBoundingClientRect().top <= top + 130).at(-1) || own[0];
      if (now) setHere(now.dataset.sec);
      setPinned(all[0].getBoundingClientRect().bottom < top + 60);
    };
    read();
    page.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      page.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  useEffect(() => {
    const on = bodyRef.current.querySelector(".tb-index [aria-current]");
    if (on) showIn(on.parentElement, on);
  }, [here]);

  const go = (id) => {
    const el = bodyRef.current.querySelector(`:scope > [data-sec="${id}"]`);
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  };

  return (
    <>
      <p className="tb-say" role="status" data-testid="say">
        {say}
      </p>
      <div className={`tb-strip${pinned ? " is-on" : ""}`} aria-hidden="true">
        <div>
          {keys.map((k) => (
            <span key={k.name}>
              {k.name} <b className={k.tone ? `is-${k.tone}` : undefined}>{k.value}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="tb-body" ref={bodyRef}>
        <nav className="tb-index" aria-label="On this page">
          {shown.map(([id, label]) => (
            <button key={id} type="button" aria-current={here === id ? "location" : undefined} onClick={() => go(id)}>
              {label}
            </button>
          ))}
        </nav>
        {shown.map(([id, label]) => (
          <section key={id} className="tb-sec" data-sec={id} aria-labelledby={`tb-${id}`} tabIndex={-1}>
            <div className="tb-head">
              <h2 id={`tb-${id}`}>{label}</h2>
              {tools[id]}
            </div>
            {sections[id]}
          </section>
        ))}
      </div>
    </>
  );
}

/** A named part inside a section. */
export function TextbookPart({ title, tools, children, ...rest }) {
  return (
    <section className="tb-part" aria-label={title} {...rest}>
      <div className="tb-head">
        <h3>{title}</h3>
        {tools}
      </div>
      {children}
    </section>
  );
}

/**
 * Every number with what it means and whether a second method agreed.
 * rows: [{ name, value, means, check, tone: "ok" | "bad", testId }]. To compare things, give `columns` and `values` in place of `value`.
 */
export function NumbersTable({ rows, columns = ["Value"], ...rest }) {
  const checked = rows.some((r) => r.check);
  return (
    <table className="tb-nums" {...rest}>
      <thead>
        <tr>
          <th scope="col">Name</th>
          {columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
          <th scope="col">What it means</th>
          {checked ? <th scope="col">Check</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} data-testid={r.testId}>
            <th scope="row">{r.name}</th>
            {(r.values || [r]).map((v, k) => (
              <td key={k} className={`tb-v${v.tone ? ` is-${v.tone}` : ""}`} data-col={columns.length > 1 ? columns[k] : undefined} data-testid={r.values ? v.testId : undefined}>
                {typeof v.value === "string" && v.value.length < 12 ? v.value.replace(/ /g, "\u00a0") : v.value /* keep the unit with its number */}
              </td>
            ))}
            <td className="tb-m">{r.means}</td>
            {checked ? <td className={`tb-check is-${String(r.check || "none").toLowerCase()}`}>{r.check}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What was changed in this session, newest first. `labels` turns a saved op name into plain words. */
export function EditHistory({ log = [], labels = {} }) {
  const last = log.slice(-12).reverse();
  if (!last.length) return <p>No changes yet.</p>;
  return (
    <ol className="tb-history" data-testid="edit-history">
      {last.map((o) => (
        <li key={o.id}>
          <time dateTime={new Date(o.ts_ms).toISOString()}>{new Date(o.ts_ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>{" "}
          {o.op === "create" ? "Opened" : `${o.author === "agent" ? "Agent" : "You"}: ${labels[o.op] || String(o.op).replace(/_/g, " ")}`}
        </li>
      ))}
    </ol>
  );
}
