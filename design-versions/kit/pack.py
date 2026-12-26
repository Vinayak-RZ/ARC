"""Pack the compare page and every design into one HTML file that opens by double-click, with no internet.
Run: python kit/pack.py   ->   "Arc designs for review.html" in the folder above.
Run: python kit/pack.py _shots/pack-test.html   ->   a trial copy somewhere else."""
import base64
import io
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
kit = root / "kit"
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2"}


def uri(path: Path) -> str:
    return f"data:{MIME[path.suffix]};base64,{base64.b64encode(path.read_bytes()).decode()}"


def small(path: Path, width: int) -> str:
    from PIL import Image

    im = Image.open(path).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, "WEBP", quality=86)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


names = ["home", "map", "learn", "studios", "practise"]
wanted = [f"{n}/{look}" for n in names for look in "abc"] + [f"landing/{look}" for look in "defg"]
pages = {}
for key in wanted:
    f = root / f"{key}.html"
    if f.exists() and f.stat().st_size > 1000:
        pages[key] = f.read_text(encoding="utf-8")
ideas = root / "small-ideas" / "index.html"
if ideas.exists():
    pages["small-ideas/index"] = ideas.read_text(encoding="utf-8")

css = (kit / "kit.css").read_text(encoding="utf-8").replace('@import url("tokens.css");', (kit / "tokens.css").read_text(encoding="utf-8"))
css = re.sub(r"fonts/([\w-]+\.woff2)", r"../kit/fonts/\1", css)
assets = {f"../kit/fonts/{f.name}": uri(f) for f in (kit / "fonts").glob("*.woff2")}
assets["../kit/arc-icon.png"] = uri(kit / "arc-icon.png")
for shot in (kit / "now").glob("*.png"):  # only the pictures a design really uses
    if any(f"../kit/now/{shot.name}" in p for p in pages.values()):
        assets[f"../kit/now/{shot.name}"] = small(shot, 1366)
now = {n: small(kit / "now" / f"{n}.png", 1366) for n in names}
stills = {}
for key in pages:
    n = key.replace("/", "-")
    for f in (root / "_shots" / f"still-{n}.jpg", root / "_shots" / f"{n}.png"):
        if f.exists():
            stills[key] = small(f, 640)
            break
data = {"pages": pages, "css": css, "data": (kit / "data.js").read_text(encoding="utf-8"), "launch": (kit / "launch.js").read_text(encoding="utf-8"), "assets": assets, "now": now, "stills": stills}
blob = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

# Runs in the outer page: turns a stored page into a document of its own, and follows its links.
HOST = """
<script type="application/json" id="pack">%s</script>
<script>
const PACK = JSON.parse(document.getElementById("pack").textContent);
const memory = {}; // what the pages remember, kept by this outer page
try { Object.assign(memory, JSON.parse(localStorage.getItem("arc-pack-memory") || "{}")); } catch {}
const IN_PAGE = `(${function (id, kept) {
  const store = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); parent.postMessage({ arcKeep: [k, kept[k]] }, "*"); }, removeItem: (k) => { delete kept[k]; parent.postMessage({ arcKeep: [k, null] }, "*"); } };
  try { Object.defineProperty(window, "localStorage", { value: store, configurable: true }); } catch {}
  addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    const href = a && a.getAttribute("href");
    if (!href || href[0] === "#" || e.defaultPrevented) return;
    if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; return; }
    e.preventDefault();
    const here = id.split("/")[0];
    const m = href.replace(/^\\.\\.\\//, "/").match(/^(?:\\/)?(?:([\\w-]+)\\/)?([\\w-]+)\\.html(#.*)?$/);
    if (m) parent.postMessage({ arcGo: href.startsWith("../") ? (m[1] ? m[1] + "/" + m[2] : "all") : here + "/" + m[2], arcAt: m[3] || "", arcFrom: id }, "*");
  });
}})`;
const safe = (s) => s.replace(/<\\/script/gi, "<\\\\/script");
function packUrl(id, at = "") {
  let html = PACK.pages[id];
  const kept = id === "small-ideas/index" ? { ...memory, "arc-design-choices": (() => { try { return localStorage.getItem("arc-design-choices") || "{}"; } catch { return "{}"; } })() } : { ...memory };
  const first = `<script>${IN_PAGE}(${JSON.stringify(id)}, ${safe(JSON.stringify(kept))})<\\/script>`;
  html = html.replace(/<link[^>]+kit\\/kit\\.css[^>]*>/, () => `<style>${PACK.css}</style>`).replace(/<script[^>]+kit\\/data\\.js[^>]*><\\/script>/, () => `<script>${safe(PACK.data)}<\\/script>`).replace(/<script[^>]+kit\\/launch\\.js[^>]*><\\/script>/, () => `<script>${safe(PACK.launch)}<\\/script>`);
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + first) : first + html;
  for (const [k, v] of Object.entries(PACK.assets)) html = html.split(k).join(v);
  return URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })) + at;
}
addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.arcKeep) {
    const [k, v] = d.arcKeep;
    try {
      if (k === "arc-design-choices") localStorage.setItem(k, v);
      else { if (v === null) delete memory[k]; else memory[k] = v; localStorage.setItem("arc-pack-memory", JSON.stringify(memory)); }
    } catch { memory[k] = v; }
    return;
  }
  if (!d.arcGo) return;
  if (d.arcGo === "all") return void (location.hash = "all");
  if (!PACK.pages[d.arcGo]) return;
  const frame = [...document.querySelectorAll("#over iframe")].find((f) => f.contentWindow === e.source);
  const pane = frame && frame.closest(".side .pane");
  if (pane) { const s = pane.querySelector("select"); s.value = d.arcGo; s.dispatchEvent(new Event("change")); }
  else { window.packAt = d.arcAt; const to = "#view=" + d.arcGo; if (location.hash === to) dispatchEvent(new Event("hashchange")); else location.hash = to; }
});
</script>
"""

