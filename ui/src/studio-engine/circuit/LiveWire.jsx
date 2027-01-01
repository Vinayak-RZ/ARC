import { memo } from "react";
import { BaseEdge, getSmoothStepPath } from "@xyflow/react";
import { GAP } from "./live.js";
import { useDots, useLive } from "./liveStore.js";

/** A wire, with dots that move as its current does. The wires at one voltage light up together when one is touched. */
export const LiveWire = memo(function LiveWire({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, interactionWidth }) {
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 0, offset: 0 });
  const dots = useDots("wires", id);
  const lit = useLive((s) => {
    if (!s.touched) return false;
    const mine = s.answer?.wires[id]?.net;
    return s.touched.id === id || (mine !== undefined && mine === s.answer?.wires[s.touched.id]?.net);
  });
  return (
    <>
      {lit ? <path className="lw-lit" d={path} /> : null}
      <BaseEdge id={id} path={path} style={style} interactionWidth={interactionWidth} />
      {dots === null ? null : <path className="lw-dots" d={path} strokeDasharray={`0.1 ${GAP - 0.1}`} strokeDashoffset={-dots} />}
    </>
  );
});

export const LIVE_EDGES = { step: LiveWire };
