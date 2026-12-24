import { useMemo } from "react";
import { Position } from "@xyflow/react";
import { MessageSquare } from "lucide-react";
import { InPort, OutPort } from "./ports.jsx";
import { blockTex, blockView, isWide } from "./blockExpr.js";
import { Tex, canRender } from "./Tex.jsx";

function badge(data) {
  if (!data?.flashAuthor) return null;
  return <span className={`studio-author-badge is-${data.flashAuthor}`}>{data.flashAuthor}</span>;
}

function errs(data) {
  const issues = data?.issues || [];
  if (!issues.length) return null;
  return (
    <ul className="studio-block-errors" role="alert">
      {issues.map((e) => (
        <li key={e.code}>{e.message}</li>
      ))}
    </ul>
  );
}

function pinNote(data) {
  const note = (data?.notes || []).find((n) => n.block_id === data.blockId);
  if (!note) return null;
  return (
    <span className="studio-note-pin" title={note.text} aria-label="Note">
      <MessageSquare size={12} strokeWidth={1.5} aria-hidden />
    </span>
  );
}

function shell(cls, selected, data, children, ports, tip = undefined) {
  return (
    <div
      className={`studio-block ${cls}${selected ? " is-selected" : ""}${data?.highlight ? " is-highlight" : ""}`}
      style={{ zIndex: 2 }}
      title={tip}
    >
      {badge(data)}
      {pinNote(data)}
      {ports}
      <div className="studio-block-body">{children}</div>
      {errs(data)}
    </div>
  );
}

const STEP_GLYPH_BIG = (
  <svg className="studio-block-glyph studio-glyph-big" width="22" height="22" viewBox="0 0 14 14" aria-hidden>
    <path d="M1.5 11.5H6.5V3H12.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
  </svg>
);
const SCOPE_GLYPH_BIG = (
  <svg className="studio-block-glyph studio-glyph-big" width="34" height="28" viewBox="0 0 16 14" aria-hidden>
    <rect x="1" y="1.5" width="14" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="0.9" />
    <path d="M3.5 9.5L6 5.5L8.5 8.5L10.5 4.5L12.5 7" fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round" />
  </svg>
);

export function SumNode({ data, selected }) {
  // Position n is the sign of input n, as the server reads it.
  const raw = String(data?.params?.signs || "+-");
  const [first = "+", second = "-"] = raw === "trap_plus_plus" ? "++" : raw.replace(/[^+-]/g, "");
  const shown = (sign) => (sign === "-" ? "−" : "+");
  return shell(
    "studio-sum",
    selected,
    data,
    <span className="studio-sum-circle" aria-hidden>
      <span className="studio-sum-icon">Σ</span>
    </span>,
    <>
      <div className="studio-port-col studio-port-col-left">
        <InPort id="in1" sign={shown(first)} />
      </div>
      <div className="studio-port-col studio-port-col-bottom">
        <InPort id="feedback" position={Position.Bottom} sign={shown(second)} />
      </div>
      <OutPort id="out" />
    </>,
  );
}

// One body for every block that has a transfer function or parameters: typeset maths, or the
// plain stacked fraction / lines if KaTeX cannot parse the source.
function ExprBody({ view, tex }) {
  const fracTex = tex?.frac ? `\\dfrac{${tex.frac.num}}{${tex.frac.den}}` : null;
  const expoTex = tex?.expo ? `e^{${tex.expo}}` : null;
  const lineTex = tex?.lines;
  const long = (t) => String(t).length > 9;
  return (
    <>
      {view.frac ? (
        fracTex && canRender(fracTex) ? (
          <div className="tf-frac is-tex">
            <Tex tex={fracTex} plain={`${view.frac.num} / ${view.frac.den}`} />
          </div>
        ) : (
          <div className="tf-frac">
            <span className={`tf-num${long(view.frac.num) ? " is-long" : ""}`}>{view.frac.num}</span>
            <span className="tf-line" />
            <span className={`tf-den${long(view.frac.den) ? " is-long" : ""}`}>{view.frac.den}</span>
          </div>
        )
      ) : null}
      {view.expo ? (
        expoTex && canRender(expoTex) ? (
          <div className="tf-frac is-tex is-expo">
            <Tex tex={expoTex} plain={`e^(${view.expo})`} />
          </div>
        ) : (
          <span className="tf-exp">
            e<sup>{view.expo}</sup>
          </span>
        )
      ) : null}
      {view.lines?.length
        ? view.lines.map((l, i) =>
            lineTex?.[i] && canRender(lineTex[i]) ? (
              <span key={l} className="studio-param-line is-tex">
                <Tex tex={lineTex[i]} plain={l} />
              </span>
            ) : (
              <span key={l} className="studio-param-line">
                {l}
              </span>
            ),
          )
        : null}
    </>
  );
}

