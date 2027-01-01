import { useEffect, useMemo, useRef, useState } from "react";
import { toFlow } from "../../slots/canvas/graph.js";
import { GAMES } from "./games.js";

/**
 * Playing a game borrows the drawing. The circuit that was there waits with its own undo and comes back when
 * the game is left; `away.current` holds it, and nothing is saved over the reader's own circuit meanwhile.
 * `now()` reads the whole state of the studio and `show(state)` puts one on screen.
 */
export function useGames({ now, show }) {
  const away = useRef(null);
  const [id, setId] = useState("");
  const [won, setWon] = useState({});
  const [broke, setBroke] = useState("");
  const game = GAMES.find((g) => g.id === id);

  function play(next) {
    away.current ||= now();
    const g = GAMES.find((one) => one.id === next);
    show({ ...toFlow(g.graph), pick: g.turn, presetId: "", past: [], future: [], viewing: false, title: g.name, labels: {}, titled: true });
    setId(next);
    setBroke("");
    setWon((w) => ({ ...w, [next]: false }));
  }

  function leave() {
    const was = away.current;
    if (!was) return;
    away.current = null;
    show(was);
    setId("");
    setBroke("");
  }

  return { away, game, won, broke, play, leave, next: GAMES.find((g) => g !== game && !won[g.id]), setWon, setBroke };
}

/** Judges each new answer: a won game keeps its star, and a broken lamp stays broken until it is replaced. */
export function useVerdict({ game, setWon, setBroke }, answer) {
  const verdict = useMemo(() => (game && answer ? game.judge(answer) : null), [game, answer]);
  useEffect(() => {
    if (verdict?.won) setWon((w) => ({ ...w, [game.id]: true }));
    if (verdict?.broke) setBroke(verdict.says);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdict]);
  return verdict;
}
