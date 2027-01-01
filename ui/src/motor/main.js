import "../../../design-system/bc.css";
import "./motor.css";
import { card } from "./card.js";
import { BROKEN, R_MAX, SYNC_RAD_S, lineCurrents, rpm, say, step } from "./model.js";

const $ = (id) => document.getElementById(id);
const LIFT = 150; // how far the crate travels on screen
const TURNS_TO_TOP = 70; // radians of shaft travel for a full lift, about 2 s at full speed

let set, w, height, angle, began, took, last;

function reset() {
  set = { ...BROKEN, fuses: [...BROKEN.fuses] };
  w = height = angle = 0;
  began = took = null;
  $("win").hidden = true;
  $("rext").value = set.rExt;
  $("time").textContent = "0";
  draw();
}

function change(patch) {
  began ??= performance.now();
  set = { ...set, ...patch };
  draw();
}

/** The parts that only change when the student changes something. */
function draw() {
  $("fuses").innerHTML ||= [0, 1, 2]
    .map((i) => `<button type="button" class="mo-fuse" data-i="${i}"><i></i><b></b> <small></small><span class="mo-hide"> fuse, change it</span></button>`)
    .join("");
  const amps = lineCurrents(set, 1 - w / SYNC_RAD_S);
  [...$("fuses").children].forEach((el, i) => {
    const ok = set.fuses[i];
    // A blown fuse is not marked until its ammeter is read: finding it is the puzzle.
    el.querySelector("b").textContent = `L${i + 1}`;
    el.querySelector("small").textContent = `${amps[i].toFixed(1)} A`;
    el.dataset.dead = !ok && amps.some((a) => a > 0) ? "1" : "";
  });
  const links = $("links");
  const at = (i, row) => `cx="${30 + i * 60}" cy="${row ? 74 : 22}"`;
  const bar = set.delta
    ? [0, 1, 2].map((i) => `<rect x="${22 + i * 60}" y="14" width="16" height="68" rx="8"/>`).join("")
    : '<rect x="22" y="66" width="136" height="16" rx="8"/>';
  links.innerHTML =
    `<svg viewBox="0 0 180 96" aria-hidden="true"><g class="mo-bar">${bar}</g>` +
    [0, 1].map((row) => [0, 1, 2].map((i) => `<circle ${at(i, row)} r="7"/>`).join("")).join("") +
    `</svg><b>${set.delta ? "Δ Delta" : "Y Star"}</b> <span class="mo-hide">links, move them</span>`;
  $("rextOut").textContent = `${set.rExt} Ω in the rotor`;
  $("say").textContent = say(set, w);
}

function win() {
  took = Math.max(1, Math.round((performance.now() - began) / 1000));
  $("winTime").textContent = took;
  $("time").textContent = took;
  $("shareNote").textContent = "";
  $("win").hidden = false;
  $("winTitle").focus({ preventScroll: true });
  $("win").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function frame(now) {
  const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
  last = now;
  const wasStill = w === 0;
  for (let i = 0; i < 10; i++) w = step(w, set, dt / 10);
  const moving = w > 0;
  if (moving) {
    angle = (angle + (w * dt * 180) / Math.PI / 12) % 360; // drawn 12 times slower, to be seen
    height = Math.min(1, height + (w * dt) / TURNS_TO_TOP);
  }
  const y = LIFT * height;
  $("rotor").setAttribute("transform", `rotate(${angle} 125 150)`);
  $("rope").setAttribute("y2", 232 - y * 0.6);
  $("crate").setAttribute("transform", `translate(0 ${-y * 0.6})`);
  // A stalled motor with current in it hums: it trembles, unless the reader has asked for stillness.
  const hum = !moving && lineCurrents(set)[0] > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("body").setAttribute("transform", hum ? `translate(${Math.sin(now / 18) * 1.2} 0)` : "");
  $("rpm").textContent = Math.round(rpm(w));
  if (moving || !wasStill) draw();
  if (began && !took) $("time").textContent = Math.round((now - began) / 1000);
  if (height === 1 && !took) win();
  requestAnimationFrame(frame);
}

// Coil ends around the stator.
$("coils").innerHTML = Array.from({ length: 24 }, (_, i) => `<circle cx="125" cy="73" r="9" transform="rotate(${i * 15} 125 150)"/>`).join("");
$("fuses").addEventListener("click", (e) => {
  const el = e.target.closest("[data-i]");
  if (el) change({ fuses: set.fuses.map((ok, i) => ok || i === Number(el.dataset.i)) });
});
$("links").addEventListener("click", () => change({ delta: !set.delta }));
$("rext").max = R_MAX;
$("rext").addEventListener("input", (e) => change({ rExt: Number(e.target.value) }));
$("again").addEventListener("click", () => {
  reset();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
$("share").addEventListener("click", async () => {
  const link = new URL("motor.html", window.location.href).href.replace(/[?#].*$/, "");
  const text = `I got this motor started in ${took} seconds. Your turn.`;
  try {
    const file = await card(took, link);
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: `${text} ${link}` });
    } else if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text, url: link });
    } else {
      await navigator.clipboard.writeText(`${text} ${link}`);
      $("shareNote").textContent = "Copied. Paste it in a chat.";
    }
  } catch (err) {
    if (err?.name !== "AbortError") window.prompt("Copy this and send it.", `${text} ${link}`);
  }
});

reset();
requestAnimationFrame(frame);