index = (root / "index.html").read_text(encoding="utf-8")


def swap(old: str, new: str, count: int = 1) -> None:
    global index
    if index.count(old) != count:
        sys.exit(f"index.html has changed: expected {count} of {old!r}, found {index.count(old)}")
    index = index.replace(old, new)


swap('const file = (p, l) => l === "today" ? `kit/now/${p}.png` : `${p}/${l}.html`;', 'const file = (p, l) => PACK.now[p];')
swap("function probe(id) {", "function probe(id) {\n  return Promise.resolve(id in PACK.pages);")
swap("f.src = `${id}.html`;", 'f.src = packUrl(id, window.packAt || ""); window.packAt = "";', 2)
swap("i.src = `_shots/still-${n}.jpg`;", "i.src = PACK.stills[id];")
swap('const ok = (id) => { const [p, l] = (id || "").split("/"); return', 'const ok = (id) => { if (id === "small-ideas/index") return ["small-ideas", "index"]; const [p, l] = (id || "").split("/"); return')
swap("  if (v) {\n", '''  if (v && v[0] === "small-ideas") {
    box.className = "view"; box.innerHTML = `<div class="bar">${backB}<span class="title">Ten small ideas</span></div><div class="panes"><div class="room live" style="flex:1"></div></div>`;
    const f = document.createElement("iframe"); f.title = "Ten small ideas"; f.src = packUrl("small-ideas/index"); $(".room", box).append(f); fit();
  } else if (v) {
''')
index = re.sub(r'href="small-ideas/index\.html"', 'href="#view=small-ideas/index"', index)
index = re.sub(r'<link[^>]+kit/kit\.css[^>]*>', lambda _: "<style>" + css + "</style>", index)
for k, v in assets.items():
    index = index.replace(k, v).replace(k[3:], v)
at = index.index("<script>\n(() => {")
index = index[:at] + HOST % blob.replace("\\", "\\") + index[at:]
left = [x for x in re.findall(r'(?:src|href)="([^"#]+)"', index.split('id="pack"')[0]) if not x.startswith("data:")]
loose = sorted({f"{key}: {x}" for key, p in pages.items() for x in re.findall(r"\.\./(?:kit|_shots)/[\w./-]+", p) if x not in assets and x not in ("../kit/kit.css", "../kit/data.js", "../kit/launch.js")})
out = root / (sys.argv[1] if len(sys.argv) > 1 else "Arc designs for review.html")
out.write_text(index, encoding="utf-8", newline="\n")
print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB, {len(pages)} pages, missing {[k for k in wanted if k not in pages]}, outside links {left}, files not packed {loose}")
