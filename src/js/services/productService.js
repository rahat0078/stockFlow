/**
 * Product business logic service.
 * Pure domain operations and validation: never accesses the DOM directly.
 */

import { getState, setState } from '../core/store.js';
import { ORDER_STATUSES, PRODUCT_CATEGORIES } from '../utils/constants.js';
import { generateId } from '../utils/formatters.js';
import {
  isNonNegativeInteger,
  isPositiveNumber,
  isRequiredText,
  isValidSku
} from '../utils/validators.js';
import { ACTIVITY_CATEGORIES, buildActivityEntry } from './activityService.js';

function appendStockHistory(draftState, entry) {
  const history = Array.isArray(draftState.stockHistory) ? draftState.stockHistory : [];
  history.unshift({
    id: generateId('stk'),
    timestamp: new Date().toISOString(),
    ...entry
  });
  draftState.stockHistory = history;
}

function compareProducts(a, b, sortBy) {
  switch (sortBy) {
    case 'price-asc':
      return Number(a.price) - Number(b.price);
    case 'price-desc':
      return Number(b.price) - Number(a.price);
    case 'stock-asc':
      return Number(a.stock) - Number(b.stock);
    case 'stock-desc':
      return Number(b.stock) - Number(a.stock);
    case 'name-asc':
      return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
    case 'newest':
    default:
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  }
}

export function getFilteredProducts(filters = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const products = Array.isArray(state.products) ? state.products : [];

  const searchTerm = String(filters.search || '').trim().toLowerCase();
  const category = filters.category || 'ALL';
  const sortBy = filters.sortBy || 'newest';

  const matching = products.filter((product) => {
    const matchesCategory = category === 'ALL' || product.category === category;
    if (!matchesCategory) {
      return false;
    }

    if (!searchTerm) {
      return true;
    }

    const nameMatch = String(product.name || '').toLowerCase().includes(searchTerm);
    const skuMatch = String(product.sku || '').toLowerCase().includes(searchTerm);
    return nameMatch || skuMatch;
  });

  return [...matching].sort((a, b) => compareProducts(a, b, sortBy));
}

export function validateProductInput(input = {}, excludeProductId = null, stateOverride = null) {
  const errors = {};
  const state = stateOverride || getState();
  const existingProducts = Array.isArray(state.products) ? state.products : [];

  const nameCheck = isRequiredText(input.name, 'Product name');
  if (!nameCheck.valid) {
    errors.name = nameCheck.message;
  }

  const normalizedSku = String(input.sku || '').trim().toUpperCase();
  const skuCheck = isValidSku(normalizedSku);
  if (!skuCheck.valid) {
    errors.sku = skuCheck.message;
  } else {
    const duplicateSku = existingProducts.some(
      (item) =>
        String(item.sku || '').toUpperCase() === normalizedSku &&
        item.id !== excludeProductId
    );
    if (duplicateSku) {
      errors.sku = `SKU "${normalizedSku}" is already used by another product.`;
    }
  }

  const categoryValue = String(input.category || '').trim();
  if (!categoryValue || !PRODUCT_CATEGORIES.includes(categoryValue)) {
    errors.category = 'Please select a valid product category.';
  }

  const priceCheck = isPositiveNumber(input.price, 'Price');
  if (!priceCheck.valid) {
    errors.price = priceCheck.message;
  }

  const stockCheck = isNonNegativeInteger(input.stock, 'Stock quantity');
  if (!stockCheck.valid) {
    errors.stock = stockCheck.message;
  }

  const thresholdCheck = isNonNegativeInteger(input.lowStockThreshold, 'Low-stock threshold');
  if (!thresholdCheck.valid) {
    errors.lowStockThreshold = thresholdCheck.message;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      name: String(input.name).trim(),
      sku: normalizedSku,
      category: categoryValue,
      price: Number(Number(input.price).toFixed(2)),
      stock: Number(input.stock),
      lowStockThreshold: Number(input.lowStockThreshold)
    }
  };
}

