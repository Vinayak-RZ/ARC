import { cpSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** pdf.js loads image decoders, CMaps and standard fonts by URL, so they ship beside the bundle. */
const pdfjsAssets = {
  name: "pdfjs-assets",
  apply: "build",
  closeBundle() {
    for (const dir of ["wasm", "cmaps", "standard_fonts"]) {
      cpSync(`node_modules/pdfjs-dist/${dir}`, `dist/assets/pdfjs/${dir}`, { recursive: true });
    }
  },
};

export default defineConfig({
  plugins: [react(), pdfjsAssets],
  server: { host: "127.0.0.1", port: 5173 },
});
