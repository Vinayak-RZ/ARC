// Stateless Sequential timing analysis and the FSM slack endpoint.

async function post(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error || d.detail) throw new Error(d.error || (typeof d.detail === "string" ? d.detail : "") || `Request failed (${r.status})`);
  return d;
}

export function analyzeSeq(seq, cycles) {
  return post("/api/digital-studio/seq/analyze", { seq, cycles });
}

export function fsmTiming(sessionId, body) {
  return post(`/api/digital-studio/sessions/${sessionId}/fsm-timing`, body);
}
