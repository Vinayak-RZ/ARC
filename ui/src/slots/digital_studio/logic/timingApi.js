// Fetch wrappers for the Digital Studio timing endpoints (stateless compute).

async function post(path, body) {
  const r = await fetch(`/api/digital-studio/timing/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
}

export function analyzeTiming(logic, stimulus) {
  return post("analyze", stimulus ? { logic, stimulus } : { logic });
}

export function fixHazard(logic, hazard) {
  return post("fix-hazard", { logic, hazard });
}

export function fromSop(vars, outputs, tpd_ns = 2) {
  return post("from-sop", { vars, outputs, tpd_ns });
}
