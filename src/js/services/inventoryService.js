/**
 * Inventory business logic service.
 * Pure domain operations and validation: never accesses the DOM directly.
 */

import { getState, setState } from '../core/store.js';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '../utils/constants.js';
import { generateId } from '../utils/formatters.js';
import { isNonNegativeInteger, isRequiredText } from '../utils/validators.js';
import { ACTIVITY_CATEGORIES, buildActivityEntry } from './activityService.js';

export function deriveStockStatus(stock, lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD) {
  const qty = Number(stock);
  const threshold = Number(lowStockThreshold);
  const safeQty = Number.isFinite(qty) ? qty : 0;
  const safeThreshold = Number.isFinite(threshold) && threshold >= 0
    ? threshold
    : DEFAULT_LOW_STOCK_THRESHOLD;

  if (safeQty <= 0) {
    return 'OUT_OF_STOCK';
  }
  if (safeQty <= safeThreshold) {
    return 'LOW_STOCK';
  }
  return 'IN_STOCK';
}

export function getInventoryOverview(filters = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const products = Array.isArray(state.products) ? state.products : [];

  const searchTerm = String(filters.search || '').trim().toLowerCase();
  const statusFilter = filters.statusFilter || 'ALL';

  let totalUnits = 0;
  let inStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const enriched = products.map((product) => {
    const stock = Number(product.stock) || 0;
    const threshold = Number(product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
    const statusKey = deriveStockStatus(stock, threshold);

    totalUnits += stock;
    if (statusKey === 'OUT_OF_STOCK') {
      outOfStockCount += 1;
    } else if (statusKey === 'LOW_STOCK') {
      lowStockCount += 1;
    } else {
      inStockCount += 1;
    }

    return {
      ...product,
      stock,
      lowStockThreshold: threshold,
      stockStatus: statusKey
    };
  });

  const items = enriched.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.stockStatus === statusFilter;
    if (!matchesStatus) {
      return false;
    }

    if (!searchTerm) {
      return true;
    }

    const nameMatch = String(item.name || '').toLowerCase().includes(searchTerm);
    const skuMatch = String(item.sku || '').toLowerCase().includes(searchTerm);
    return nameMatch || skuMatch;
  });

  return {
    items,
    summary: {
      totalProducts: products.length,
      totalUnits,
      inStockCount,
      lowStockCount,
      outOfStockCount
    }
  };
}

export function adjustStock({ productId, mode, quantity, reason } = {}) {
  const normalizedMode = mode === 'increase' || mode === 'decrease' ? mode : null;
  if (!normalizedMode) {
    return {
      ok: false,
      error: 'Adjustment mode must be either increase or decrease.',
      errors: { mode: 'Select Increase (+) or Decrease (-).' }
    };
  }

  const parsedQty = Number(quantity);
  if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
    return {
      ok: false,
      error: 'Adjustment quantity must be a whole number greater than 0.',
      errors: { quantity: 'Quantity must be a whole number greater than 0.' }
    };
  }

  const reasonCheck = isRequiredText(reason, 'Adjustment reason');
  if (!reasonCheck.valid) {
    return {
      ok: false,
      error: reasonCheck.message,
      errors: { reason: reasonCheck.message }
    };
  }

  const state = getState();
  const product = (state.products || []).find((item) => item.id === productId);
  if (!product) {
    return {
      ok: false,
      error: 'Selected product was not found.',
      errors: { _form: 'Selected product was not found.' }
    };
  }

  const previousStock = Number(product.stock) || 0;
  const delta = normalizedMode === 'increase' ? parsedQty : -parsedQty;
  const nextStock = previousStock + delta;

  if (nextStock < 0) {
    return {
      ok: false,
      error: `Cannot decrease stock by ${parsedQty}; only ${previousStock} unit(s) available for "${product.name}".`,
      errors: {
        quantity: `Insufficient stock: available quantity is ${previousStock}.`
      }
    };
  }

  const cleanReason = String(reason).trim();
  const timestamp = new Date().toISOString();
  let updatedProduct = null;

  setState((draft) => {
    const idx = (draft.products || []).findIndex((item) => item.id === productId);
    if (idx === -1) {
      return draft;
    }

    updatedProduct = {
      ...draft.products[idx],
      stock: nextStock
    };
    draft.products[idx] = updatedProduct;

    const history = Array.isArray(draft.stockHistory) ? draft.stockHistory : [];
    history.unshift({
      id: generateId('stk'),
      productId: updatedProduct.id,
      productName: updatedProduct.name,
      sku: updatedProduct.sku,
      type: normalizedMode,
      quantityChange: delta,
      previousStock,
      newStock: nextStock,
      reason: cleanReason,
      timestamp
    });
    draft.stockHistory = history;

    const signLabel = delta > 0 ? `+${delta}` : `${delta}`;
    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'STOCK_ADJUSTED',
        category: ACTIVITY_CATEGORIES.INVENTORY,
        title: `Stock adjusted for "${updatedProduct.name}"`,
        description: `${signLabel} unit(s) (${previousStock} -> ${nextStock}) for ${updatedProduct.sku} — ${cleanReason}.`,
        meta: {
          productId: updatedProduct.id,
          sku: updatedProduct.sku,
          productName: updatedProduct.name,
          quantityChange: delta
        },
        timestamp
      })
    );

    return draft;
  });

  return {
    ok: true,
    product: updatedProduct,
    previousStock,
    newStock: nextStock
  };
}

export function updateLowStockThreshold(productId, threshold) {
  const check = isNonNegativeInteger(threshold, 'Low-stock threshold');
  if (!check.valid) {
    return { ok: false, error: check.message };
  }

  const state = getState();
  const existing = (state.products || []).find((item) => item.id === productId);
  if (!existing) {
    return { ok: false, error: 'Product was not found.' };
  }

  const nextThreshold = Number(threshold);
  const previousThreshold = Number(existing.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
  const timestamp = new Date().toISOString();

  setState((draft) => {
    const idx = (draft.products || []).findIndex((item) => item.id === productId);
    if (idx === -1) {
      return draft;
    }

    draft.products[idx] = {
      ...draft.products[idx],
      lowStockThreshold: nextThreshold
    };

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'THRESHOLD_UPDATED',
        category: ACTIVITY_CATEGORIES.INVENTORY,
        title: `Low-stock threshold updated for "${existing.name}"`,
        description: `Changed threshold for ${existing.sku} from ${previousThreshold} to ${nextThreshold}.`,
        meta: {
          productId: existing.id,
          sku: existing.sku,
          productName: existing.name,
          threshold: nextThreshold
        },
        timestamp
      })
    );

    return draft;
  });

  return { ok: true, threshold: nextThreshold };
}

export function getStockHistory(filters = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const history = Array.isArray(state.stockHistory) ? state.stockHistory : [];
  const productId = filters.productId || 'ALL';
  const typeFilter = filters.typeFilter || 'ALL';

  const filtered = history.filter((entry) => {
    const matchesProduct = productId === 'ALL' || entry.productId === productId;
    const matchesType = typeFilter === 'ALL' || entry.type === typeFilter;
    return matchesProduct && matchesType;
  });

  return [...filtered].sort((a, b) =>
    String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
  );
}