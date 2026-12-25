/** What a solved problem has to show. A tab with nothing behind it is not offered. */
import { drawingsOf, figuresOf } from "../../studio-engine/spec.js";

/** Curves made from the problem, or files the engine left in the run folder. */
export const hasFigures = (data) => Boolean(figuresOf(data?.diagram).length || data?.figure_files?.length);

/** A circuit read from a photo or a file waits here until somebody says it is the right one. */
export const waitsForYou = (data) => data?.state === "waiting-human";

/** A drawing, the run's own circuit, or a circuit to confirm. */
export const hasDrawing = (data) => Boolean(drawingsOf(data?.diagram).length || data?.graph?.nodes?.length || waitsForYou(data));
