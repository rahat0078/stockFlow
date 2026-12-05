/**
 * Inventory management view (DOM rendering, stock adjustment modal,
 * threshold updates, and stock movement history).
 */

import { getState } from '../../core/store.js';
import {
  adjustStock,
  getInventoryOverview,
  getStockHistory,
  updateLowStockThreshold
} from '../../services/inventoryService.js';
import { escapeHtml, formatDate } from '../../utils/formatters.js';
import { clearFormErrors, setFieldError } from '../../utils/validators.js';
import {
  renderEmptyState,
  renderStockBadge,
  renderTableShell
} from '../components/common.js';
import { closeModal, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const inventoryFilterState = {
  search: '',
  statusFilter: 'ALL',
  historyProductId: 'ALL',
  historyType: 'ALL'
};

let boundContainer = null;

function buildAdjustStockFormHtml(product, defaultMode = 'increase') {
  const safeName = escapeHtml(product.name);
  const safeSku = escapeHtml(product.sku);
  const currentStock = Number(product.stock) || 0;
  const isIncrease = defaultMode === 'increase';

  return `
    <form id="stock-adjust-form" class="space-y-3" novalidate>
      <div class="p-3 rounded-box bg-base-200/60 flex items-center justify-between gap-2 text-sm">
        <div>
          <p class="font-semibold">${safeName}</p>
          <p class="text-xs text-base-content/65 font-mono">${safeSku}</p>
        </div>
        <div class="text-right">
          <p class="text-xs text-base-content/65">Current Stock</p>
          <p id="adjust-current-stock" class="font-bold text-base">${currentStock}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="form-control">
          <label class="label py-1" for="adjust-mode">
            <span class="label-text font-medium">Adjustment Type *</span>
          </label>
          <select id="adjust-mode" name="mode" class="select select-bordered w-full">
            <option value="increase" ${isIncrease ? 'selected' : ''}>Increase Stock (+)</option>
            <option value="decrease" ${!isIncrease ? 'selected' : ''}>Decrease Stock (-)</option>
          </select>
        </div>

        <div class="form-control">
          <label class="label py-1" for="adjust-quantity">
            <span class="label-text font-medium">Quantity *</span>
          </label>
          <input
            id="adjust-quantity"
            name="quantity"
            type="number"
            min="1"
            step="1"
            value="1"
            class="input input-bordered w-full"
            required
          />
        </div>
      </div>

      <div class="form-control">
        <label class="label py-1" for="adjust-reason">
          <span class="label-text font-medium">Reason *</span>
        </label>
        <input
          id="adjust-reason"
          name="reason"
          type="text"
          list="stock-reason-presets"
          placeholder="e.g., Restock shipment, Damaged item, Cycle count"
          class="input input-bordered w-full"
          required
        />
        <datalist id="stock-reason-presets">
          <option value="Supplier restock received"></option>
          <option value="Damaged or defective unit removed"></option>
          <option value="Warehouse cycle count adjustment"></option>
          <option value="Returned item restocked"></option>
        </datalist>
      </div>

      <div class="p-3 rounded-box border border-base-300 flex items-center justify-between text-sm">
        <span class="text-base-content/70">Projected Stock After Save:</span>
        <span id="adjust-projected-stock" class="font-bold">${currentStock + (isIncrease ? 1 : -1)}</span>
      </div>

      <p id="adjust-form-error" class="text-error text-xs hidden"></p>
    </form>
  `;
}

function updateProjectedStockPreview(formEl, currentStock) {
  const modeSelect = formEl.querySelector('[name="mode"]');
  const qtyInput = formEl.querySelector('[name="quantity"]');
  const previewEl = formEl.querySelector('#adjust-projected-stock');
  if (!modeSelect || !qtyInput || !previewEl) {
    return;
  }

  const qty = Number(qtyInput.value);
  const validQty = Number.isInteger(qty) && qty > 0 ? qty : 0;
  const projected = modeSelect.value === 'increase'
    ? currentStock + validQty
    : currentStock - validQty;

  previewEl.textContent = String(projected);
  previewEl.classList.toggle('text-error', projected < 0);
  previewEl.classList.toggle('text-success', projected >= 0);
}

function openAdjustStockModal(product, defaultMode = 'increase') {
  const currentStock = Number(product.stock) || 0;
  const footerHtml = `
    <button type="button" data-modal-close class="btn btn-ghost btn-sm">Cancel</button>
    <button type="submit" form="stock-adjust-form" class="btn btn-primary btn-sm">Save Adjustment</button>
  `;

  openModal({
    title: `Adjust Stock — ${product.name}`,
    bodyHtml: buildAdjustStockFormHtml(product, defaultMode),
    footerHtml,
    sizeClass: 'max-w-lg'
  });

  const formEl = document.getElementById('stock-adjust-form');
  if (!formEl) {
    return;
  }

  const modeSelect = formEl.querySelector('[name="mode"]');
  const qtyInput = formEl.querySelector('[name="quantity"]');
  const reasonInput = formEl.querySelector('[name="reason"]');

  modeSelect?.addEventListener('change', () => updateProjectedStockPreview(formEl, currentStock));
  qtyInput?.addEventListener('input', () => updateProjectedStockPreview(formEl, currentStock));
  updateProjectedStockPreview(formEl, currentStock);

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    clearFormErrors(formEl);

    const generalError = formEl.querySelector('#adjust-form-error');
    if (generalError) {
      generalError.textContent = '';
      generalError.classList.add('hidden');
    }

    const result = adjustStock({
      productId: product.id,
      mode: modeSelect?.value,
      quantity: qtyInput?.value,
      reason: reasonInput?.value
    });

    if (!result.ok) {
      if (result.errors?.quantity) {
        setFieldError(qtyInput, result.errors.quantity);
      }
      if (result.errors?.reason) {
        setFieldError(reasonInput, result.errors.reason);
      }
      if (result.errors?._form && generalError) {
        generalError.textContent = result.errors._form;
        generalError.classList.remove('hidden');
      }
      showToast(result.error || 'Could not adjust stock.', 'error');
      return;
    }

    closeModal();
    showToast(
      `Stock updated for "${product.name}" (${result.previousStock} -> ${result.newStock}).`,
      'success'
    );
  });
}

