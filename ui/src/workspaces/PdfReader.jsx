import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, SquareDashedMousePointer } from "lucide-react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { asFractions, boxFrom, textInBox } from "./region.js";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
// Copied from the package by vite.config.js: scanned pages (JBIG2, JPEG 2000) and unembedded fonts need them.
const ASSETS = `${import.meta.env.BASE_URL}assets/pdfjs/`;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const CROP_MAX_PX = 1600;

/** Copy part of the rendered page to a PNG data URL. */
function crop(canvas, [x0, y0, x1, y1]) {
  const w = Math.max(1, (x1 - x0) * canvas.width);
  const h = Math.max(1, (y1 - y0) * canvas.height);
  const k = Math.min(1, CROP_MAX_PX / Math.max(w, h));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w * k));
  out.height = Math.max(1, Math.round(h * k));
  out.getContext("2d").drawImage(canvas, x0 * canvas.width, y0 * canvas.height, w, h, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/**
 * One page at a time, with zoom and text selection. Never writes to the PDF. `load` gives the bytes; a
 * new function reloads the file. Without `onSelect` there is no region tool.
 */
export function PdfReader({ load, page, onPage, onSelect }) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1.25);
  const [regionMode, setRegionMode] = useState(false);
  const [box, setBox] = useState(null);
  const [pageText, setPageText] = useState(String(page));
  const canvasRef = useRef(null);
  const textRef = useRef(null);
  const sheetRef = useRef(null);
  const scrollRef = useRef(null);
  const dragRef = useRef(null);
  const count = doc?.numPages || 0;
  const current = Math.min(Math.max(1, page), count || 1);

  useEffect(() => {
    let task;
    let cancelled = false;
    setError("");
    load()
      .then((data) => {
        if (cancelled) return null;
        task = pdfjs.getDocument({
          data,
          isEvalSupported: false,
          wasmUrl: `${ASSETS}wasm/`,
          cMapUrl: `${ASSETS}cmaps/`,
          standardFontDataUrl: `${ASSETS}standard_fonts/`,
        });
        return task.promise;
      })
      .then(async (d) => {
        if (cancelled || !d) return;
        // Open wide pages, such as slides, small enough to need no sideways scrolling.
        const { width } = (await d.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        const room = scrollRef.current.clientWidth - 2 * 16 - 16;
        setZoom((z) => ZOOMS.findLast((step) => step <= z && step * width <= room) ?? ZOOMS[0]);
        setDoc(d);
      })
      .catch((exc) => {
        if (cancelled) return;
        setDoc(null);
        setError(exc?.name === "PasswordException" ? "This PDF needs a password. Arc cannot open it." : `Arc could not open this PDF. [${exc?.name}: ${exc?.message}]`);
      });
    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [load]);

  useEffect(() => {
    setPageText(String(current));
    setBox(null);
  }, [current]);

  useEffect(() => {
    if (!doc) return undefined;
    let cancelled = false;
    let render;
    let layer;
    (async () => {
      const pdfPage = await doc.getPage(current);
      if (cancelled) return;
      const viewport = pdfPage.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      const sheet = sheetRef.current;
      sheet.style.width = `${viewport.width}px`;
      sheet.style.height = `${viewport.height}px`;
      sheet.style.setProperty("--total-scale-factor", viewport.scale);
      render = pdfPage.render({ canvas, viewport, transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0] });
      textRef.current.replaceChildren();
      layer = new pdfjs.TextLayer({ textContentSource: pdfPage.streamTextContent(), container: textRef.current, viewport });
      await Promise.all([render.promise, layer.render()]);
      if (!cancelled) sheet.dataset.ready = `${current}`;
    })().catch((exc) => {
      if (!cancelled && exc?.name !== "RenderingCancelledException" && exc?.name !== "AbortException") {
        setError("Arc could not draw this page.");
      }
    });
    return () => {
      cancelled = true;
      delete sheetRef.current?.dataset.ready;
      render?.cancel();
      layer?.cancel();
    };
  }, [doc, current, zoom]);

  // Text selection by mouse or keyboard. An empty selection keeps the last passage, so a click in the
  // send panel does not lose it.
  useEffect(() => {
    if (!onSelect) return undefined;
    let timer;
    function onSelection() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const sel = document.getSelection();
        const text = sel?.toString().trim();
        if (text && textRef.current?.contains(sel.anchorNode) && textRef.current.contains(sel.focusNode)) {
          setBox(null);
          onSelect({ page: current, text, region: null });
        }
      }, 200);
    }
    document.addEventListener("selectionchange", onSelection);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelection);
    };
  }, [current, onSelect]);

  function point(e) {
    const r = sheetRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function endDrag(e) {
    const from = dragRef.current;
    dragRef.current = null;
    if (!from) return;
    const picked = boxFrom(from, point(e));
    if (picked.right - picked.left < 6 || picked.bottom - picked.top < 6) {
      setBox(null);
      return;
    }
    const sheet = sheetRef.current.getBoundingClientRect();
    const items = [...textRef.current.querySelectorAll("span")]
      .filter((s) => !s.querySelector("span"))
      .map((s) => {
        const r = s.getBoundingClientRect();
        return {
          text: s.textContent,
          left: r.left - sheet.left,
          right: r.right - sheet.left,
          top: r.top - sheet.top,
          bottom: r.bottom - sheet.top,
        };
      });
    const region = asFractions(picked, sheet.width, sheet.height);
    onSelect({ page: current, text: textInBox(items, picked), region, image: crop(canvasRef.current, region) });
  }

  function commitPage() {
    const n = Number.parseInt(pageText, 10);
    if (n >= 1 && n <= count) onPage(n);
    else setPageText(String(current));
  }

  const step = (dir) => {
    const next = dir > 0 ? ZOOMS.find((z) => z > zoom) : ZOOMS.findLast((z) => z < zoom);
    if (next) setZoom(next);
  };

  if (error) return <p className="rv-empty" role="alert">{error}</p>;
  return (
    <div className="ws-reader">
      <div className="ws-reader-bar" role="toolbar" aria-label="PDF tools">
        <button type="button" className="ws-icon" aria-label="Previous page" disabled={current <= 1} onClick={() => onPage(current - 1)}>
          <ChevronLeft size={16} aria-hidden />
        </button>
        <label className="ws-page">
          <span className="visually-hidden">Page</span>
          <input
            className="rv-field"
            inputMode="numeric"
            value={pageText}
            onChange={(e) => setPageText(e.target.value)}
            onBlur={commitPage}
            onKeyDown={(e) => e.key === "Enter" && commitPage()}
          />
          <span>of {count || "…"}</span>
        </label>
        <button type="button" className="ws-icon" aria-label="Next page" disabled={!count || current >= count} onClick={() => onPage(current + 1)}>
          <ChevronRight size={16} aria-hidden />
        </button>
        <span className="ws-sep" aria-hidden />
        <button type="button" className="ws-icon" aria-label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => step(-1)}>
          <Minus size={16} aria-hidden />
        </button>
        <span className="ws-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="ws-icon" aria-label="Zoom in" disabled={zoom >= ZOOMS.at(-1)} onClick={() => step(1)}>
          <Plus size={16} aria-hidden />
        </button>
        {onSelect ? (
          <button
            type="button"
            className="button-secondary rv-btn ws-region-btn"
            aria-pressed={regionMode}
            onClick={() => {
              setRegionMode((on) => !on);
              setBox(null);
            }}
          >
            <SquareDashedMousePointer size={16} aria-hidden /> Select a region
          </button>
        ) : null}
      </div>
      <div ref={scrollRef} className="ws-scroll" tabIndex={0} role="region" aria-label="PDF page">
        <div ref={sheetRef} className="ws-sheet">
          <canvas ref={canvasRef} aria-hidden="true" />
          <div ref={textRef} className="ws-text" />
          {regionMode ? (
            <div
              className="ws-region"
              data-testid="region-layer"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = point(e);
                setBox(null);
              }}
              onPointerMove={(e) => dragRef.current && setBox(boxFrom(dragRef.current, point(e)))}
              onPointerUp={endDrag}
              onPointerCancel={() => {
                dragRef.current = null;
                setBox(null);
              }}
            >
              {box ? (
                <div
                  className="ws-region-box"
                  style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
