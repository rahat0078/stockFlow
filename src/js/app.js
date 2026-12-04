/**
 * StockFlow entry point (ES Module).
 * Milestone 01: Minimal initialization check only.
 */

function initializeFoundation() {
  const statusElement = document.getElementById('app-status');

  if (!statusElement) {
    console.warn('Status element (#app-status) was not found in the DOM.');
    return;
  }

  statusElement.textContent = 'ES module entry point (src/js/app.js) loaded successfully.';
}

document.addEventListener('DOMContentLoaded', initializeFoundation);