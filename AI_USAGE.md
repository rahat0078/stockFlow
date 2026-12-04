# AI Usage Documentation — StockFlow

## Overview

- **AI Assistant Used:** Google Gemini, ChatGPT
- **Purpose of AI Assistance:** Architectural planning, modular JavaScript implementation, Tailwind CSS 4 + DaisyUI 5 UI structuring, edge-case validation, and debugging support.
- **Human Developer Responsibilities:** Designing prompts, reviewing and understanding every line of generated code, manually creating/organizing files, testing features and edge cases in the browser/DevTools, and fixing architectural or logic discrepancies.

---

## Prompt & Implementation Log

### 1. Data Architecture & Centralized State Store

- **Prompt Summary:**
  > "Build a centralized state store (`store.js`), LocalStorage persistence wrapper (`storage.js`), constants (`constants.js`), and initial seed data (`seed.js`) for StockFlow, keeping data management strictly separated from DOM manipulation."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/core/store.js
  export function setState(updater) {
    const draft = cloneData(currentState);
    const nextState = typeof updater === 'function' ? updater(draft) : updater;
    currentState = cloneData(nextState);
    saveState(currentState);
    notifyListeners();
    return getState();
  }
  ```

- **Human Modifications:**
  - Verified storage key naming consistency between `constants.js` and `storage.js` so state initialization and reset operations target a single source of truth.
  - Reviewed and confirmed strict separation of concerns (no DOM selectors or UI rendering inside `store.js` or `storage.js`).

- **How I Tested:**
  - Inspected `DevTools > Application > Local Storage` on initial load to confirm `products`, `orders`, `stockHistory`, and `activities` were seeded properly.
  - Tested corrupted JSON recovery by setting malformed JSON (`{bad-json`) in LocalStorage, reloading the page, and verifying the app recovered cleanly to default seed data without runtime errors.
  - Executed `resetStore()` via DevTools Console and verified `getState().products[0].stock` restored cleanly to `24`.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** Initial state handling did not explicitly guard against malformed LocalStorage strings or missing top-level collections if storage was manually altered.
  - **Fix:** Ensured `loadState()` wraps `JSON.parse()` in a `try/catch` block and validates expected top-level arrays before falling back to `createSeedState()`, preventing runtime crashes.
 