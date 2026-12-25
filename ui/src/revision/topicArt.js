import { LESSONS } from "../explore/registry.js";

/* Topics that share a lesson share its picture, so each gets its own crisp icon. */
export const TOPIC_ART = {
  "bjt-fet": ["M8 22H26M26 8V36M26 17L44 6M26 27L44 38", "M34 37L44 38L40 29"],
  laplace: ["M8 22H56M32 4V40", "M14 9l8 8M22 9l-8 8M14 27l8 8M22 27l-8 8"],
  "three-phase": ["M4 22q7-26 14 0t14 0t14 0t14 0", "M4 10q9 26 18 14t14-14t14 14t10 8"],
  "magnetic-circuits": ["M14 6H50V38H14ZM24 15H40V29H24Z", "M9 14H19M9 22H19M9 30H19"],
  twoport: ["M18 6H46V38H18Z", "M4 13H18M4 31H18M46 13H60M46 31H60"],
  tf: ["M14 6H50V38H14ZM4 22H14M50 22H60", "M22 22H42M32 12V16M27 31H37"],
  "root-locus": ["M6 22H26M26 22Q30 22 32 14T38 4M26 22Q30 22 32 30T38 40", "M3 19l6 6M9 19l-6 6M46 4V40"],
  "freq-resp": ["M8 4V38H58", "M8 12H28L52 34"],
  "short-circuit": ["M4 22H22M42 22H60", "M36 3L24 23H36L28 41"],
  lfc: ["M6 12H58", "M6 12H18Q22 38 28 30T42 20T58 19"],
  "dc-machine": ["M32 7a15 15 0 1 0 .1 0M4 22H17M47 22H60", "M25 29V15L32 24L39 15V29"],
  "p-devices": ["M6 22H22M42 22H58M22 9V35L42 22ZM42 9V35", "M42 26L52 38"],
  drives: ["M32 7a15 15 0 1 0 .1 0", "M12 34A24 24 0 0 1 12 10M8 14L12 9L17 13M52 10A24 24 0 0 1 52 34M56 30L52 35L47 31"],
};

export function lessonForTopic(id) {
  return LESSONS.filter((l) => (l.topics || []).includes(id)).sort(
    (a, b) => a.topics.indexOf(id) - b.topics.indexOf(id) || a.topics.length - b.topics.length,
  )[0];
}

export function topicPaths(id) {
  return TOPIC_ART[id] || lessonForTopic(id)?.art || [];
}
