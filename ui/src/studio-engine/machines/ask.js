const PATIENCE_MS = 9000; // then Arc counts as not answering

/** One question to Arc. It fails with `refused` when Arc said no, and without it when Arc said nothing. */
export async function ask(url, options = {}) {
  const stop = new AbortController();
  // Two timers: after a freeze or a sleep both are late, and the reply that came meanwhile still gets a second to be read.
  let timer = setTimeout(() => { timer = setTimeout(() => stop.abort(), 1000); }, PATIENCE_MS);
  try {
    const r = await fetch(url, { signal: stop.signal, ...options });
    const out = await r.json();
    if (!r.ok) throw Object.assign(new Error(out.error || "Arc could not use this value."), { refused: true });
    return out;
  } finally {
    clearTimeout(timer);
  }
}
