/**
 * Products management view (DOM rendering, filters, modal forms, and actions).
 */

import { getState } from '../../core/store.js';
import {
  createProduct,
  deleteProduct,
  getFilteredProducts,
  updateProduct
} from '../../services/productService.js';
import { DEFAULT_LOW_STOCK_THRESHOLD, PRODUCT_CATEGORIES } from '../../utils/constants.js';
import { escapeHtml, formatCurrency } from '../../utils/formatters.js';
import { clearFormErrors, setFieldError } from '../../utils/validators.js';
import {
  renderEmptyState,
  renderStockBadge,
  renderTableShell
} from '../components/common.js';
import { closeModal, confirmAction, openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const filterState = {
  search: '',
  category: 'ALL',
  sortBy: 'newest'
};

let boundContainer = null;

function renderCategoryOptions(selectedValue = '') {
  return PRODUCT_CATEGORIES.map((category) => {
    const selectedAttr = category === selectedValue ? 'selected' : '';
    return `<option value="${escapeHtml(category)}" ${selectedAttr}>${escapeHtml(category)}</option>`;
  }).join('');
}

function buildProductFormHtml(product = null) {
  const isEdit = Boolean(product);
  const nameVal = isEdit ? escapeHtml(product.name) : '';
  const skuVal = isEdit ? escapeHtml(product.sku) : '';
  const categoryVal = isEdit ? product.category : PRODUCT_CATEGORIES[0] || '';
  const priceVal = isEdit ? Number(product.price) : '';
  const stockVal = isEdit ? Number(product.stock) : 0;
  const thresholdVal = isEdit
    ? Number(product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
    : DEFAULT_LOW_STOCK_THRESHOLD;

  return `
    <form id="product-form" class="space-y-3" novalidate>
      <div class="form-control">
        <label class="label py-1" for="prod-name">
          <span class="label-text font-medium">Product Name *</span>
        </label>
        <input
          id="prod-name"
          name="name"
          type="text"
          value="${nameVal}"
          placeholder="e.g., Wireless Ergonomic Keyboard"
          class="input input-bordered w-full"
          required
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="form-control">
          <label class="label py-1" for="prod-sku">
            <span class="label-text font-medium">SKU *</span>
          </label>
          <input
            id="prod-sku"
            name="sku"
            type="text"
            value="${skuVal}"
            placeholder="e.g., KB-ER-201"
            class="input input-bordered w-full uppercase"
            required
          />
        </div>

        <div class="form-control">
          <label class="label py-1" for="prod-category">
            <span class="label-text font-medium">Category *</span>
          </label>
          <select id="prod-category" name="category" class="select select-bordered w-full">
            ${renderCategoryOptions(categoryVal)}
          </select>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="form-control">
          <label class="label py-1" for="prod-price">
            <span class="label-text font-medium">Price (USD) *</span>
          </label>
          <input
            id="prod-price"
            name="price"
            type="number"
            step="0.01"
            min="0.01"
            value="${priceVal}"
            placeholder="0.00"
            class="input input-bordered w-full"
            required
          />
        </div>

        <div class="form-control">
          <label class="label py-1" for="prod-stock">
            <span class="label-text font-medium">Stock Qty *</span>
          </label>
          <input
            id="prod-stock"
            name="stock"
            type="number"
            step="1"
            min="0"
            value="${stockVal}"
            class="input input-bordered w-full"
            required
          />
        </div>

        <div class="form-control">
          <label class="label py-1" for="prod-threshold">
            <span class="label-text font-medium">Low-Stock Alert *</span>
          </label>
          <input
            id="prod-threshold"
            name="lowStockThreshold"
            type="number"
            step="1"
            min="0"
            value="${thresholdVal}"
            class="input input-bordered w-full"
            required
          />
        </div>
      </div>

      <p id="product-form-error" class="text-error text-xs hidden"></p>
    </form>
  `;
}

function applyFieldErrors(formEl, errors = {}) {
  clearFormErrors(formEl);

  const fieldMap = {
    name: formEl.querySelector('[name="name"]'),
    sku: formEl.querySelector('[name="sku"]'),
    category: formEl.querySelector('[name="category"]'),
    price: formEl.querySelector('[name="price"]'),
    stock: formEl.querySelector('[name="stock"]'),
    lowStockThreshold: formEl.querySelector('[name="lowStockThreshold"]')
  };

  Object.entries(errors).forEach(([key, message]) => {
    if (key === '_form') {
      const generalError = formEl.querySelector('#product-form-error');
      if (generalError) {
        generalError.textContent = message;
        generalError.classList.remove('hidden');
      }
      return;
    }
    setFieldError(fieldMap[key], message);
  });
}

function openProductModal(existingProduct = null) {
  const isEdit = Boolean(existingProduct);
  const footerHtml = `
    <button type="button" data-modal-close class="btn btn-ghost btn-sm">Cancel</button>
    <button type="submit" form="product-form" class="btn btn-primary btn-sm">
      ${isEdit ? 'Save Changes' : 'Create Product'}
    </button>
  `;

  openModal({
    title: isEdit ? `Edit Product — ${existingProduct.sku}` : 'Add New Product',
    bodyHtml: buildProductFormHtml(existingProduct),
    footerHtml,
    sizeClass: 'max-w-xl'
  });

  const formEl = document.getElementById('product-form');
  if (!formEl) {
    return;
  }

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(formEl);
    const payload = {
      name: formData.get('name'),
      sku: formData.get('sku'),
      category: formData.get('category'),
      price: formData.get('price'),
      stock: formData.get('stock'),
      lowStockThreshold: formData.get('lowStockThreshold')
    };

    const result = isEdit
      ? updateProduct(existingProduct.id, payload)
      : createProduct(payload);

    if (!result.ok) {
      applyFieldErrors(formEl, result.errors);
      showToast('Please fix the highlighted product fields.', 'error');
      return;
    }

    closeModal();
    showToast(
      isEdit
        ? `Updated "${result.product.name}".`
        : `Created "${result.product.name}".`,
      'success'
    );
  });
}

