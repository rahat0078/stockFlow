/**
 * Orders management view (creation modal, search/status filters,
 * details modal, status transitions, and cancellation flow).
 */

import { getState } from '../../core/store.js';
import {
  cancelOrder,
  createOrder,
  getAllowedOrderTransitions,
  getFilteredOrders,
  updateOrderStatus
} from '../../services/orderService.js';
import { ORDER_STATUS_LIST, ORDER_STATUSES } from '../../utils/constants.js';
import { escapeHtml, formatCurrency, formatDate } from '../../utils/formatters.js';
import { clearFormErrors, setFieldError } from '../../utils/validators.js';
import {
  renderEmptyState,
  renderOrderStatusBadge,
  renderTableShell
} from '../components/common.js';
import { closeModal, confirmAction, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const orderFilterState = {
  search: '',
  status: 'ALL'
};

let boundContainer = null;

function buildProductSelectOptions(products, selectedProductId = '') {
  const placeholder = `<option value="">Select a product...</option>`;
  const options = (products || []).map((product) => {
    const stock = Number(product.stock) || 0;
    const isSelected = product.id === selectedProductId ? 'selected' : '';
    const disabledAttr = stock <= 0 && !isSelected ? 'disabled' : '';
    const stockLabel = stock <= 0 ? 'Out of Stock (0)' : `${stock} in stock`;
    return `
      <option value="${escapeHtml(product.id)}" ${isSelected} ${disabledAttr}>
        ${escapeHtml(product.name)} (${escapeHtml(product.sku)}) — ${formatCurrency(product.price)} [${stockLabel}]
      </option>
    `;
  });

  return placeholder + options.join('');
}

function buildLineItemRowHtml(products, rowIndex, lineData = {}) {
  const selectedId = lineData.productId || '';
  const qty = Number(lineData.quantity) > 0 ? Number(lineData.quantity) : 1;

  return `
    <div
      class="order-line-row p-3 rounded-box border border-base-300 bg-base-200/40 space-y-2"
      data-line-index="${rowIndex}"
    >
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
        <div class="sm:col-span-7 form-control">
          <label class="label py-0.5">
            <span class="label-text text-xs font-medium">Product *</span>
          </label>
          <select
            name="item_product_${rowIndex}"
            data-field="productId"
            class="select select-bordered select-sm w-full"
          >
            ${buildProductSelectOptions(products, selectedId)}
          </select>
        </div>

        <div class="sm:col-span-3 form-control">
          <label class="label py-0.5">
            <span class="label-text text-xs font-medium">Qty *</span>
          </label>
          <input
            type="number"
            name="item_qty_${rowIndex}"
            data-field="quantity"
            min="1"
            step="1"
            value="${qty}"
            class="input input-bordered input-sm w-full"
          />
        </div>

        <div class="sm:col-span-2 flex sm:flex-col items-end justify-between sm:pt-6 gap-1">
          <span
            data-line-subtotal
            class="text-xs font-semibold text-base-content whitespace-nowrap py-1"
          >
            $0.00
          </span>
          <button
            type="button"
            data-remove-line
            aria-label="Remove item row"
            class="btn btn-ghost btn-xs text-error"
          >
            Remove
          </button>
        </div>
      </div>
    </div>
  `;
}

function buildCreateOrderFormHtml(products) {
  return `
    <form id="create-order-form" class="space-y-4" novalidate>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="form-control">
          <label class="label py-1" for="order-customer-name">
            <span class="label-text font-medium">Customer Name *</span>
          </label>
          <input
            id="order-customer-name"
            name="customerName"
            type="text"
            placeholder="e.g., Ayesha Siddiqua"
            class="input input-bordered input-sm w-full"
            required
          />
        </div>

        <div class="form-control">
          <label class="label py-1" for="order-customer-email">
            <span class="label-text font-medium">Customer Email</span>
          </label>
          <input
            id="order-customer-email"
            name="customerEmail"
            type="email"
            placeholder="ayesha@example.com"
            class="input input-bordered input-sm w-full"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="form-control">
          <label class="label py-1" for="order-customer-phone">
            <span class="label-text font-medium">Phone</span>
          </label>
          <input
            id="order-customer-phone"
            name="customerPhone"
            type="text"
            placeholder="+880-1XXX-XXXXXX"
            class="input input-bordered input-sm w-full"
          />
        </div>

        <div class="form-control">
          <label class="label py-1" for="order-notes">
            <span class="label-text font-medium">Order Notes</span>
          </label>
          <input
            id="order-notes"
            name="notes"
            type="text"
            placeholder="Optional delivery note"
            class="input input-bordered input-sm w-full"
          />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-sm font-semibold">Order Line Items *</span>
          <button type="button" id="add-order-line-btn" class="btn btn-outline btn-xs">
            + Add Product Line
          </button>
        </div>

        <div id="order-line-items-container" class="space-y-2">
          ${buildLineItemRowHtml(products, 0)}
        </div>

        <p id="order-items-error" class="text-error text-xs hidden"></p>
      </div>

      <div class="p-3 rounded-box bg-base-200/70 border border-base-300 flex items-center justify-between">
        <span class="text-sm font-semibold">Estimated Order Total</span>
        <span id="order-live-total" class="text-lg font-bold text-primary">$0.00</span>
      </div>

      <p id="order-stock-error" class="text-error text-xs hidden"></p>
    </form>
  `;
}

function recalculateOrderTotals(formEl, products) {
  if (!formEl) {
    return;
  }

  const productMap = new Map((products || []).map((p) => [p.id, p]));
  let grandTotal = 0;

  formEl.querySelectorAll('.order-line-row').forEach((row) => {
    const productSelect = row.querySelector('[data-field="productId"]');
    const qtyInput = row.querySelector('[data-field="quantity"]');
    const subtotalEl = row.querySelector('[data-line-subtotal]');

    const product = productMap.get(productSelect?.value || '');
    const qty = Number(qtyInput?.value);
    const validQty = Number.isInteger(qty) && qty > 0 ? qty : 0;
    const subtotal = product ? Number(product.price) * validQty : 0;

    grandTotal += subtotal;
    if (subtotalEl) {
      subtotalEl.textContent = formatCurrency(subtotal);
    }
  });

  const totalEl = formEl.querySelector('#order-live-total');
  if (totalEl) {
    totalEl.textContent = formatCurrency(grandTotal);
  }
}

function collectOrderFormPayload(formEl) {
  const rows = Array.from(formEl.querySelectorAll('.order-line-row'));
  const items = rows.map((row) => {
    const productSelect = row.querySelector('[data-field="productId"]');
    const qtyInput = row.querySelector('[data-field="quantity"]');
    return {
      productId: productSelect ? productSelect.value : '',
      quantity: qtyInput ? qtyInput.value : ''
    };
  });

  return {
    customerName: formEl.querySelector('[name="customerName"]')?.value || '',
    customerEmail: formEl.querySelector('[name="customerEmail"]')?.value || '',
    customerPhone: formEl.querySelector('[name="customerPhone"]')?.value || '',
    notes: formEl.querySelector('[name="notes"]')?.value || '',
    items
  };
}

function applyOrderFormErrors(formEl, errors = {}) {
  clearFormErrors(formEl);

  const itemsErrorEl = formEl.querySelector('#order-items-error');
  const stockErrorEl = formEl.querySelector('#order-stock-error');
  [itemsErrorEl, stockErrorEl].forEach((el) => {
    if (el) {
      el.textContent = '';
      el.classList.add('hidden');
    }
  });

  if (errors.customerName) {
    setFieldError(formEl.querySelector('[name="customerName"]'), errors.customerName);
  }

  if (errors.items && itemsErrorEl) {
    itemsErrorEl.textContent = errors.items;
    itemsErrorEl.classList.remove('hidden');
  }

  if (errors.stock && stockErrorEl) {
    stockErrorEl.textContent = errors.stock;
    stockErrorEl.classList.remove('hidden');
  }

  const rows = Array.from(formEl.querySelectorAll('.order-line-row'));
  rows.forEach((row, idx) => {
    const productErr = errors[`item_${idx}_product`];
    const qtyErr = errors[`item_${idx}_quantity`];

    if (productErr) {
      setFieldError(row.querySelector('[data-field="productId"]'), productErr);
    }
    if (qtyErr) {
      setFieldError(row.querySelector('[data-field="quantity"]'), qtyErr);
    }
  });
}

function openCreateOrderModal() {
  const products = getState().products || [];
  const footerHtml = `
    <button type="button" data-modal-close class="btn btn-ghost btn-sm">Cancel</button>
    <button type="submit" form="create-order-form" class="btn btn-primary btn-sm">Place Order</button>
  `;

  openModal({
    title: 'Create Customer Order',
    bodyHtml: buildCreateOrderFormHtml(products),
    footerHtml,
    sizeClass: 'max-w-2xl'
  });

  const formEl = document.getElementById('create-order-form');
  const linesContainer = document.getElementById('order-line-items-container');
  const addLineBtn = document.getElementById('add-order-line-btn');
  if (!formEl || !linesContainer) {
    return;
  }

  let nextRowIndex = 1;

  addLineBtn?.addEventListener('click', () => {
    const rowWrapper = document.createElement('div');
    rowWrapper.innerHTML = buildLineItemRowHtml(products, nextRowIndex);
    const newRow = rowWrapper.firstElementChild;
    if (newRow) {
      linesContainer.appendChild(newRow);
      nextRowIndex += 1;
      recalculateOrderTotals(formEl, products);
    }
  });

  linesContainer.addEventListener('click', (event) => {
    const removeBtn = event.target.closest('[data-remove-line]');
    if (!removeBtn) {
      return;
    }
    const rows = linesContainer.querySelectorAll('.order-line-row');
    if (rows.length <= 1) {
      showToast('At least one product line item is required.', 'warning');
      return;
    }
    removeBtn.closest('.order-line-row')?.remove();
    recalculateOrderTotals(formEl, products);
  });

  formEl.addEventListener('input', () => recalculateOrderTotals(formEl, products));
  formEl.addEventListener('change', () => recalculateOrderTotals(formEl, products));
  recalculateOrderTotals(formEl, products);

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    const payload = collectOrderFormPayload(formEl);
    const result = createOrder(payload);

    if (!result.ok) {
      applyOrderFormErrors(formEl, result.errors);
      showToast(
        result.errors.stock || 'Please fix the highlighted order fields.',
        'error'
      );
      return;
    }

    closeModal();
    showToast(
      `Order ${result.order.id} created (${formatCurrency(result.order.totalAmount)}).`,
      'success'
    );
  });
}

