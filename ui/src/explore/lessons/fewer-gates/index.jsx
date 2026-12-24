import { useState } from "react";
import { Lesson } from "../../kit/Lesson.jsx";
import { BAR, CORNERS, covers, group, MIXED, NEVER, words } from "./maths.js";
import { Digits, Inputs, Kept, KMap } from "./Map.jsx";

const toggle = (list, m) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]);
const WHY = {
  empty: "Tap some ones that sit next to each other.",
  count: "Not a group yet. Groups come in 1, 2, 4 or 8, because each input you drop doubles the size.",
  shape: "These do not form one block. Every cell needs a neighbour across an edge, not a corner.",
};

/** Tapping and keeping groups, shared by the last two steps. */
function useGroups(ones, any = []) {
  const [picked, setPicked] = useState([]);
  const [kept, setKept] = useState([]);
  const g = group(picked);
  const hitsZero = picked.some((m) => !ones.includes(m) && !any.includes(m));
  const ready = g.ok && !hitsZero && picked.some((m) => ones.includes(m));
  const on = (m) => kept.some((t) => covers(t).includes(m));
  const wires = kept.reduce((n, t) => n + t.length, 0);
  const left = ones.filter((m) => !on(m)).length;
  const keep = () => { setKept([...kept, g.term]); setPicked([]); };
  const clear = () => { setKept([]); setPicked([]); };
  let hint = null;
  if (hitsZero) hint = { tone: "bad", text: "That group holds a zero, so the light would come on when it should not." };
  else if (picked.length && !g.ok) hint = { tone: "warn", text: WHY[g.why] };
  else if (ready) hint = { tone: "good", text: `This group is "${words(g.term)}". Keep it, or make it bigger.` };
  return {
    kept, on, wires, left, hint,
    map: <KMap ones={ones} any={any} picked={picked} kept={kept} onTap={(m) => setPicked(toggle(picked, m))} />,
    controls: (
      <div className="km-actions">
        <button type="button" className="button-secondary" disabled={!ready} onClick={keep}>Keep this group</button>
        <button type="button" className="button-secondary" disabled={!kept.length && !picked.length} onClick={clear}>Start again</button>
      </div>
    ),
  };
}

function useCorners() {
  const [picked, setPicked] = useState([0]);
  const g = group(picked);
  const hitsZero = picked.some((m) => !CORNERS.includes(m));
  const done = g.ok && !hitsZero && picked.length === 4;
  let say;
  if (done) say = { tone: "good", text: "All four corners are one group. The map wraps round like a globe, and only B and D matter." };
  else if (hitsZero) say = { tone: "bad", text: "That one is a zero. A group may hold only ones." };
  else if (!g.ok) say = { tone: "warn", text: WHY[g.why] };
  else if (picked.length === 1) say = { tone: "warn", text: "One cell on its own needs all four inputs checked. Is there a one next to it, even round the edge?" };
  else say = { tone: "warn", text: "Two cells that differ in one input. That input no longer matters, so it drops out. Can you double again?" };
  return {
    say,
    left: { title: "When should the light be on?", chart: <KMap ones={CORNERS} picked={picked} onTap={(m) => setPicked(toggle(picked, m))} /> },
    right: { title: "What your group has to check", chart: <Inputs term={g.ok && !hitsZero ? g.term : null} /> },
    goal: { text: "Put all four ones in a single group.", done },
    why: [
      ["Neighbours differ in one input, and it cancels", "XY + X\\bar{Y} = X", "that is why the headings run 00, 01, 11, 10"],
      ["Each doubling removes one input", "2^k\\ \\text{cells} \\Rightarrow 4 - k\\ \\text{inputs}", "a group of 4 leaves 2"],
    ],
  };
}

function useCover() {
  const s = useGroups(MIXED);
  const n = s.kept.length;
  const done = s.left === 0 && n <= 3;
  let say = s.hint;
  if (!say && done) say = { tone: "good", text: `Three groups cover everything, with ${s.wires} input wires. Without the map, nine ones would need 36.` };
  else if (!say && s.left === 0) say = { tone: "warn", text: `It works, but with ${n} groups. Bigger groups may overlap, and that is fine. Start again and try three.` };
  else if (!say) say = { tone: "warn", text: n ? `${s.left} of the ones still have no group.` : "Tap the ones of a group, then keep it. Look for fours first." };
  return {
    say,
    left: { title: "When should the light be on?", chart: s.map },
    right: { title: "Your groups", chart: <Kept kept={s.kept} note="The light is on if any group says yes." /> },
    controls: s.controls,
    goal: { text: "Cover every one with three groups.", done },
    why: [
      ["Each group is an AND, and an OR joins them", "F = \\bar{B}\\bar{D} + BD + \\bar{A}B\\bar{C}", "one of the two shortest answers"],
      ["A cell may be in two groups", "A + A = A", "saying yes twice is still yes"],
    ],
  };
}

function useDisplay() {
  const s = useGroups(BAR, NEVER);
  const done = s.left === 0 && s.wires <= 4;
  let say = s.hint;
  if (!say && done) say = { tone: "good", text: "Every digit is right, with only 4 input wires. The impossible cases let your groups grow for free." };
  else if (!say && s.left === 0) say = { tone: "warn", text: `Every digit is right, with ${s.wires} input wires. The × cells never happen, so you may use them. Start again with bigger groups.` };
  else if (!say) say = { tone: "warn", text: s.kept.length ? "Some digits are still missing their bottom left bar." : "The bottom left bar is dead, so 0, 2, 6 and 8 look broken." };
  return {
    say,
    left: { title: "When should that bar light up?", chart: s.map },
    right: { title: "Your display", chart: <Digits lit={s.on} right={BAR} /> },
    controls: s.controls,
    goal: { text: "Fix every digit, with at most 4 input wires.", done },
    why: [
      ["Four inputs can count to 15, digits stop at 9", "d(10, 11, 12, 13, 14, 15)", "these are called don't-cares"],
      ["Using them removes a wire from each gate", "\\bar{B}\\bar{C}\\bar{D} + \\bar{A}C\\bar{D} \\;\\to\\; \\bar{B}\\bar{D} + C\\bar{D}", "6 wires become 4"],
    ],
  };
}

const STEPS = [
  { id: "corners", tab: "Join", q: "Which ones belong together?", intro: "Four switches, A to D, control a light. Each square is one way to set them. 1 means the light is on.", use: useCorners },
  { id: "cover", tab: "Cover", q: "How few groups will do?", intro: "Every group becomes one gate. Fewer groups mean fewer chips, and bigger groups mean fewer wires.", use: useCover },
  { id: "display", tab: "A display", q: "Can you repair this display?", intro: "A clock counts 0 to 9 on inputs A to D. Design the circuit for the bottom left bar.", use: useDisplay },
];

/** Fewer gates: grouping on a Karnaugh map, minimal covers, and don't-cares on a real display. */
export default function FewerGates({ onDone }) {
  return <Lesson steps={STEPS} onDone={onDone} />;
}