function handleThresholdSave(productId) {
  if (!boundContainer) {
    return;
  }

  const inputEl = boundContainer.querySelector(`[data-threshold-input="${productId}"]`);
  if (!inputEl) {
    return;
  }

  const outcome = updateLowStockThreshold(productId, inputEl.value);
  if (!outcome.ok) {
    showToast(outcome.error, 'error');
    return;
  }

  showToast(`Low-stock threshold updated to ${outcome.threshold}.`, 'success');
}

function renderSummaryCards(summary) {
  return `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="stat bg-base-100 border border-base-300 rounded-box p-4">
        <div class="stat-title text-xs">Total Stock Units</div>
        <div class="stat-value text-2xl">${summary.totalUnits}</div>
        <div class="stat-desc text-xs">${summary.totalProducts} tracked products</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4">
        <div class="stat-title text-xs">In Stock</div>
        <div class="stat-value text-2xl text-success">${summary.inStockCount}</div>
        <div class="stat-desc text-xs">Above threshold</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4">
        <div class="stat-title text-xs">Low Stock</div>
        <div class="stat-value text-2xl text-warning">${summary.lowStockCount}</div>
        <div class="stat-desc text-xs">At or below threshold</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4">
        <div class="stat-title text-xs">Out of Stock</div>
        <div class="stat-value text-2xl text-error">${summary.outOfStockCount}</div>
        <div class="stat-desc text-xs">Zero units available</div>
      </div>
    </div>
  `;
}

