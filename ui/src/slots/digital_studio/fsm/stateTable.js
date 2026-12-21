import { allTokens } from "../utils.js";

/** Textbook present-state table built straight from the diagram (no server round trip). */
export function buildStateTable(diagram) {
  const states = diagram?.fsm?.states || [];
  const transitions = diagram?.fsm?.transitions || [];
  const mealy = diagram?.meta?.machine_type === "mealy";
  const inputs = diagram?.inputs?.length ? diagram.inputs : ["x"];
  const tokens = allTokens(inputs.length);
  const rows = states.map((s) => ({
    id: s.id,
    label: s.label || s.id,
    initial: !!s.initial,
    output: s.output,
    cells: tokens.map((tk) => {
      const t = transitions.find((x) => x.from === s.id && String(x.input) === tk);
      return t ? { next: t.to, output: t.output, tid: t.id } : null;
    }),
  }));
  const header = (tk) => `${inputs.join("")}=${tk}`;
  return { mealy, inputs, tokens, rows, header };
}
