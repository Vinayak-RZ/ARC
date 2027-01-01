import { useEffect, useMemo, useRef, useState } from "react";
import { fromFlow } from "../../slots/canvas/graph.js";
import { electricalSignature } from "./dockState.js";
import { plainReason, readAnswer, secondWay } from "./live.js";
import { isLamp } from "./LivePart.jsx";
import { showAnswer, useLiveClock } from "./liveStore.js";

const KEPT = 40; // answers kept, so that going back to a value is instant

/**
 * Keeps the picture in step with the simulator. Every change to the circuit is run without being asked, one
 * request at a time, and the picture moves only while the answer belongs to the circuit on screen.
 *
 * on     the plain Circuit Studio is open
 * auto   run changes by itself; a linked run is shared, so that one waits for Run simulation
 * run    (graph) => promise, sends one silent simulation
 * reuse  (reply) => puts an earlier reply back
 */
export function useLiveCircuit({ on, auto, nodes, edges, sim, busy, run, reuse }) {
  const replies = useRef(new Map());
  const running = useRef(null); // the request on its way; the next one waits for it
  const turned = useRef({ id: "", at: 0 }); // the slider being dragged
  const last = useRef(null);
  const [fail, setFail] = useState(null); // { sig, message, needsSimulator }
  const graph = useRef(null);
  const sig = useMemo(() => {
    graph.current = fromFlow(nodes, edges);
    return electricalSignature(graph.current);
  }, [nodes, edges]);
  const fresh = Boolean(sim?.ok) && sim.graphSig === sig;

  useEffect(() => {
    // A run that was asked for goes first: an automatic one must not take its place, or its error.
    if (!on || !auto || busy || !nodes.length || fresh || fail?.sig === sig) return undefined;
    if (replies.current.has(sig)) {
      reuse(replies.current.get(sig));
      return undefined;
    }
    let dropped = false;
    const wait = setTimeout(async () => {
      await running.current;
      if (!dropped) running.current = run(graph.current);
    }, Date.now() - turned.current.at < 900 ? 90 : 450);
    return () => {
      dropped = true;
      clearTimeout(wait);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, auto, busy, sig, sim, fail]);

  const answer = useMemo(() => (on && fresh ? readAnswer(sim, graph.current) : null), [on, fresh, sim]);
  if (answer) last.current = answer;
  const waiting = !answer && (busy || (auto && nodes.length > 0 && !fresh && fail?.sig !== sig));

  return {
    answer, waiting, turned,
    got(reply) {
      setFail(null);
      replies.current.set(reply.graphSig, reply);
      if (replies.current.size > KEPT) replies.current.delete(replies.current.keys().next().value);
    },
    failed: (circuit, failure) => setFail({ sig: electricalSignature(circuit), ...failure }),
    shown: answer || (waiting ? last.current : null),
    /** One sentence: what the circuit is doing, or why nothing moves. */
    say() {
      if (!nodes.length) return "Add a part to begin, or pick a ready circuit.";
      if (answer) {
        if (!answer.iFull) return "No current flows. Is there a closed way round, and a source?";
        if (Object.values(answer.wires).some((w) => w.loop)) return "Some wires make a ring, and how the current splits between them is not known. Those show no dots.";
        if (answer.steady) return "The current is steady. Touch a wire to read its voltage.";
        if (answer.settled) return "The current dies away as the circuit settles. Touch a wire to read its voltage.";
        return "It is still changing at the end of this run. Touch a wire to read its voltage.";
      }
      if (waiting) return "Working out the new answer…";
      if (fail?.sig === sig) return `Nothing moves. ${fail.needsSimulator ? "Arc did not find ngspice, the program that works circuits out. Press Run simulation for how to get it." : plainReason(fail.message, graph.current)}`;
      if (fresh) return "Nothing moves: this saved result does not hold the currents. Press Run simulation.";
      return "Nothing moves: this circuit has not been run. Press Run simulation.";
    },
    /** How far to trust the answer. */
    check() {
      if (!answer) return "";
      const second = secondWay(sim);
      if (!second) return `Unchecked: ${sim.engine || "the simulator"} is the only method used here.`;
      const peak = `${second.formula.toFixed(2)} V`;
      return second.agrees ? `✓ The peak checks out: the formula gives ${peak} too.` : `Unchecked: the formula gives a peak of ${peak}, and the simulator does not.`;
    },
  };
}

/** Puts the answer on the drawing, and keeps time. */
export function useLivePicture(on, { answer, shown }, broken) {
  useLiveClock(on);
  useEffect(() => {
    if (on) showAnswer(shown, !answer, broken);
  }, [on, answer, shown, broken]);
}

/** What to read while no wire is touched: the game's part, else a capacitor, a lamp, or the last resistor. */
export const watched = (nodes, game) =>
  nodes.find((n) => n.id === game?.watch) ||
  nodes.find((n) => n.data?.kind === "capacitor") ||
  nodes.find((n) => isLamp(n.data)) ||
  nodes.filter((n) => n.data?.kind === "resistor").at(-1);

/** Names for a screen reader: "Wire from V1 to R1". */
export function namedWires(nodes, edges) {
  const names = Object.fromEntries(nodes.map((n) => [n.id, n.data?.refdes || "a joining dot"]));
  return edges.map((e) => ({ ...e, ariaLabel: `Wire from ${names[e.source]} to ${names[e.target]}` }));
}
