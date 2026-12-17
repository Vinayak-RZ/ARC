/**
 * Read a number a student typed: plain numbers, 1e-3, and simple arithmetic with
 * + − * / ^, brackets, pi (or π), and implicit products such as 2pi or 3(1+2).
 * Returns NaN for anything else. Never calls eval.
 */
export function parseNumber(text) {
  const src = String(text).replace(/π/g, "pi").replace(/−/g, "-").replace(/×/g, "*").replace(/\s+/g, "").toLowerCase();
  if (!src) return NaN;
  let i = 0;
  const peek = () => src[i];

  function number() {
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      return Number(m[0]);
    }
    if (src.startsWith("pi", i)) {
      i += 2;
      return Math.PI;
    }
    if (peek() === "(") {
      i += 1;
      const v = sum();
      if (peek() !== ")") throw new Error("missing )");
      i += 1;
      return v;
    }
    throw new Error("expected a number");
  }

  function unary() {
    if (peek() === "-") {
      i += 1;
      return -unary();
    }
    if (peek() === "+") {
      i += 1;
      return unary();
    }
    return power();
  }

  function power() {
    const base = number();
    if (peek() === "^") {
      i += 1;
      return base ** unary();
    }
    return base;
  }

  function product() {
    let v = unary();
    for (;;) {
      const c = peek();
      if (c === "*" || c === "/") {
        i += 1;
        const r = unary();
        v = c === "*" ? v * r : v / r;
      } else if (c === "(" || c === "p" || (c !== undefined && /[\d.]/.test(c))) {
        v *= power(); // implicit product: 2pi, 3(1+2)
      } else {
        return v;
      }
    }
  }

  function sum() {
    let v = product();
    while (peek() === "+" || peek() === "-") {
      const c = src[i];
      i += 1;
      const r = product();
      v = c === "+" ? v + r : v - r;
    }
    return v;
  }

  try {
    const v = sum();
    return i === src.length && Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
}