function openOrderDetailsModal(orderId) {
  const order = (getState().orders || []).find((item) => item.id === orderId);
  if (!order) {
    showToast('Order details not found.', 'error');
    return;
  }

  const lineRows = (order.items || [])
    .map((line) => {
      const qty = Number(line.quantity) || 0;
      const unitPrice = Number(line.unitPrice) || 0;
      const lineTotal = line.lineTotal !== undefined ? Number(line.lineTotal) : unitPrice * qty;
      return `
        <tr>
          <td>
            <div class="font-medium">${escapeHtml(line.name)}</div>
            <div class="text-xs text-base-content/60 font-mono">${escapeHtml(line.sku || line.productId)}</div>
          </td>
          <td class="text-right font-mono">${qty}</td>
          <td class="text-right">${formatCurrency(unitPrice)}</td>
          <td class="text-right font-semibold">${formatCurrency(lineTotal)}</td>
        </tr>
      `;
    })
    .join('');

  const restorationStatusText = order.stockRestored
    ? 'Yes — stock restored once'
    : order.status === ORDER_STATUSES.CANCELLED
      ? 'Not restored'
      : 'Pending / Active';

  const bodyHtml = `
    <div class="space-y-4 text-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-300">
        <div>
          <p class="text-xs text-base-content/60">Order ID</p>
          <p class="font-mono font-bold text-base">${escapeHtml(order.id)}</p>
          <p class="text-xs text-base-content/60 mt-0.5">Created: ${escapeHtml(formatDate(order.createdAt))}</p>
        </div>
        <div class="text-right">
          ${renderOrderStatusBadge(order.status)}
          <p class="text-xs text-base-content/65 mt-1">Stock Restored: ${escapeHtml(restorationStatusText)}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-box bg-base-200/60">
        <div>
          <p class="text-xs text-base-content/60">Customer</p>
          <p class="font-semibold">${escapeHtml(order.customerName)}</p>
          ${order.customerEmail ? `<p class="text-xs text-base-content/70">${escapeHtml(order.customerEmail)}</p>` : ''}
          ${order.customerPhone ? `<p class="text-xs text-base-content/70">${escapeHtml(order.customerPhone)}</p>` : ''}
        </div>
        <div>
          <p class="text-xs text-base-content/60">Notes &amp; Cancellation Info</p>
          <p class="text-xs text-base-content/80">${escapeHtml(order.notes || 'No order notes')}</p>
          ${
            order.cancellationReason
              ? `<p class="text-xs text-error mt-1">Reason: ${escapeHtml(order.cancellationReason)}</p>`
              : ''
          }
        </div>
      </div>

      <div class="overflow-x-auto border border-base-300 rounded-box">
        <table class="table table-zebra table-sm w-full">
          <thead>
            <tr class="bg-base-200/70">
              <th>Item</th>
              <th class="text-right">Qty</th>
              <th class="text-right">Unit Price</th>
              <th class="text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${lineRows || '<tr><td colspan="4" class="text-center text-base-content/60">No line items</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between pt-2 border-t border-base-300">
        <span class="font-semibold">Order Total (Snapshot)</span>
        <span class="text-lg font-bold text-primary">${formatCurrency(order.totalAmount)}</span>
      </div>
    </div>
  `;

  openModal({
    title: `Order Details — ${order.id}`,
    bodyHtml,
    footerHtml: `<button type="button" data-modal-close class="btn btn-primary btn-sm">Close</button>`,
    sizeClass: 'max-w-2xl'
  });
}

