import katex from "katex";
import "katex/dist/katex.min.css";

const cache = new Map();

// KaTeX output is deterministic per source string, so one render serves every block that shows it.
function render(tex) {
  if (cache.has(tex)) return cache.get(tex);
  let html = null;
  try {
    html = katex.renderToString(tex, { throwOnError: true, output: "html", strict: "ignore" });
  } catch {
    html = null;
  }
  if (cache.size > 400) cache.clear();
  cache.set(tex, html);
  return html;
}

export function canRender(tex) {
  return Boolean(render(tex));
}

/** Typeset maths; falls back to `plain` (or the TeX source) as text if KaTeX cannot parse it. */
export function Tex({ tex, plain, className = "" }) {
  const html = render(tex);
  const label = plain ?? tex;
  if (!html) return <span className={`cs-tex-fallback ${className}`}>{label}</span>;
  return <span className={`cs-tex ${className}`} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: html }} />;
}
