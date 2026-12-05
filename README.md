# StockFlow — Smart Inventory & Order Management System

StockFlow is a client-side inventory and order management web application built with **HTML5**, **Tailwind CSS 4**, **DaisyUI 5**, and **Vanilla JavaScript (ES6+ Native Modules)**, using browser **`LocalStorage`** for client-side state persistence. It follows a modular architecture that separates UI views and components from business services, centralized state management, seed data, and shared utilities.

---

## Key Features

- **Product Catalog Management:** Create, read, update, and delete products with SKU format and uniqueness checks, category filtering, live search by name or SKU, price and stock sorting, and protection against deleting products referenced in active or completed orders.
- **Inventory & Stock Tracking:** View summary counts (`Total Stock Units`, `In Stock`, `Low Stock`, `Out of Stock`), increase or decrease stock quantities with required adjustment reasons and live projected-stock previews, enforce negative-stock prevention, configure low-stock thresholds, and filter stock movement history.
- **Order Creation & Price Snapshots:** Create multi-item customer orders with live line subtotals and order totals, validate requested quantities across duplicate or split product rows against available stock before mutation, deduct stock atomically in a single state update, and snapshot historical `unitPrice` and `lineTotal` values.
- **Order Lifecycle & Stock Restoration:** Search and filter orders by status (`Pending`, `Processing`, `Completed`, `Cancelled`), inspect line-item details in a modal, transition statuses along permitted paths, lock `Completed` orders against cancellation or status changes, and restore stock once on cancellation (`stockRestored`) with duplicate-cancellation protection.
- **Persistent Activity Log:** Record, normalize, search, and filter chronological audit entries across product actions, inventory and threshold adjustments, order creation, order status transitions, and order cancellations with `LocalStorage` persistence.
- **Analytics Dashboard:** Compute real-time metrics from store state—including `Total Products`, `Total Orders`, `Total Revenue` (excluding cancelled orders), `Low-Stock Alerts` prioritized by urgency, `Top-Selling Products` aggregated from non-cancelled order line items, and `Recent Orders`.

---

## Architecture & Folder Structure

StockFlow separates concerns across dedicated layers so DOM rendering stays independent of state persistence and business rules:

- **`src/js/core/`:** Centralized state store (`store.js`) and fault-tolerant `LocalStorage` persistence (`storage.js`) with seed fallback and invalid-JSON recovery.
- **`src/js/services/`:** Pure business logic modules (`productService.js`, `inventoryService.js`, `orderService.js`, `activityService.js`, and `analyticsService.js`) with no direct DOM manipulation.
- **`src/js/ui/`:** Navigation shell and shared components (`layout.js`, `modal.js`, `toast.js`, `common.js`) plus page views (`dashboardView.js`, `productsView.js`, `inventoryView.js`, `ordersView.js`, `activityView.js`).
- **`src/js/utils/`:** Shared domain constants (`constants.js`), formatting and HTML escaping helpers (`formatters.js`), and input/form validators (`validators.js`).
- **`src/data/` & `src/css/` & `dist/`:** Initial seed data (`seed.js`), Tailwind CSS 4 + DaisyUI 5 entry stylesheet (`input.css`), and compiled CSS output (`dist/styles.css`).

```text
stockflow/
├── index.html
├── package.json
├── README.md
├── AI_USAGE.md
├── .gitignore
├── src/
│   ├── css/
│   │   └── input.css
│   ├── data/
│   │   └── seed.js
│   └── js/
│       ├── app.js
│       ├── core/
│       │   ├── storage.js
│       │   └── store.js
│       ├── services/
│       │   ├── activityService.js
│       │   ├── analyticsService.js
│       │   ├── inventoryService.js
│       │   ├── orderService.js
│       │   └── productService.js
│       ├── ui/
│       │   ├── components/
│       │   │   ├── common.js
│       │   │   ├── layout.js
│       │   │   ├── modal.js
│       │   │   └── toast.js
│       │   └── views/
│       │       ├── activityView.js
│       │       ├── dashboardView.js
│       │       ├── inventoryView.js
│       │       ├── ordersView.js
│       │       └── productsView.js
│       └── utils/
│           ├── constants.js
│           ├── formatters.js
│           └── validators.js
└── dist/
    └── styles.css
```

---

## Setup & Usage

### Prerequisites

- **Node.js** (v18+ recommended) and **npm** for compiling Tailwind CSS 4 + DaisyUI 5 styles.
- A modern web browser with `LocalStorage` enabled (and optionally a local static HTTP server such as VS Code Live Server or `npx serve`).

### Local Installation & Build

1. Clone the repository and navigate into the project directory:
   ```bash
   git clone https://github.com/rahat0078/stockFlow
   cd stockflow

2. Install dependencies:
   ```bash
   npm install
   ```

3. Compile the stylesheet into `dist/styles.css` (or run in watch mode during development):
   ```bash
   npm run build
   ```
   *(If you use a watch script in `package.json`, run `npm run dev` or `npm run watch` while editing styles.)*

4. Serve `index.html` over a local HTTP server (recommended over `file://` so ES6 modules load cleanly):
   ```bash
   npx serve .
   ```
   Then open the displayed local URL in your browser. On first launch, StockFlow initializes default seed data and persists changes automatically in browser `LocalStorage`.



---

## Documentation

- **`AI_USAGE.md`:** Records prompts, code snippets, human modifications, edge-case testing, and refinements across development milestones.
