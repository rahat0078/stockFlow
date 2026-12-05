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


### 3. Inventory Management & Stock Tracking

- **Prompt Summary:**
  > "Implement inventory overview calculations, stock increase/decrease adjustments with negative-stock prevention, low-stock threshold updates, stock movement history, and the Inventory view with layout and store wiring."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/services/inventoryService.js
  const nextStock = previousStock + delta;
  if (nextStock < 0) {
    return {
      ok: false,
      error: `Cannot decrease stock by ${parsedQty}; only ${previousStock} unit(s) available for "${product.name}".`
    };
  }
  ```

- **Human Modifications:**
  - Verified that stock status classifications (`Out of Stock`, `Low Stock`, `In Stock`) align consistently across summary cards, table badges, and status filters.
  - Confirmed that stock adjustments and threshold edits append accurate audit entries to `stockHistory` and `activities` without altering unrelated product metadata.

- **How I Tested:**
  - Checked `In Stock`, `Low Stock`, and `Out of Stock` badge states and summary counts against current product stock and thresholds.
  - Tested stock increase (`+`) and decrease (`-`) via the adjustment modal with a valid reason, verifying live stock preview, updated stock counts, and new entries in stock movement history.
  - Attempted to decrease stock beyond available units to confirm negative-stock prevention blocks the operation cleanly without mutating state.
  - Updated a product's low-stock threshold, refreshed the page, and verified persistence in `LocalStorage`.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** A stock adjustment could be submitted with an empty or whitespace-only reason if not explicitly guarded, making stock movement logs less informative.
  - **Fix:** Enforced required non-empty reason validation in `adjustStock()` with inline form error feedback before updating state.

  ### 4. Order Management: Order Creation

- **Prompt Summary:**
  > "Implement order validation and atomic order creation (`orderService.js`) plus the Orders view and dynamic multi-item Create Order modal (`ordersView.js`) with stock availability checks, price snapshots, and layout/store wiring."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/services/orderService.js
  for (const [productId, totalRequestedQty] of requestedByProduct.entries()) {
    const product = productMap.get(productId);
    const availableStock = Number(product.stock) || 0;
    if (totalRequestedQty > availableStock) {
      errors.stock = `Insufficient stock for "${product.name}" (${product.sku}): requested ${totalRequestedQty}, available ${availableStock}.`;
    }
  }
  ```

- **Human Modifications:**
  - Verified that multi-item orders aggregate quantities per product before stock checks and snapshot `unitPrice` on each line item so later product price edits do not alter historical orders.
  - Checked that order creation updates `orders`, `products` stock, `stockHistory`, and `activities` consistently in a single state update.

- **How I Tested:**
  - Created an order with multiple product lines in the modal and verified live subtotal/total calculation, `Pending` order status, and automatic stock deduction across `Products` and `Inventory`.
  - Attempted to place an order where one line item exceeded available stock and confirmed creation was rejected with no partial stock deduction on other items.
  - Updated a product's price after order creation and verified the existing order's historical `unitPrice` and `totalAmount` remained unchanged across page reloads.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** Selecting the same product across two separate line items in the modal could bypass per-row stock checks if combined quantity exceeded available stock.
  - **Fix:** Aggregated requested quantities by `productId` during validation (`requestedByProduct`) before approving the order or deducting stock.

  ### 5. Order Management: Lifecycle, Cancellation & Stock Restoration

- **Prompt Summary:**
  > "Implement order search and status filtering, controlled status transitions, completed-order immutability, automatic stock restoration on cancellation with duplicate-cancellation prevention, and the Order Details modal and lifecycle actions."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/services/orderService.js
  if (order.status === ORDER_STATUSES.COMPLETED) {
    return {
      ok: false,
      error: 'Completed orders cannot be cancelled.'
    };
  }
  if (order.status === ORDER_STATUSES.CANCELLED || order.stockRestored === true) {
    return {
      ok: false,
      error: 'Order is already cancelled and stock has already been restored.'
    };
  }
  ```

- **Human Modifications:**
  - Verified that `Completed` and `Cancelled` orders restrict invalid transitions in both service logic and UI controls, while `stockRestored` prevents double stock addition on repeated cancellation attempts.
  - Checked that cancelling an order records restoration entries in `stockHistory` and an audit entry in `activities` within a single state update.

- **How I Tested:**
  - Filtered and searched orders by ID, customer name, product, and status, then opened the Order Details modal to verify line-item price snapshots and totals.
  - Moved an order through allowed status transitions (`Pending -> Processing -> Completed`) and verified `Completed` orders block cancellation and status changes.
  - Cancelled an active order, confirmed product stock increased back to expected levels with `stockHistory` and `activities` logs, tested duplicate cancellation prevention, and refreshed the page to verify persistence.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** Route-level re-renders on store updates could close or disrupt an open Order Details modal if UI state was not isolated cleanly.
  - **Fix:** Kept modal rendering independent of background list refreshes and verified lifecycle actions update the state and table cleanly without stale UI references.


  ### 6. Persistent Activity Log & Audit Feed

- **Prompt Summary:**
  > "Implement the `activityService.js` normalization, filtering, and recording module, standardize activity logging across product, inventory, and order lifecycle services, and build `activityView.js` with layout and store wiring."

- **AI-Generated Code Snippet Used:**
  ```javascript
  // src/js/services/activityService.js
  export function normalizeActivityCategory(rawCategory, rawType = '') {
    const upperCat = String(rawCategory || '').trim().toUpperCase();
    if (CATEGORY_LABELS[upperCat]) {
      return upperCat;
    }
    const upperType = String(rawType || '').trim().toUpperCase();
    return ACTION_TO_CATEGORY[upperType] || ACTIVITY_CATEGORIES.PRODUCT;
  }
  ```

- **Human Modifications:**
  - Verified that activity entries generated across `productService.js`, `inventoryService.js`, and `orderService.js` carry consistent categories, readable descriptions, and valid timestamps without duplicate logs per action.
  - Confirmed `normalizeActivityCategory()` safely maps legacy or mixed-case types/categories so older seeded or stored items render cleanly without errors.

- **How I Tested:**
  - Triggered product create/edit/delete, stock increase/decrease and threshold edits, order creation, order status updates, and order cancellations, then verified each event appeared in `Activity Log` in chronological order.
  - Tested category filtering and keyword search (by order ID, SKU, product name, and description) and verified all entries persisted in `LocalStorage` across page reloads.

- **Incorrect / Suboptimal AI Suggestion & How I Handled It:**
  - **Issue:** Inconsistent activity shapes or unnormalized category keys across modules could cause filter mismatches or missing labels on older records.
  - **Fix:** Centralized entry construction (`buildActivityEntry`) and category normalization (`normalizeActivityCategory`) in `activityService.js` with safe fallbacks.