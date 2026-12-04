/**
 * StockFlow Application Entry Point (ES6+ Module).
 * Initializes centralized state/persistence and mounts the UI layout shell.
 */

import { initStore } from "./core/store.js";
import { initLayout } from "./ui/components/layout.js";


function bootstrapApp() {
  initStore();
  initLayout();
}

document.addEventListener('DOMContentLoaded', bootstrapApp);