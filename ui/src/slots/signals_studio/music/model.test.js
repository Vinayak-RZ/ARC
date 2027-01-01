import test from "node:test";
import assert from "node:assert/strict";
import { ALL, changed, fresh, fsAt, fsOf, GAMES, HIGH, judge, LOW, moveWall, pass, say, START, tell, toF, toX } from "./model.js";

const near = (got, want, by = 0.01) => assert.ok(Math.abs(got - want) < by, `${got} is not ${want}`);
const walls = (set, hp, lp) => {
  const a = changed(set, moveWall(set, "lp", lp));
  return changed(a, moveWall(a, "hp", hp));
};

test("the picture runs from the lowest to the highest frequency, by ratios", () => {
  near(toX(LOW), 0);
  near(toX(HIGH), 1);
  near(toF(toX(1000)), 1000, 0.001);
  near(toF(0.5), Math.sqrt(LOW * HIGH), 0.001);
  assert.equal(toF(-1), LOW);
  near(toF(2), HIGH, 0.001);
  assert.deepEqual([say(30), say(999), say(2400), say(12000)], ["30 Hz", "999 Hz", "2.4 kHz", "12 kHz"]);
});

test("open walls pass everything; a wall is 3 dB down where it stands and steep beyond", () => {
  for (const f of [LOW, 1000, HIGH]) assert.equal(pass(START, f), 1);
  near(pass({ ...START, lp: 1000 }, 1000), Math.SQRT1_2, 0.001);
  near(pass({ ...START, hp: 1000 }, 1000), Math.SQRT1_2, 0.001);
  near(pass({ ...START, lp: 1000 }, 100), 1, 0.001);
  near(pass({ ...START, lp: 1000 }, 2000), 1 / Math.sqrt(257), 0.001);
});

test("the sampling slider goes there and back", () => {
  assert.equal(fsOf(100), ALL);
  assert.equal(fsOf(0), 1500);
  for (let v = 0; v <= 100; v += 1) assert.equal(fsAt(fsOf(v)), v);
});

test("the two walls never cross", () => {
  assert.equal(moveWall(START, "lp", 10).lp, 60);
  assert.equal(moveWall(START, "hp", 20000).hp, 9000);
  assert.equal(moveWall({ ...START, hp: 500 }, "lp", 100).lp, 750);
  assert.equal(moveWall({ ...START, lp: 600 }, "hp", 5000).hp, 400);
});

test("every game starts unsolved and can be won by moving the walls", () => {
  const wins = { whistle: [LOW, 2400], phone: [300, 3400], party: [LOW, 150] };
  assert.deepEqual(Object.keys(wins), Object.keys(GAMES));
  for (const [id, [hp, lp]] of Object.entries(wins)) {
    const start = changed(START, fresh(id));
    assert.equal(judge(start).won, false, id);
    assert.equal(start.won[id], undefined, id);
    const end = walls(start, hp, lp);
    assert.equal(judge(end).won, true, `${id}: ${JSON.stringify(judge(end).asked)}`);
    assert.equal(end.won[id], true, id);
  }
});

test("cutting everything does not win the whistle game, and a star stays after Reset", () => {
  assert.equal(judge(walls(changed(START, fresh("whistle")), LOW, 300)).won, false);
  const done = walls(changed({ ...START, vol: 0.2, tune: "arcade" }, fresh("party")), LOW, 150);
  const again = changed(done, fresh("party"));
  assert.deepEqual([again.lp, again.vol, again.tune, again.won.party], [HIGH, 0.2, "arcade", true]);
  assert.equal(judge(START).won, false);
});

test("the sentence says what has happened to the song", () => {
  assert.equal(tell(START, false), "Press Play, then drag the white walls.");
  assert.equal(tell(START, true), "All of it gets through. Drag a white wall.");
  assert.equal(tell({ ...START, before: true }, true), "This is the song before you changed it.");
  assert.equal(tell({ ...START, on: [false, false, false, false] }, true), "All the instruments are off. Tap one.");
  assert.equal(tell({ ...START, lp: 300 }, true), "Only the low thump is left.");
  assert.equal(tell({ ...START, lp: 5000, hp: 1000 }, true), "The cymbals lose their sparkle. The bass is gone, so it sounds thin.");
  assert.equal(tell({ ...START, fs: 8000 }, true), "Anything above 4.0 kHz comes back as a wrong note.");
});