function renderProductRows(products) {
  return products
    .map((product) => {
      const safeId = escapeHtml(product.id);
      return `
        <tr>
          <td>
            <div class="font-semibold text-base-content">${escapeHtml(product.name)}</div>
            <div class="text-xs text-base-content/55">ID: ${safeId}</div>
          </td>
          <td>
            <span class="badge badge-outline badge-sm font-mono">${escapeHtml(product.sku)}</span>
          </td>
          <td class="text-sm">${escapeHtml(product.category)}</td>
          <td class="font-medium">${formatCurrency(product.price)}</td>
          <td>
            ${renderStockBadge(product.stock, product.lowStockThreshold)}
          </td>
          <td class="text-right">
            <div class="inline-flex items-center gap-1.5">
              <button
                type="button"
                data-action="edit"
                data-product-id="${safeId}"
                class="btn btn-ghost btn-xs border border-base-300"
              >
                Edit
              </button>
              <button
                type="button"
                data-action="delete"
                data-product-id="${safeId}"
                class="btn btn-ghost btn-xs text-error border border-error/30 hover:bg-error hover:text-error-content"
              >
                Delete
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function handleDeleteProduct(productId) {
  const state = getState();
  const product = (state.products || []).find((item) => item.id === productId);
  if (!product) {
    showToast('Product not found.', 'error');
    return;
  }

  const confirmed = await confirmAction({
    title: 'Delete Product',
    message: `Are you sure you want to delete "${product.name}" (${product.sku})?`,
    confirmText: 'Delete',
    cancelText: 'Cancel',
    danger: true
  });

  if (!confirmed) {
    return;
  }

  const outcome = deleteProduct(productId);
  if (!outcome.ok) {
    showToast(outcome.message, 'error');
    return;
  }

  showToast(outcome.message, 'success');
}

function handleContainerClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) {
    return;
  }

  const action = actionEl.dataset.action;
  if (action === 'add') {
    openProductModal(null);
    return;
  }

  if (action === 'reset-filters') {
    filterState.search = '';
    filterState.category = 'ALL';
    filterState.sortBy = 'newest';
    renderProductsView(boundContainer);
    return;
  }

  const productId = actionEl.dataset.productId;
  if (!productId) {
    return;
  }

  if (action === 'edit') {
    const product = (getState().products || []).find((item) => item.id === productId);
    if (product) {
      openProductModal(product);
    }
    return;
  }

  if (action === 'delete') {
    handleDeleteProduct(productId);
  }
}

function bindToolbarControls(container) {
  const searchInput = container.querySelector('#product-search-input');
  const categorySelect = container.querySelector('#product-category-filter');
  const sortSelect = container.querySelector('#product-sort-select');

  if (searchInput) {
    searchInput.addEventListener('input', (event) => {
      filterState.search = event.target.value;
      renderTableOnly(container);
    });
  }

  if (categorySelect) {
    categorySelect.addEventListener('change', (event) => {
      filterState.category = event.target.value;
      renderTableOnly(container);
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', (event) => {
      filterState.sortBy = event.target.value;
      renderTableOnly(container);
    });
  }
}

function renderTableOnly(container) {
  const wrapper = container?.querySelector('#products-table-wrapper');
  if (!wrapper) {
    return;
  }

  const state = getState();
  const totalCatalogCount = (state.products || []).length;
  const filtered = getFilteredProducts(filterState, state);

  const hasActiveFilters =
    Boolean(filterState.search.trim()) || filterState.category !== 'ALL';

  const emptyStateHtml = renderEmptyState({
    title: totalCatalogCount === 0 ? 'No products yet' : 'No matching products',
    description:
      totalCatalogCount === 0
        ? 'Add your first product to start tracking inventory and orders.'
        : 'No products match your current search or category filter.',
    actionHtml: hasActiveFilters
      ? `<button type="button" data-action="reset-filters" class="btn btn-sm btn-outline">Reset Filters</button>`
      : `<button type="button" data-action="add" class="btn btn-sm btn-primary">+ Add Product</button>`
  });

  wrapper.innerHTML = renderTableShell({
    headers: ['Product', 'SKU', 'Category', 'Price', 'Stock Status', 'Actions'],
    bodyHtml: renderProductRows(filtered),
    emptyStateHtml
  });
}

export function renderProductsView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleContainerClick);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleContainerClick);
    boundContainer = container;
  }

  const allCategoriesOption = `<option value="ALL" ${filterState.category === 'ALL' ? 'selected' : ''}>All Categories</option>`;

  container.innerHTML = `
    <section class="space-y-4">
      <div class="card bg-base-100 border border-base-300 shadow-sm">
        <div class="card-body p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <input
              id="product-search-input"
              type="search"
              value="${escapeHtml(filterState.search)}"
              placeholder="Search by name or SKU..."
              aria-label="Search products by name or SKU"
              class="input input-bordered input-sm w-full"
            />

            <select
              id="product-category-filter"
              aria-label="Filter products by category"
              class="select select-bordered select-sm w-full"
            >
              ${allCategoriesOption}
              ${renderCategoryOptions(filterState.category)}
            </select>

            <select
              id="product-sort-select"
              aria-label="Sort products"
              class="select select-bordered select-sm w-full"
            >
              <option value="newest" ${filterState.sortBy === 'newest' ? 'selected' : ''}>Sort: Newest</option>
              <option value="name-asc" ${filterState.sortBy === 'name-asc' ? 'selected' : ''}>Name: A to Z</option>
              <option value="price-asc" ${filterState.sortBy === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
              <option value="price-desc" ${filterState.sortBy === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
              <option value="stock-asc" ${filterState.sortBy === 'stock-asc' ? 'selected' : ''}>Stock: Low to High</option>
              <option value="stock-desc" ${filterState.sortBy === 'stock-desc' ? 'selected' : ''}>Stock: High to Low</option>
            </select>
          </div>

          <button type="button" data-action="add" class="btn btn-primary btn-sm shrink-0">
            + Add Product
          </button>
        </div>
      </div>

      <div id="products-table-wrapper"></div>
    </section>
  `;

  bindToolbarControls(container);
  renderTableOnly(container);
}