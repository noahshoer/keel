import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { initCore } from "./core";
import * as diag from "./diag";
import { installTextSize } from "./shell/textSize";
import { applyTheme, savedTheme } from "./shell/theme";
import "./styles/app.css";

const container = document.getElementById("root");
if (container === null) {
  throw new Error('Keel: index.html has no element with id "root" to mount into.');
}

// The saved theme before anything paints.
applyTheme(savedTheme());
// The iPhone's text size, so rows that reflow at larger sizes do from the first paint.
installTextSize(document, window);
// Diagnostics first, so a failure loading the wasm is logged when they're on.
await diag.init();
// keel-core (wasm) must be loaded before anything renders that calls it.
await initCore();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
