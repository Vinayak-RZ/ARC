import { useSyncExternalStore } from "react";
import { bcSubject } from "../bcSubject.js";
import { isFinished, startedLessons } from "../explore/progress.js";

/** The student's answers to the first-start steps. Every page that fits itself to the student reads them from here. */
export const KEY = "arc-profile";
export const NAME_MAX = 40;
export const EMPTY = { name: "", semester: null, favourites: [] };

/** Arc's subjects, as on Home. The keys are `data-subject` values, and the server checks the same list (learn/profile.py). */
export const SUBJECTS = [
  ["circuits", "Circuits"],
  ["electronics", "Electronics"],
  ["signals", "Signals"],
  ["control", "Control"],
  ["machines", "Machines"],
  ["power", "Power systems"],
  ["pe", "Power electronics"],
  ["measure", "Measurements"],
  ["maths", "Maths"],
  ["ml", "Machine learning"],
  ["comms", "Communication"],
];

/** The subjects each semester has lessons for. Later semesters are electives. profile.test.js checks this against the lessons. */
export const SEMESTER_SUBJECTS = {
  1: ["electronics", "maths"],
  2: ["circuits", "signals"],
  3: ["circuits", "comms"],
  4: ["control", "machines", "power", "measure"],
  5: ["pe", "power", "ml"],
};

/** Saved answers with anything damaged or unknown left out. Null when there are none. */
export function cleanProfile(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const favourites = Array.isArray(raw.favourites) ? raw.favourites : [];
  return {
    name: typeof raw.name === "string" ? raw.name.trim().slice(0, NAME_MAX) : "",
    semester: Number.isInteger(raw.semester) && raw.semester >= 1 && raw.semester <= 8 ? raw.semester : null,
    favourites: [...new Set(favourites)].filter((f) => SUBJECTS.some(([key]) => key === f)),
  };
}

function read() {
  try {
    return cleanProfile(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return null; // private mode, or a damaged entry
  }
}

let saved = read();
const listeners = new Set();
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };

/** True once the steps were finished or skipped. */
export const hasProfile = () => saved !== null;
export const getProfile = () => saved || EMPTY;
export const useProfile = () => useSyncExternalStore(subscribe, getProfile);

/** Use these answers from now on, in this browser. */
export function adoptProfile(next) {
  saved = cleanProfile(next) || EMPTY;
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* kept until the page closes */
  }
  listeners.forEach((f) => f());
}

/** Is Arc's server this same computer? Answers are never sent anywhere else. */
export const onThisComputer = () => ["127.0.0.1", "localhost"].includes(globalThis.location?.hostname);

let sending = Promise.resolve();
/** Keep the answers in this browser, and in Arc's folder for the desktop app, whose browser store is new on every start. */
export function saveProfile(patch) {
  adoptProfile({ ...getProfile(), ...patch });
  if (!onThisComputer()) return;
  const body = JSON.stringify(saved);
  // One after another, so an older answer never lands last.
  sending = sending.then(() =>
    fetch("/api/learn/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => {}),
  );
}

/** 0 and up for a favourite, in the order picked, then the semester's subjects, then Infinity for the rest. */
function rank(subject, { favourites, semester }) {
  const i = favourites.indexOf(subject);
  if (i >= 0) return i;
  const j = (SEMESTER_SUBJECTS[semester] || []).indexOf(subject);
  return j >= 0 ? SUBJECTS.length + j : Infinity;
}

/** The same list with the student's favourites first, then their semester. Without answers nothing moves. */
export function yoursFirst(list, subjectOf, profile = getProfile()) {
  return list
    .map((item) => [item, rank(subjectOf(item), profile)])
    .sort(([, a], [, b]) => (a === b ? 0 : a - b))
    .map(([item]) => item);
}

export const isYours = (subject, profile = getProfile()) => rank(subject, profile) < Infinity;

/** The next unfinished lesson in a favourite subject or this semester. Null when the answers point nowhere. */
export function suggestLesson(lessons, done, profile = getProfile()) {
  const open = lessons.filter((l) => isYours(bcSubject(l.area), profile) && !isFinished(done, l.id));
  return yoursFirst(open, (l) => bcSubject(l.area), profile)[0] || null;
}

/** The lesson on Home's first button: the usual one while it is half done, otherwise one that fits the student. */
export function homeLesson(lessons, done, usual, profile = getProfile()) {
  return startedLessons(done).includes(usual.id) ? usual : suggestLesson(lessons, done, profile) || usual;
}
