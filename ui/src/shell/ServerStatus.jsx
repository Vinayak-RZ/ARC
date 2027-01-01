import { useEffect, useRef, useState } from "react";
import { useHosted } from "../lib/hosted.js";
import "./server-status.css";

const EVERY = 20_000;
const WHEN_DOWN = 3_000;

/** One strip, on every page, while the Arc server is not answering. Calls onBack when it answers again. */
export function ServerStatus({ onBack }) {
  const [down, setDown] = useState(false);
  const hosted = useHosted();
  const back = useRef(onBack);
  back.current = onBack;

  useEffect(() => {
    let timer;
    let misses = 0;
    let stopped = false;
    async function check() {
      clearTimeout(timer);
      let ok = false;
      try {
        ok = (await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(8000) })).ok;
      } catch {
        ok = false;
      }
      if (stopped) return;
      if (ok) {
        // After one short miss, only a page that failed to load needs another go.
        if (misses > 1 || (misses && document.querySelector(".mascot-state-error"))) back.current?.();
        misses = 0;
      } else misses += 1;
      setDown(misses > 1); // one miss can be a busy moment
      timer = setTimeout(check, ok ? EVERY : WHEN_DOWN);
    }
    const onVisible = () => document.visibilityState === "visible" && check();
    check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <div role="status" className="server-status-slot">
      {down ? (
        <p className="server-status">
          <strong>Arc is not answering.</strong>{" "}
          {hosted ? "Check your internet connection." : <>Start it again with <code>electrical-engineer ui</code>.</>} This page
          reconnects by itself.
        </p>
      ) : null}
    </div>
  );
}
