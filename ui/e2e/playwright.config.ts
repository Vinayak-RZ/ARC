import { defineConfig } from "@playwright/test";

// A new browser on the plain address meets the first-start steps. These tests are a student who skipped them
// before; onboarding.spec.ts is the one that starts with nothing saved. The second address is workspaces.spec.ts.
const servers = [process.env.ARC_UI_URL || "http://127.0.0.1:8765", `http://127.0.0.1:${process.env.ARC_WS_PORT || 8791}`];
const skipped = [{ name: "arc-profile", value: JSON.stringify({ name: "", semester: null, favourites: [] }) }];

export default defineConfig({
  testDir: ".",
  testMatch:
    /(resizable-panels|digital-studio|digital-timing|digital-seq|studio-(layout|wire-selection|step-results|resize-wires|r5|r6|r7|r8|r9)|circuit-sandbox|circuit-import|problem-r9|problem-drawing|navigation|signals-parity|signals-workspace|onboarding|control-blocks|studio-switch|explore|lessons-all|run-again|palette|server-down|reference|solve|practice|formula-sheet|practice-paper|bench|measure|converter-play|rectify-play|invert-play|lines-play|control-live|appearance|learn|labs|home-packs|collab-lab|collab-rlc-revision|independent-full-collab-loop|syllabus-collab|signals-studio|signals-bench|signals-music|revision-map|ui-polish|workspaces|documents|studios-hover|share-link|motor|machines)\.spec\.ts/,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  use: {
    headless: true,
    storageState: { cookies: [], origins: servers.map((url) => ({ origin: new URL(url).origin, localStorage: skipped })) },
    viewport: { width: 1280, height: 800 },
  },
});