async function handleCancelOrder(orderId) {
  const order = (getState().orders || []).find((item) => item.id === orderId);
  if (!order) {
    showToast('Order was not found.', 'error');
    return;
  }

  if (order.status === ORDER_STATUSES.COMPLETED) {
    showToast('Completed orders cannot be cancelled.', 'error');
    return;
  }

  if (order.status === ORDER_STATUSES.CANCELLED || order.stockRestored) {
    showToast('Order is already cancelled and stock has already been restored.', 'warning');
    return;
  }

  const confirmed = await confirmAction({
    title: `Cancel Order ${order.id}?`,
    message: `Cancel order for "${order.customerName}" (${formatCurrency(order.totalAmount)}) and restore its product stock once?`,
    confirmText: 'Cancel Order & Restore Stock',
    cancelText: 'Keep Order',
    danger: true
  });

  if (!confirmed) {
    return;
  }

  const outcome = cancelOrder(orderId, 'Cancelled via Orders view');
  if (!outcome.ok) {
    showToast(outcome.error, 'error');
    return;
  }

  showToast(`Order ${order.id} cancelled and stock restored.`, 'success');
}

function handleStatusChange(orderId, nextStatus) {
  if (!nextStatus) {
    return;
  }

  if (nextStatus === ORDER_STATUSES.CANCELLED) {
    handleCancelOrder(orderId);
    return;
  }

  const outcome = updateOrderStatus(orderId, nextStatus);
  if (!outcome.ok) {
    showToast(outcome.error, 'error');
    return;
  }

  showToast(`Order ${orderId} moved to ${outcome.order.status}.`, 'success');
}

