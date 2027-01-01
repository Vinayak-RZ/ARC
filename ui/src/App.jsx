import { lazy, Suspense } from "react";
import { renderSlot } from "./slots/registry.js";
import { closeSteps, loadSteps, useFirstStart } from "./onboarding/firstStart.js";
import "./slots/root.jsx";

// If the steps cannot load, Arc opens without them.
const FirstStart = lazy(() => loadSteps().catch(() => (closeSteps(), { default: () => null })));
const waiting = <div data-subject="circuits" style={{ minHeight: "100dvh", background: "var(--bg)" }} aria-busy="true" />;

export default function App() {
  const steps = useFirstStart();
  if (steps === "closed") return renderSlot("root");
  return <Suspense fallback={waiting}>{steps === "open" ? <FirstStart /> : waiting}</Suspense>;
}
