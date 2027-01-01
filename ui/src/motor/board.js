/** The hostel board: fixes and fastest time per Bhawan, and nothing about who.
 *  Only the hosted version keeps one. Anywhere else the request fails and the board stays hidden. */
const $ = (id) => document.getElementById(id);
const KEPT = "arc-motor-bhawan";
const TOP = 5;

let took = 0;
let counted = false;

async function ask(options) {
  const res = await fetch("/api/bhawans", options);
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error || "failed"), { status: res.status });
  return body.bhawans;
}

function show(rows) {
  const mine = $("bhawan").value;
  const ranked = rows.map((row, i) => ({ ...row, place: i + 1 })).filter((row) => row.fixes > 0);
  const listed = ranked.filter((row) => row.place <= TOP || row.bhawan === mine);
  $("boardRows").replaceChildren(
    ...listed.map((row) => {
      const tr = document.createElement("tr");
      if (row.bhawan === mine) tr.className = "is-mine";
      for (const value of [row.place, row.bhawan, row.fixes, `${row.best_s} s`]) {
        tr.append(Object.assign(document.createElement("td"), { textContent: value }));
      }
      return tr;
    }),
  );
  $("boardTable").hidden = listed.length === 0;
}

/** Called on each win, with the time to count. */
export async function openBoard(seconds) {
  took = seconds;
  counted = false;
  $("count").disabled = false;
  $("boardNote").textContent = "";
  try {
    const rows = await ask();
    const kept = localStorage.getItem(KEPT);
    $("bhawan").replaceChildren(
      new Option("Choose your Bhawan", ""),
      ...rows.map((row) => row.bhawan).sort().map((name) => new Option(name, name, false, name === kept)),
    );
    show(rows);
    $("board").hidden = false;
  } catch {
    $("board").hidden = true;
  }
}

$("boardForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const bhawan = $("bhawan").value;
  if (!bhawan) {
    $("boardNote").textContent = "Choose your Bhawan first.";
    return;
  }
  if (counted) return;
  $("count").disabled = true;
  try {
    const rows = await ask({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bhawan, seconds: Math.min(took, 3600) }),
    });
    counted = true;
    localStorage.setItem(KEPT, bhawan);
    show(rows);
    $("boardNote").textContent = `Counted for ${bhawan}.`;
  } catch (err) {
    $("count").disabled = false;
    $("boardNote").textContent = err.status === 429 ? "A fix was counted a moment ago. Try again soon."
      : err.status === 400 ? err.message // the server says what it will not count
        : "That did not go through. Try again.";
  }
});
