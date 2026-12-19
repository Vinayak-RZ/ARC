import { Position } from "@xyflow/react";
import { MessageSquare } from "lucide-react";
import { InPort, OutPort } from "./ports.jsx";
import { blockView, isWide } from "./blockExpr.js";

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

function shell(cls, selected, data, children, ports, caption = null, tip = undefined) {
  return (
    <div
      className={`studio-block ${cls}${selected ? " is-selected" : ""}${data?.highlight ? " is-highlight" : ""}`}
      style={{ zIndex: 2 }}
      title={tip}
    >
      {caption ? <span className="studio-block-caption">{caption}</span> : null}
      {badge(data)}
      {pinNote(data)}
      {ports}
      <div className="studio-block-body">{children}</div>
      {errs(data)}
    </div>
  );
}

export function SumNode({ data, selected }) {
  const signs = String(data?.params?.signs || "+-");
  const neg = signs.includes("-");
  return shell(
    "studio-sum",
    selected,
    data,
    <>
      <span className="studio-sum-icon" aria-hidden>
        Σ
      </span>
      <span className="studio-sum-sign studio-sum-sign-plus" aria-hidden>
        +
      </span>
      <span className="studio-sum-sign studio-sum-sign-minus" aria-hidden>
        {neg ? "−" : "+"}
      </span>
    </>,
    <>
      <div className="studio-port-col studio-port-col-left">
        <InPort id="in1" />
      </div>
      <div className="studio-port-col studio-port-col-bottom">
        <InPort id="feedback" position={Position.Bottom} />
      </div>
      <OutPort id="out" />
    </>,
  );
}

// One body for every block that has a transfer function or parameters: stacked fraction, or lines.
function ExprBody({ view }) {
  const long = (t) => String(t).length > 9;
  return (
    <>
      {view.frac ? (
        <div className="tf-frac">
          <span className={`tf-num${long(view.frac.num) ? " is-long" : ""}`}>{view.frac.num}</span>
          <span className="tf-line" />
          <span className={`tf-den${long(view.frac.den) ? " is-long" : ""}`}>{view.frac.den}</span>
        </div>
      ) : null}
      {view.expo ? (
        <span className="tf-exp">
          e<sup>{view.expo}</sup>
        </span>
      ) : null}
      {view.lines?.length ? (
        <>
          {view.lines.map((l) => (
            <span key={l} className="studio-param-line">
              {l}
            </span>
          ))}
        </>
      ) : null}
    </>
  );
}

function viewOf(data) {
  return blockView(data?.blockType, data?.params, data?.rawLabel);
}

function exprBlock(cls, selected, data, ports) {
  const view = viewOf(data);
  const framed = Boolean(view.frac || view.expo);
  return shell(
    isWide(view) ? `${cls} is-wide` : cls,
    selected,
    data,
    <>
      {framed ? null : <span className="studio-block-kind">{view.title}</span>}
      <ExprBody view={view} />
    </>,
    ports,
    framed ? view.title : null,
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
      <span className="studio-pid-line">
        Kp {p.kp ?? 0} · Ki {p.ki ?? 0} · Kd {p.kd ?? 0}
      </span>
    </>,
    <>
      <InPort id="in" />
      <OutPort id="out" />
    </>,
  );
}

export function SourceNode({ data, selected }) {
  return exprBlock("studio-source", selected, data, <OutPort id="out" />);
}

export function ScopeNode({ data, selected }) {
  return shell(
    "studio-scope",
    selected,
    data,
    <>
      <span className="scope-glyph" aria-hidden>
        ◔
      </span>
      <span className="scope-title">Scope</span>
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
