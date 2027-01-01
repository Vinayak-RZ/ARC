import { useEffect, useRef, useState } from "react";

const PAUSE_MS = 250;

/** A text field that keeps what is being typed until the student leaves it, and passes it on at each pause. */
export function DraftInput({ value, onText, ...props }) {
  const [text, setText] = useState(null);
  const timer = useRef(0);
  const latest = useRef(onText);
  latest.current = onText;
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input
      type="text"
      {...props}
      value={text ?? value}
      onChange={(e) => {
        const typed = e.target.value;
        setText(typed);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = 0;
          latest.current(typed);
        }, PAUSE_MS);
      }}
      onBlur={() => {
        if (timer.current) latest.current(text);
        clearTimeout(timer.current);
        timer.current = 0;
        setText(null);
      }}
    />
  );
}
