/**
 * StockFlow Application Entry Point (ES6+ Module).
 * Initializes store, mounts layout, and re-renders active view on state changes.
 */

import { initStore, subscribe } from './core/store.js';
import { initLayout, renderActiveRoute } from './ui/components/layout.js';

function bootstrapApp() {
  initStore();
  initLayout();

  subscribe(() => {
    renderActiveRoute();
  });
}

document.addEventListener('DOMContentLoaded', bootstrapApp);