export function createProduct(input) {
  const validation = validateProductInput(input);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }

  let createdProduct = null;
  const timestamp = new Date().toISOString();

  setState((draft) => {
    const nextProduct = {
      id: generateId('prod'),
      ...validation.normalized,
      createdAt: timestamp
    };

    draft.products.unshift(nextProduct);

    if (nextProduct.stock > 0) {
      appendStockHistory(draft, {
        productId: nextProduct.id,
        productName: nextProduct.name,
        sku: nextProduct.sku,
        type: 'increase',
        quantityChange: nextProduct.stock,
        previousStock: 0,
        newStock: nextProduct.stock,
        reason: 'Initial stock upon product creation',
        timestamp
      });
    }

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'PRODUCT_CREATED',
        category: ACTIVITY_CATEGORIES.PRODUCT,
        title: `Created product "${nextProduct.name}"`,
        description: `Added ${nextProduct.name} (${nextProduct.sku}) in ${nextProduct.category} with initial stock ${nextProduct.stock}.`,
        meta: { productId: nextProduct.id, sku: nextProduct.sku, productName: nextProduct.name },
        timestamp
      })
    );

    createdProduct = nextProduct;
    return draft;
  });

  return { ok: true, product: createdProduct, errors: {} };
}

export function updateProduct(productId, input) {
  const state = getState();
  const existing = (state.products || []).find((item) => item.id === productId);

  if (!existing) {
    return {
      ok: false,
      errors: { _form: 'Product could not be found.' }
    };
  }

  const validation = validateProductInput(input, productId, state);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }

  let updatedProduct = null;
  const timestamp = new Date().toISOString();

  setState((draft) => {
    const targetIndex = draft.products.findIndex((item) => item.id === productId);
    if (targetIndex === -1) {
      return draft;
    }

    const previous = draft.products[targetIndex];
    const previousStock = Number(previous.stock);
    const nextStock = Number(validation.normalized.stock);

    const nextRecord = {
      ...previous,
      ...validation.normalized,
      id: previous.id,
      createdAt: previous.createdAt
    };

    draft.products[targetIndex] = nextRecord;

    if (nextStock !== previousStock) {
      const delta = nextStock - previousStock;
      appendStockHistory(draft, {
        productId: nextRecord.id,
        productName: nextRecord.name,
        sku: nextRecord.sku,
        type: delta > 0 ? 'increase' : 'decrease',
        quantityChange: delta,
        previousStock,
        newStock: nextStock,
        reason: 'Stock updated via product edit',
        timestamp
      });
    }

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'PRODUCT_UPDATED',
        category: ACTIVITY_CATEGORIES.PRODUCT,
        title: `Updated product "${nextRecord.name}"`,
        description: `Updated details for ${nextRecord.name} (${nextRecord.sku}) — price $${nextRecord.price.toFixed(2)}, stock ${nextRecord.stock}.`,
        meta: { productId: nextRecord.id, sku: nextRecord.sku, productName: nextRecord.name },
        timestamp
      })
    );

    updatedProduct = nextRecord;
    return draft;
  });

  return { ok: true, product: updatedProduct, errors: {} };
}

export function deleteProduct(productId) {
  const state = getState();
  const target = (state.products || []).find((item) => item.id === productId);

  if (!target) {
    return { ok: false, message: 'Product was not found.' };
  }

  const hasActiveOrderReference = (state.orders || []).some((order) => {
    if (order.status === ORDER_STATUSES.CANCELLED) {
      return false;
    }
    return Array.isArray(order.items) && order.items.some((line) => line.productId === productId);
  });

  if (hasActiveOrderReference) {
    return {
      ok: false,
      message: `Cannot delete "${target.name}" because it is referenced in active or completed orders.`
    };
  }

  const timestamp = new Date().toISOString();

  setState((draft) => {
    draft.products = (draft.products || []).filter((item) => item.id !== productId);
    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'PRODUCT_DELETED',
        category: ACTIVITY_CATEGORIES.PRODUCT,
        title: `Deleted product "${target.name}"`,
        description: `Removed product ${target.name} (${target.sku}) from catalog.`,
        meta: { productId: target.id, sku: target.sku, productName: target.name },
        timestamp
      })
    );
    return draft;
  });

  return { ok: true, message: `Deleted product "${target.name}".` };
}