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

### 2. Product Management (CRUD, Search, Filter & Sort)

- **Prompt Summary:**
  > "Implement pure product business logic (`productService.js`) and the Products management UI (`productsView.js`) supporting Add, Edit, Delete, live search, category filtering, price/stock sorting, duplicate SKU prevention, and active-order delete protection."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/services/productService.js
  const hasActiveOrderReference = (state.orders || []).some((order) => {
    if (order.status === ORDER_STATUSES.CANCELLED) {
      return false;
    }
    return Array.isArray(order.items) && order.items.some((line) => line.productId === productId);
  });
  ```

- **Human Modifications:**
  - Verified that `sku` inputs are trimmed and normalized to uppercase before duplicate checks so values like `" sku-101 "` and `"SKU-101"` are treated identically.
  - Confirmed that `updateProduct()` only appends a `stockHistory` record when the numeric `stock` value actually changes, avoiding noisy logs when editing only a product's name or price.

- **How I Tested:**
  - Added a new product via the modal form and verified it appeared immediately in the table, `Activity Log`, and `LocalStorage`.
  - Tested validation rules by submitting an existing SKU, empty fields, negative price, and negative stock—confirming inline errors appeared and invalid data was blocked.
  - Tested live search (by name and SKU), category dropdown filtering, and sorting by price and stock.
  - Attempted to delete a product referenced in an active order (blocked with an error toast) versus a product without active orders (deleted cleanly after confirmation), then refreshed the page to verify persistence.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** During review, re-rendering the entire Products view on every store update risked resetting active search/filter inputs if not preserved carefully.
  - **Fix:** Kept active filter state (`search`, `category`, `sortBy`) synchronized with the view renderer so table updates preserve the user's current search and filter selections.