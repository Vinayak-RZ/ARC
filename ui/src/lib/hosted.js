import { useEffect, useState } from "react";

// True when Arc is served from a web address (ui_server/hosted.py), not from the student's own computer.
let asked = null;
let known = false;

function ask() {
  asked ??= fetch("/api/health")
    .then((r) => r.json())
    .then((body) => (known = Boolean(body.hosted)))
    .catch(() => {
      asked = null; // ask again on the next page
      return false;
    });
  return asked;
}

export function useHosted() {
  const [hosted, setHosted] = useState(known);
  useEffect(() => {
    ask().then(setHosted);
  }, []);
  return hosted;
}
