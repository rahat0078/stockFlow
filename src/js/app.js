/**
 * StockFlow Application Entry Point (ES6+ Module).
 * Milestone 02: Initializes the UI layout shell without business logic.
 */

import { initLayout } from './ui/components/layout.js';

function bootstrapApp() {
  initLayout();
}

document.addEventListener('DOMContentLoaded', bootstrapApp);