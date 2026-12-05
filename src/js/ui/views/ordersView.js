/**
 * Orders view & Create Order workflow (DOM rendering and interactive line-item form).
 */

import { getState } from '../../core/store.js';
import { createOrder } from '../../services/orderService.js';
import { escapeHtml, formatCurrency, formatDate } from '../../utils/formatters.js';
import { clearFormErrors, setFieldError } from '../../utils/validators.js';
import {
  renderEmptyState,
  renderOrderStatusBadge,
  renderTableShell
} from '../components/common.js';
import { closeModal, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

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

function renderOrderRows(orders) {
  return orders
    .map((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const totalUnits = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      const summaryPreview = items
        .map((item) => `${escapeHtml(item.name)} (x${Number(item.quantity) || 0})`)
        .join(', ');

      return `
        <tr>
          <td>
            <div class="font-mono font-semibold text-sm">${escapeHtml(order.id)}</div>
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
          <td>${renderOrderStatusBadge(order.status)}</td>
        </tr>
      `;
    })
    .join('');
}

function handleOrdersClick(event) {
  const trigger = event.target.closest('[data-action="create-order"]');
  if (!trigger) {
    return;
  }
  openCreateOrderModal();
}

export function renderOrdersView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleOrdersClick);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleOrdersClick);
    boundContainer = container;
  }

  const orders = getState().orders || [];
  const emptyHtml = renderEmptyState({
    title: 'No orders yet',
    description: 'Create your first customer order to deduct stock and record revenue.',
    actionHtml: `<button type="button" data-action="create-order" class="btn btn-sm btn-primary">+ Create Order</button>`
  });

  container.innerHTML = `
    <section class="space-y-4">
      <div class="card bg-base-100 border border-base-300 shadow-sm">
        <div class="card-body p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 class="font-bold text-base">Customer Orders</h2>
            <p class="text-xs text-base-content/65">
              ${orders.length} order(s) recorded · Order lifecycle actions arrive in Milestone 08
            </p>
          </div>

          <button type="button" data-action="create-order" class="btn btn-primary btn-sm shrink-0">
            + Create Order
          </button>
        </div>
      </div>

      <div id="orders-table-wrapper">
        ${renderTableShell({
          headers: ['Order & Date', 'Customer', 'Items Summary', 'Total', 'Status'],
          bodyHtml: renderOrderRows(orders),
          emptyStateHtml: emptyHtml
        })}
      </div>
    </section>
  `;
}