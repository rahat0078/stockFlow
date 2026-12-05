/**
 * Order business logic service.
 * Pure domain validation and order creation: never accesses the DOM directly.
 */

import { getState, setState } from '../core/store.js';
import { ORDER_STATUSES } from '../utils/constants.js';
import { generateId } from '../utils/formatters.js';
import { isRequiredText } from '../utils/validators.js';

function appendActivity(draftState, action, description) {
  const activities = Array.isArray(draftState.activities) ? draftState.activities : [];
  activities.unshift({
    id: generateId('act'),
    action,
    description,
    timestamp: new Date().toISOString()
  });
  draftState.activities = activities;
}

function appendStockHistory(draftState, entry) {
  const history = Array.isArray(draftState.stockHistory) ? draftState.stockHistory : [];
  history.unshift({
    id: generateId('stk'),
    timestamp: new Date().toISOString(),
    ...entry
  });
  draftState.stockHistory = history;
}

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

export function validateOrderInput(input = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const products = Array.isArray(state.products) ? state.products : [];
  const productMap = new Map(products.map((product) => [product.id, product]));

  const errors = {};

  const customerCheck = isRequiredText(input.customerName, 'Customer name');
  if (!customerCheck.valid) {
    errors.customerName = customerCheck.message;
  }

  const rawItems = Array.isArray(input.items) ? input.items : [];
  if (rawItems.length === 0) {
    errors.items = 'Add at least one product line item to the order.';
    return { valid: false, errors };
  }

  // Aggregate requested quantities per productId first so split/duplicate rows
  // are validated accurately against available stock before any deduction.
  const requestedByProduct = new Map();
  const parsedLines = [];
  let hasLineError = false;

  rawItems.forEach((line, index) => {
    const productId = String(line?.productId || '').trim();
    const quantityNum = Number(line?.quantity);

    if (!productId) {
      errors[`item_${index}_product`] = 'Select a product.';
      hasLineError = true;
      return;
    }

    const product = productMap.get(productId);
    if (!product) {
      errors[`item_${index}_product`] = 'Selected product no longer exists.';
      hasLineError = true;
      return;
    }

    if (!Number.isInteger(quantityNum) || quantityNum <= 0) {
      errors[`item_${index}_quantity`] = 'Quantity must be a whole number of at least 1.';
      hasLineError = true;
      return;
    }

    const prevRequested = requestedByProduct.get(productId) || 0;
    requestedByProduct.set(productId, prevRequested + quantityNum);

    parsedLines.push({
      index,
      product,
      quantity: quantityNum
    });
  });

  if (hasLineError) {
    return { valid: false, errors };
  }

  // Atomic availability check across every product in the order
  for (const [productId, totalRequestedQty] of requestedByProduct.entries()) {
    const product = productMap.get(productId);
    const availableStock = Number(product.stock) || 0;

    if (totalRequestedQty > availableStock) {
      const message = `Insufficient stock for "${product.name}" (${product.sku}): requested ${totalRequestedQty}, available ${availableStock}.`;
      errors.stock = message;
      parsedLines
        .filter((line) => line.product.id === productId)
        .forEach((line) => {
          errors[`item_${line.index}_quantity`] = `Only ${availableStock} available (requested ${totalRequestedQty}).`;
        });
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const normalizedItems = parsedLines.map(({ product, quantity }) => {
    const unitPrice = roundMoney(product.price);
    const lineTotal = roundMoney(unitPrice * quantity);
    return {
      productId: product.id,
      name: String(product.name),
      sku: String(product.sku),
      unitPrice,
      quantity,
      lineTotal
    };
  });

  return {
    valid: true,
    errors: {},
    normalizedItems
  };
}

export function createOrder(input = {}) {
  const currentState = getState();
  const validation = validateOrderInput(input, currentState);

  if (!validation.valid) {
    return {
      ok: false,
      errors: validation.errors
    };
  }

  const normalizedItems = validation.normalizedItems;
  const totalAmount = roundMoney(
    normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );

  const customerName = String(input.customerName).trim();
  const customerEmail = String(input.customerEmail || '').trim();
  const customerPhone = String(input.customerPhone || '').trim();
  const notes = String(input.notes || '').trim();
  const orderId = generateId('ord');
  const createdAt = new Date().toISOString();

  const newOrder = {
    id: orderId,
    customerName,
    customerEmail,
    customerPhone,
    notes,
    items: normalizedItems,
    totalAmount,
    status: ORDER_STATUSES.PENDING,
    stockDeducted: true,
    stockRestored: false,
    createdAt
  };

  setState((draft) => {
    const productMap = new Map((draft.products || []).map((p) => [p.id, p]));

    // Deduct stock atomically for every item in the order
    normalizedItems.forEach((item) => {
      const targetProduct = productMap.get(item.productId);
      if (!targetProduct) {
        return;
      }

      const previousStock = Number(targetProduct.stock) || 0;
      const nextStock = previousStock - item.quantity;
      targetProduct.stock = nextStock;

      appendStockHistory(draft, {
        productId: targetProduct.id,
        productName: targetProduct.name,
        sku: targetProduct.sku,
        type: 'order_deduction',
        quantityChange: -item.quantity,
        previousStock,
        newStock: nextStock,
        reason: `Order ${orderId} created for ${customerName}`,
        timestamp: createdAt
      });
    });

    draft.orders = Array.isArray(draft.orders) ? draft.orders : [];
    draft.orders.unshift(newOrder);

    appendActivity(
      draft,
      'ORDER_CREATED',
      `Created order ${orderId} for ${customerName} (${normalizedItems.length} item line(s), total $${totalAmount.toFixed(2)}).`
    );

    return draft;
  });

  return {
    ok: true,
    order: newOrder,
    errors: {}
  };
}