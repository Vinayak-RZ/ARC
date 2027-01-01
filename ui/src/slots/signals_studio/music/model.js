/* The Music view's arithmetic: where a frequency sits, what the filters let through, the games and the sentence. No sound here. */
export const LOW = 30, HIGH = 18000, ALL = 44100;
const TOP = Math.log(HIGH / LOW);

export const toX = (f) => Math.log(f / LOW) / TOP;
export const toF = (x) => LOW * Math.exp(Math.min(1, Math.max(0, x)) * TOP);
export const say = (f) => (f >= 1000 ? `${(f / 1000).toFixed(f < 10000 ? 1 : 0)} kHz` : `${Math.round(f)} Hz`);
export const share = (v) => Math.min(1, Math.max(0, v));

/** A wall at the end of the picture is off. */
export const lpOn = (set) => set.lp < HIGH * 0.99;
export const hpOn = (set) => set.hp > LOW * 1.02;

/** The sampling slider runs from 0 to 100; the top is every sample there is. */
export const fsOf = (v) => (v >= 100 ? ALL : Math.round(1500 * (30000 / 1500) ** (v / 100)));
export const fsAt = (fs) => (fs >= ALL ? 100 : Math.round((100 * Math.log(fs / 1500)) / Math.log(30000 / 1500)));

/** How much of frequency f gets through both walls (each a fourth-order Butterworth filter). */
export function pass(set, f) {
  const b = (x) => 1 / Math.sqrt(1 + x ** 8);
  return (lpOn(set) ? b(f / set.lp) : 1) * (hpOn(set) ? b(set.hp / f) : 1);
}

// Games are judged from the filters themselves, so the song being loud or quiet does not matter.
const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
const near = (f, want) => share(1.12 - Math.abs(Math.log2(f / want)) * 0.75);
export const GAMES = {
  whistle: { name: "Stop the whistle", goal: "A high whistle is spoiling the song. Cut it out, and keep the music.", from: { whistle: 1 }, ask: (s) => [["Whistle gone", share(-db(pass(s, 6500)) / 30)], ["Music kept", share(1 - (-db(pass(s, 2000)) - 3) / 12)]] },
  phone: { name: "Make a phone call", goal: "An old phone carries only 300 Hz to 3.4 kHz. Make the song sound like one.", from: {}, ask: (s) => [["Lows cut", hpOn(s) ? near(s.hp, 300) : 0], ["Highs cut", lpOn(s) ? near(s.lp, 3400) : 0]] },
  party: { name: "The party next door", goal: "Walls let only the low notes through. Make it sound like the neighbours are having a party.", from: {}, ask: (s) => [["Voices and cymbals gone", share(-db(pass(s, 500)) / 30)], ["Bass kept", share(1 - (-db(pass(s, 100)) - 3) / 12)]] },
};

export function judge(set) {
  const asked = GAMES[set.game]?.ask(set) || [];
  return { asked, won: asked.length > 0 && asked.every(([, v]) => v >= 0.97) };
}

/** Everything back as it was, ready for a game or for none. Volume, tune and stars are left alone. */
export const fresh = (game = "") => ({ lp: HIGH, hp: LOW, fs: ALL, noise: 0, whistle: 0, before: false, on: [true, true, true, true], game, ...GAMES[game]?.from });

export const START = { ...fresh(), vol: 0.7, tune: "evening", won: {} };

/** The settings after a change, with a star for a game it has just won. */
export function changed(set, patch) {
  const next = { ...set, ...patch };
  return judge(next).won && !next.won[next.game] ? { ...next, won: { ...next.won, [next.game]: true } } : next;
}

/** Where a wall may go when asked for frequency f: the two never cross. */
export const moveWall = (set, k, f) => ({ [k]: k === "lp" ? Math.max(f, set.hp * 1.5, 60) : Math.min(f, set.lp / 1.5, 9000), before: false });

/** The sentence under the title. */
export function tell(set, playing) {
  if (set.before) return "This is the song before you changed it.";
  if (!playing) return "Press Play, then drag the white walls.";
  if (!set.on.some(Boolean)) return "All the instruments are off. Tap one.";
  const cuts = [
    lpOn(set) && (set.lp < 400 ? "Only the low thump is left." : set.lp < 2500 ? "The highs are gone, so it sounds muffled." : "The cymbals lose their sparkle."),
    hpOn(set) && (set.hp > 900 ? "The bass is gone, so it sounds thin." : "The lowest notes are fading."),
  ].filter(Boolean);
  if (set.fs < ALL) cuts.push(`Anything above ${say(set.fs / 2)} comes back as a wrong note.`);
  return cuts.join(" ") || "All of it gets through. Drag a white wall.";
}