function renderInventoryRows(items) {
  return items
    .map((item) => {
      const safeId = escapeHtml(item.id);
      return `
        <tr>
          <td>
            <div class="font-semibold">${escapeHtml(item.name)}</div>
            <div class="text-xs text-base-content/55">${escapeHtml(item.category || '')}</div>
          </td>
          <td>
            <span class="badge badge-outline badge-sm font-mono">${escapeHtml(item.sku)}</span>
          </td>
          <td class="font-bold text-base">${item.stock}</td>
          <td>
            <div class="inline-flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                step="1"
                value="${item.lowStockThreshold}"
                data-threshold-input="${safeId}"
                aria-label="Low-stock threshold for ${escapeHtml(item.name)}"
                class="input input-bordered input-xs w-20"
              />
              <button
                type="button"
                data-action="save-threshold"
                data-product-id="${safeId}"
                class="btn btn-ghost btn-xs border border-base-300"
              >
                Save
              </button>
            </div>
          </td>
          <td>
            ${renderStockBadge(item.stock, item.lowStockThreshold)}
          </td>
          <td class="text-right">
            <div class="inline-flex items-center gap-1.5">
              <button
                type="button"
                data-action="adjust"
                data-mode="increase"
                data-product-id="${safeId}"
                class="btn btn-xs btn-outline btn-success"
              >
                + Add
              </button>
              <button
                type="button"
                data-action="adjust"
                data-mode="decrease"
                data-product-id="${safeId}"
                class="btn btn-xs btn-outline btn-warning"
              >
                - Deduct
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderHistoryRows(entries) {
  return entries
    .map((entry) => {
      const delta = Number(entry.quantityChange) || 0;
      const deltaFormatted = delta > 0 ? `+${delta}` : `${delta}`;
      const deltaBadgeClass = entry.type === 'increase' ? 'badge-success' : 'badge-warning';

      return `
        <tr>
          <td>
            <div class="font-medium">${escapeHtml(entry.productName)}</div>
            <div class="text-xs text-base-content/55 font-mono">${escapeHtml(entry.sku || entry.productId)}</div>
          </td>
          <td>
            <span class="badge ${deltaBadgeClass} badge-sm font-mono">${deltaFormatted}</span>
          </td>
          <td class="text-sm font-mono">
            ${Number(entry.previousStock)} -> ${Number(entry.newStock)}
          </td>
          <td class="text-sm">${escapeHtml(entry.reason || '—')}</td>
          <td class="text-xs text-base-content/70 whitespace-nowrap">${escapeHtml(formatDate(entry.timestamp))}</td>
        </tr>
      `;
    })
    .join('');
}

function renderSectionsOnly(container) {
  const summaryEl = container?.querySelector('#inventory-summary-cards');
  const tableWrapper = container?.querySelector('#inventory-table-wrapper');
  const historyWrapper = container?.querySelector('#stock-history-wrapper');
  if (!summaryEl || !tableWrapper || !historyWrapper) {
    return;
  }

  const state = getState();
  const overview = getInventoryOverview(
    {
      search: inventoryFilterState.search,
      statusFilter: inventoryFilterState.statusFilter
    },
    state
  );

  summaryEl.innerHTML = renderSummaryCards(overview.summary);

  const hasFilters =
    Boolean(inventoryFilterState.search.trim()) || inventoryFilterState.statusFilter !== 'ALL';

  const inventoryEmptyHtml = renderEmptyState({
    title: overview.summary.totalProducts === 0 ? 'No products in inventory' : 'No matching inventory items',
    description:
      overview.summary.totalProducts === 0
        ? 'Create products first to monitor and adjust inventory stock.'
        : 'Try clearing your search query or switching the stock status filter.',
    actionHtml: hasFilters
      ? `<button type="button" data-action="reset-filters" class="btn btn-sm btn-outline">Reset Filters</button>`
      : ''
  });

  tableWrapper.innerHTML = renderTableShell({
    headers: ['Product', 'SKU', 'Current Stock', 'Low-Stock Threshold', 'Status', 'Adjust Stock'],
    bodyHtml: renderInventoryRows(overview.items),
    emptyStateHtml: inventoryEmptyHtml
  });

  const historyEntries = getStockHistory(
    {
      productId: inventoryFilterState.historyProductId,
      typeFilter: inventoryFilterState.historyType
    },
    state
  );

  const historyEmptyHtml = renderEmptyState({
    title: 'No stock movements recorded',
    description: 'Stock increases, deductions, and order adjustments will appear here.'
  });

  historyWrapper.innerHTML = renderTableShell({
    headers: ['Product', 'Change', 'Stock Flow', 'Reason', 'Timestamp'],
    bodyHtml: renderHistoryRows(historyEntries),
    emptyStateHtml: historyEmptyHtml
  });
}

function bindInventoryControls(container) {
  const searchInput = container.querySelector('#inventory-search-input');
  const statusSelect = container.querySelector('#inventory-status-filter');
  const historyProductSelect = container.querySelector('#history-product-filter');
  const historyTypeSelect = container.querySelector('#history-type-filter');

  searchInput?.addEventListener('input', (event) => {
    inventoryFilterState.search = event.target.value;
    renderSectionsOnly(container);
  });

  statusSelect?.addEventListener('change', (event) => {
    inventoryFilterState.statusFilter = event.target.value;
    renderSectionsOnly(container);
  });

  historyProductSelect?.addEventListener('change', (event) => {
    inventoryFilterState.historyProductId = event.target.value;
    renderSectionsOnly(container);
  });

  historyTypeSelect?.addEventListener('change', (event) => {
    inventoryFilterState.historyType = event.target.value;
    renderSectionsOnly(container);
  });
}

function handleInventoryClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) {
    return;
  }

  const action = actionEl.dataset.action;

  if (action === 'reset-filters') {
    inventoryFilterState.search = '';
    inventoryFilterState.statusFilter = 'ALL';
    renderInventoryView(boundContainer);
    return;
  }

  const productId = actionEl.dataset.productId;
  if (!productId) {
    return;
  }

  if (action === 'save-threshold') {
    handleThresholdSave(productId);
    return;
  }

  if (action === 'adjust') {
    const product = (getState().products || []).find((item) => item.id === productId);
    if (product) {
      const mode = actionEl.dataset.mode === 'decrease' ? 'decrease' : 'increase';
      openAdjustStockModal(product, mode);
    }
  }
}

function renderProductFilterOptions(products, selectedId) {
  const options = (products || []).map((product) => {
    const selected = product.id === selectedId ? 'selected' : '';
    return `<option value="${escapeHtml(product.id)}" ${selected}>${escapeHtml(product.name)} (${escapeHtml(product.sku)})</option>`;
  });
  return `<option value="ALL" ${selectedId === 'ALL' ? 'selected' : ''}>All Products</option>${options.join('')}`;
}

export function renderInventoryView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleInventoryClick);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleInventoryClick);
    boundContainer = container;
  }

  const products = getState().products || [];

  container.innerHTML = `
    <section class="space-y-6">
      <div id="inventory-summary-cards"></div>

      <div class="card bg-base-100 border border-base-300 shadow-sm">
        <div class="card-body p-4 flex flex-col sm:flex-row gap-3">
          <input
            id="inventory-search-input"
            type="search"
            value="${escapeHtml(inventoryFilterState.search)}"
            placeholder="Search inventory by product name or SKU..."
            aria-label="Search inventory by name or SKU"
            class="input input-bordered input-sm flex-1"
          />

          <select
            id="inventory-status-filter"
            aria-label="Filter inventory by stock status"
            class="select select-bordered select-sm sm:w-52"
          >
            <option value="ALL" ${inventoryFilterState.statusFilter === 'ALL' ? 'selected' : ''}>All Stock Statuses</option>
            <option value="LOW_STOCK" ${inventoryFilterState.statusFilter === 'LOW_STOCK' ? 'selected' : ''}>Low Stock</option>
            <option value="OUT_OF_STOCK" ${inventoryFilterState.statusFilter === 'OUT_OF_STOCK' ? 'selected' : ''}>Out of Stock</option>
            <option value="IN_STOCK" ${inventoryFilterState.statusFilter === 'IN_STOCK' ? 'selected' : ''}>In Stock</option>
          </select>
        </div>
      </div>

      <div id="inventory-table-wrapper"></div>

      <div class="space-y-3 pt-2">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 class="text-lg font-bold">Stock Movement History</h2>
            <p class="text-xs text-base-content/65">Audit trail of stock increases, deductions, and reasons</p>
          </div>

          <div class="flex flex-wrap gap-2">
            <select
              id="history-product-filter"
              aria-label="Filter movement history by product"
              class="select select-bordered select-xs"
            >
              ${renderProductFilterOptions(products, inventoryFilterState.historyProductId)}
            </select>

            <select
              id="history-type-filter"
              aria-label="Filter movement history by adjustment type"
              class="select select-bordered select-xs"
            >
              <option value="ALL" ${inventoryFilterState.historyType === 'ALL' ? 'selected' : ''}>All Movements</option>
              <option value="increase" ${inventoryFilterState.historyType === 'increase' ? 'selected' : ''}>Increases (+)</option>
              <option value="decrease" ${inventoryFilterState.historyType === 'decrease' ? 'selected' : ''}>Decreases (-)</option>
            </select>
          </div>
        </div>

        <div id="stock-history-wrapper"></div>
      </div>
    </section>
  `;

  bindInventoryControls(container);
  renderSectionsOnly(container);
}