function viewOf(data) {
  return blockView(data?.blockType, data?.params, data?.rawLabel);
}

function exprBlock(cls, selected, data, ports, glyph = null, lead = null) {
  const view = viewOf(data);
  const tex = useMemo(() => blockTex(data?.blockType, data?.params), [data?.blockType, data?.params]);
  return shell(
    isWide(view) ? `${cls} is-wide` : cls,
    selected,
    data,
    <>
      <span className="studio-block-kind">
        {glyph}
        {view.title}
      </span>
      <div className="studio-block-math">
        {lead ? (
          <span className="studio-glyph-row">
            {lead}
            <ExprBody view={view} tex={tex} />
          </span>
        ) : (
          <ExprBody view={view} tex={tex} />
        )}
      </div>
    </>,
    ports,
    `${view.title}: ${view.tip}`,
  );
}

export function GainNode({ data, selected }) {
  return exprBlock(
    "studio-gain",
    selected,
    data,
    <>
      <InPort id="in" />
      <OutPort id="out" />
    </>,
  );
}

export function TfNode({ data, selected }) {
  return exprBlock(
    "studio-tf",
    selected,
    data,
    <>
      <InPort id="in" />
      <OutPort id="out" />
    </>,
  );
}

export function PidNode({ data, selected }) {
  const p = data?.params || {};
  return shell(
    "studio-pid",
    selected,
    data,
    <>
      <span className="studio-block-kind">PID</span>
      <div className="studio-block-math">
        <span className="studio-pid-line">
          <span className="studio-pid-k">Kp</span> {p.kp ?? 0}
          <span className="studio-pid-sep" aria-hidden>
            {" · "}
          </span>
          <span className="studio-pid-k">Ki</span> {p.ki ?? 0}
          <span className="studio-pid-sep" aria-hidden>
            {" · "}
          </span>
          <span className="studio-pid-k">Kd</span> {p.kd ?? 0}
        </span>
      </div>
    </>,
    <>
      <InPort id="in" />
      <OutPort id="out" />
    </>,
  );
}

export function SourceNode({ data, selected }) {
  return exprBlock("studio-source", selected, data, <OutPort id="out" />, null, data?.blockType === "step" ? STEP_GLYPH_BIG : null);
}

export function ScopeNode({ data, selected }) {
  return shell(
    "studio-scope",
    selected,
    data,
    <>
      <span className="studio-block-kind">Scope</span>
      <div className="studio-block-math">{SCOPE_GLYPH_BIG}</div>
    </>,
    <InPort id="in" />,
  );
}

export function PlantNode({ data, selected }) {
  return exprBlock(
    "studio-plant",
    selected,
    data,
    <>
      <InPort id="in" />
      <OutPort id="out" />
      <OutPort id="tap" tap />
    </>,
  );
}

export function GenericNode({ data, selected }) {
  return exprBlock(
    "studio-generic",
    selected,
    data,
    <>
      <InPort id="in" />
      <OutPort id="out" />
    </>,
  );
}

export function nodeForType(type) {
  if (type === "sum") return "sum";
  if (type === "gain") return "gain";
  if (type === "transfer_function") return "tf";
  if (type === "pid") return "pid";
  if (type === "step" || type === "ramp" || type === "sine") return "source";
  if (type === "scope") return "scope";
  if (type.startsWith("plant_")) return "plant";
  return "generic";
}

export const studioNodeTypes = {
  sum: SumNode,
  gain: GainNode,
  tf: TfNode,
  pid: PidNode,
  source: SourceNode,
  scope: ScopeNode,
  plant: PlantNode,
  generic: GenericNode,
};
