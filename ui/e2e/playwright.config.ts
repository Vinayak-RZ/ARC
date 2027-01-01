import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch:
    /(resizable-panels|digital-studio|digital-timing|digital-seq|studio-(layout|wire-selection|step-results|resize-wires|r5|r6|r7|r8|r9)|circuit-sandbox|circuit-import|problem-r9|problem-drawing|navigation|signals-parity|signals-workspace|setup-guide|control-blocks|studio-switch|explore|lessons-all|run-again|palette|server-down|reference|solve|practice|formula-sheet|practice-paper|bench|measure|converter-play|rectify-play|invert-play|lines-play|control-live|appearance|learn|labs|home-packs|collab-lab|collab-rlc-revision|independent-full-collab-loop|syllabus-collab|signals-studio|signals-bench|signals-music|revision-map|ui-polish|workspaces|documents|studios-hover|share-link|motor|machines|machines-others)\.spec\.ts/,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  use: {
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
});
