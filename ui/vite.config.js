import { cpSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * pdf.js loads image decoders, CMaps and standard fonts by URL, so they ship beside the bundle.
 * Its Liberation fonts are GPL, so they stay out: for Helvetica and Arial it uses a font of the computer.
 */
const pdfjsAssets = {
  name: "pdfjs-assets",
  apply: "build",
  closeBundle() {
    for (const dir of ["wasm", "cmaps", "standard_fonts"]) {
      cpSync(`node_modules/pdfjs-dist/${dir}`, `dist/assets/pdfjs/${dir}`, { recursive: true, filter: (from) => !/liberation/i.test(from) });
    }
  },
};

export default defineConfig({
  plugins: [react(), pdfjsAssets],
  // motor.html is the poster challenge: its own small page, so a phone gets it at once.
  build: { rollupOptions: { input: { main: "index.html", motor: "motor.html" } } },
  server: { host: "127.0.0.1", port: 5173 },
});