function renderStatusTransitionControl(order) {
  const safeId = escapeHtml(order.id);
  const allowedNext = getAllowedOrderTransitions(order.status);

  if (allowedNext.length === 0) {
    return `<span class="text-xs text-base-content/50 italic">No transitions</span>`;
  }

  const options = allowedNext
    .map((statusOption) => `<option value="${escapeHtml(statusOption)}">${escapeHtml(statusOption)}</option>`)
    .join('');

  return `
    <select
      data-action="change-status"
      data-order-id="${safeId}"
      aria-label="Change status for order ${safeId}"
      class="select select-bordered select-xs"
    >
      <option value="">Move to...</option>
      ${options}
    </select>
  `;
}

function renderOrderRows(orders) {
  return orders
    .map((order) => {
      const safeId = escapeHtml(order.id);
      const items = Array.isArray(order.items) ? order.items : [];
      const totalUnits = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      const summaryPreview = items
        .map((item) => `${escapeHtml(item.name)} (x${Number(item.quantity) || 0})`)
        .join(', ');

      const canCancel =
        order.status !== ORDER_STATUSES.COMPLETED &&
        order.status !== ORDER_STATUSES.CANCELLED &&
        !order.stockRestored;

      return `
        <tr>
          <td>
            <div class="font-mono font-semibold text-sm">${safeId}</div>
            <div class="text-xs text-base-content/55">${escapeHtml(formatDate(order.createdAt))}</div>
          </td>
          <td>
            <div class="font-medium">${escapeHtml(order.customerName)}</div>
            ${
              order.customerEmail
                ? `<div class="text-xs text-base-content/60">${escapeHtml(order.customerEmail)}</div>`
                : ''
            }
          </td>
          <td>
            <div class="text-xs font-medium">${items.length} line(s) · ${totalUnits} unit(s)</div>
            <div class="text-xs text-base-content/65 truncate max-w-xs">${summaryPreview || '—'}</div>
          </td>
          <td class="font-semibold">${formatCurrency(order.totalAmount)}</td>
          <td>
            <div class="flex flex-col gap-1 items-start">
              ${renderOrderStatusBadge(order.status)}
              ${
                order.stockRestored
                  ? `<span class="text-[11px] text-base-content/60">Stock restored</span>`
                  : ''
              }
            </div>
          </td>
          <td class="text-right">
            <div class="inline-flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                data-action="details"
                data-order-id="${safeId}"
                class="btn btn-ghost btn-xs border border-base-300"
              >
                Details
              </button>
              ${renderStatusTransitionControl(order)}
              ${
                canCancel
                  ? `<button
                      type="button"
                      data-action="cancel"
                      data-order-id="${safeId}"
                      class="btn btn-ghost btn-xs text-error border border-error/30 hover:bg-error hover:text-error-content"
                    >
                      Cancel
                    </button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderOrdersTableOnly(container) {
  const wrapper = container?.querySelector('#orders-table-wrapper');
  if (!wrapper) {
    return;
  }

  const state = getState();
  const totalOrdersCount = (state.orders || []).length;
  const filteredOrders = getFilteredOrders(orderFilterState, state);

  const hasActiveFilters =
    Boolean(orderFilterState.search.trim()) || orderFilterState.status !== 'ALL';

  const emptyHtml = renderEmptyState({
    title: totalOrdersCount === 0 ? 'No orders yet' : 'No matching orders',
    description:
      totalOrdersCount === 0
        ? 'Create your first customer order to deduct stock and track fulfillment.'
        : 'No orders match your current search query or status filter.',
    actionHtml: hasActiveFilters
      ? `<button type="button" data-action="reset-filters" class="btn btn-sm btn-outline">Reset Filters</button>`
      : `<button type="button" data-action="create-order" class="btn btn-sm btn-primary">+ Create Order</button>`
  });

  wrapper.innerHTML = renderTableShell({
    headers: ['Order & Date', 'Customer', 'Items Summary', 'Total', 'Status', 'Actions'],
    bodyHtml: renderOrderRows(filteredOrders),
    emptyStateHtml: emptyHtml
  });
}

function bindOrdersControls(container) {
  const searchInput = container.querySelector('#order-search-input');
  const statusSelect = container.querySelector('#order-status-filter');

  searchInput?.addEventListener('input', (event) => {
    orderFilterState.search = event.target.value;
    renderOrdersTableOnly(container);
  });

  statusSelect?.addEventListener('change', (event) => {
    orderFilterState.status = event.target.value;
    renderOrdersTableOnly(container);
  });
}

function handleOrdersClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) {
    return;
  }

  const action = actionEl.dataset.action;

  if (action === 'create-order') {
    openCreateOrderModal();
    return;
  }

  if (action === 'reset-filters') {
    orderFilterState.search = '';
    orderFilterState.status = 'ALL';
    renderOrdersView(boundContainer);
    return;
  }

  const orderId = actionEl.dataset.orderId;
  if (!orderId) {
    return;
  }

  if (action === 'details') {
    openOrderDetailsModal(orderId);
    return;
  }

  if (action === 'cancel') {
    handleCancelOrder(orderId);
  }
}

function handleOrdersChange(event) {
  const selectEl = event.target.closest('select[data-action="change-status"]');
  if (!selectEl) {
    return;
  }

  const orderId = selectEl.dataset.orderId;
  const nextStatus = selectEl.value;
  selectEl.value = '';

  if (orderId && nextStatus) {
    handleStatusChange(orderId, nextStatus);
  }
}

function buildStatusFilterOptions(selectedStatus) {
  const allOpt = `<option value="ALL" ${selectedStatus === 'ALL' ? 'selected' : ''}>All Statuses</option>`;
  const statusOpts = ORDER_STATUS_LIST.map((status) => {
    const selected = status === selectedStatus ? 'selected' : '';
    return `<option value="${escapeHtml(status)}" ${selected}>${escapeHtml(status)}</option>`;
  }).join('');
  return allOpt + statusOpts;
}

export function renderOrdersView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleOrdersClick);
    boundContainer.removeEventListener('change', handleOrdersChange);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleOrdersClick);
    container.addEventListener('change', handleOrdersChange);
    boundContainer = container;
  }

  const totalCount = (getState().orders || []).length;

  container.innerHTML = `
    <section class="space-y-4">
      <div class="card bg-base-100 border border-base-300 shadow-sm">
        <div class="card-body p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <input
              id="order-search-input"
              type="search"
              value="${escapeHtml(orderFilterState.search)}"
              placeholder="Search by Order ID, customer, or item..."
              aria-label="Search orders"
              class="input input-bordered input-sm w-full"
            />

            <select
              id="order-status-filter"
              aria-label="Filter orders by status"
              class="select select-bordered select-sm w-full"
            >
              ${buildStatusFilterOptions(orderFilterState.status)}
            </select>
          </div>

          <div class="flex items-center justify-between lg:justify-end gap-3">
            <span class="text-xs text-base-content/65">${totalCount} total order(s)</span>
            <button type="button" data-action="create-order" class="btn btn-primary btn-sm shrink-0">
              + Create Order
            </button>
          </div>
        </div>
      </div>

      <div id="orders-table-wrapper"></div>
    </section>
  `;

  bindOrdersControls(container);
  renderOrdersTableOnly(container);
}