import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./explore/kit/explore.css"; // stays ahead of the others: some of its rules are meant to lose to theirs
import "./tokens.css";
import "./shell/splitter.css";
import "./polish.css";
import "./revamp.css";
import "./bc-system.css";
import "./fonts.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
