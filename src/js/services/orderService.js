/**
 * Order business logic service.
 * Pure domain validation, creation, status transitions, and cancellation:
 * never accesses the DOM directly.
 */

import { getState, setState } from '../core/store.js';
import { ORDER_STATUSES } from '../utils/constants.js';
import { generateId } from '../utils/formatters.js';
import { isRequiredText } from '../utils/validators.js';
import { ACTIVITY_CATEGORIES, buildActivityEntry } from './activityService.js';

const ALLOWED_TRANSITIONS = Object.freeze({
  [ORDER_STATUSES.PENDING]: Object.freeze([
    ORDER_STATUSES.PROCESSING,
    ORDER_STATUSES.COMPLETED,
    ORDER_STATUSES.CANCELLED
  ]),
  [ORDER_STATUSES.PROCESSING]: Object.freeze([
    ORDER_STATUSES.COMPLETED,
    ORDER_STATUSES.CANCELLED
  ]),
  [ORDER_STATUSES.COMPLETED]: Object.freeze([]),
  [ORDER_STATUSES.CANCELLED]: Object.freeze([])
});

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

export function getAllowedOrderTransitions(currentStatus) {
  return [...(ALLOWED_TRANSITIONS[currentStatus] || [])];
}

export function getFilteredOrders(filters = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const orders = Array.isArray(state.orders) ? state.orders : [];

  const searchTerm = String(filters.search || '').trim().toLowerCase();
  const statusFilter = filters.status || 'ALL';

  const matching = orders.filter((order) => {
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
    if (!matchesStatus) {
      return false;
    }

    if (!searchTerm) {
      return true;
    }

    const idMatch = String(order.id || '').toLowerCase().includes(searchTerm);
    const nameMatch = String(order.customerName || '').toLowerCase().includes(searchTerm);
    const emailMatch = String(order.customerEmail || '').toLowerCase().includes(searchTerm);
    const phoneMatch = String(order.customerPhone || '').toLowerCase().includes(searchTerm);
    const itemMatch = Array.isArray(order.items) && order.items.some((item) => {
      const prodName = String(item.name || '').toLowerCase().includes(searchTerm);
      const prodSku = String(item.sku || '').toLowerCase().includes(searchTerm);
      return prodName || prodSku;
    });

    return idMatch || nameMatch || emailMatch || phoneMatch || itemMatch;
  });

  return [...matching].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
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
    createdAt,
    updatedAt: createdAt
  };

  setState((draft) => {
    const productMap = new Map((draft.products || []).map((p) => [p.id, p]));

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

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'ORDER_CREATED',
        category: ACTIVITY_CATEGORIES.ORDER_CREATED,
        title: `Order ${orderId} created`,
        description: `New order for ${customerName} (${normalizedItems.length} line item(s), total $${totalAmount.toFixed(2)}).`,
        meta: { orderId, customerName, totalAmount },
        timestamp: createdAt
      })
    );

    return draft;
  });

  return {
    ok: true,
    order: newOrder,
    errors: {}
  };
}

export function cancelOrder(orderId, reason = '') {
  const state = getState();
  const order = (state.orders || []).find((item) => item.id === orderId);

  if (!order) {
    return {
      ok: false,
      error: 'Order was not found.'
    };
  }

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

  const cleanReason = String(reason || '').trim() || 'Cancelled by admin';
  const cancelledAt = new Date().toISOString();
  let updatedOrder = null;

  setState((draft) => {
    const orderIdx = (draft.orders || []).findIndex((item) => item.id === orderId);
    if (orderIdx === -1) {
      return draft;
    }

    const currentOrder = draft.orders[orderIdx];
    if (currentOrder.status === ORDER_STATUSES.COMPLETED) {
      return draft;
    }
    if (currentOrder.status === ORDER_STATUSES.CANCELLED || currentOrder.stockRestored === true) {
      return draft;
    }

    const shouldRestoreStock = currentOrder.stockDeducted === true && !currentOrder.stockRestored;
    const productMap = new Map((draft.products || []).map((p) => [p.id, p]));

    if (shouldRestoreStock && Array.isArray(currentOrder.items)) {
      currentOrder.items.forEach((line) => {
        const qtyToRestore = Number(line.quantity) || 0;
        const targetProduct = productMap.get(line.productId);
        if (!targetProduct || qtyToRestore <= 0) {
          return;
        }

        const previousStock = Number(targetProduct.stock) || 0;
        const nextStock = previousStock + qtyToRestore;
        targetProduct.stock = nextStock;

        appendStockHistory(draft, {
          productId: targetProduct.id,
          productName: targetProduct.name,
          sku: targetProduct.sku,
          type: 'order_restoration',
          quantityChange: qtyToRestore,
          previousStock,
          newStock: nextStock,
          reason: `Order ${currentOrder.id} cancelled (${cleanReason})`,
          timestamp: cancelledAt
        });
      });
    }

    updatedOrder = {
      ...currentOrder,
      status: ORDER_STATUSES.CANCELLED,
      stockRestored: shouldRestoreStock ? true : Boolean(currentOrder.stockRestored),
      cancellationReason: cleanReason,
      cancelledAt,
      updatedAt: cancelledAt
    };

    draft.orders[orderIdx] = updatedOrder;

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'ORDER_CANCELLED',
        category: ACTIVITY_CATEGORIES.ORDER_CANCELLED,
        title: `Order ${currentOrder.id} cancelled`,
        description: `Cancelled order for ${currentOrder.customerName} (${cleanReason})${shouldRestoreStock ? ' and restored item stock.' : '.'}`,
        meta: {
          orderId: currentOrder.id,
          customerName: currentOrder.customerName,
          stockRestored: shouldRestoreStock
        },
        timestamp: cancelledAt
      })
    );

    return draft;
  });

  return {
    ok: true,
    order: updatedOrder
  };
}

export function updateOrderStatus(orderId, nextStatus, reason = '') {
  const state = getState();
  const order = (state.orders || []).find((item) => item.id === orderId);

  if (!order) {
    return {
      ok: false,
      error: 'Order was not found.'
    };
  }

  if (order.status === ORDER_STATUSES.COMPLETED && nextStatus !== ORDER_STATUSES.COMPLETED) {
    return {
      ok: false,
      error: 'Completed orders cannot be changed to another status.'
    };
  }

  const allowed = getAllowedOrderTransitions(order.status);
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      error: `Invalid status transition from "${order.status}" to "${nextStatus}".`
    };
  }

  if (nextStatus === ORDER_STATUSES.CANCELLED) {
    return cancelOrder(orderId, reason);
  }

  const updatedAt = new Date().toISOString();
  const previousStatus = order.status;
  let updatedOrder = null;

  setState((draft) => {
    const orderIdx = (draft.orders || []).findIndex((item) => item.id === orderId);
    if (orderIdx === -1) {
      return draft;
    }

    const currentOrder = draft.orders[orderIdx];
    const currentAllowed = getAllowedOrderTransitions(currentOrder.status);
    if (!currentAllowed.includes(nextStatus)) {
      return draft;
    }

    updatedOrder = {
      ...currentOrder,
      status: nextStatus,
      updatedAt
    };
    draft.orders[orderIdx] = updatedOrder;

    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(
      buildActivityEntry({
        type: 'ORDER_STATUS_UPDATED',
        category: ACTIVITY_CATEGORIES.ORDER_STATUS,
        title: `Order ${currentOrder.id} status changed`,
        description: `Changed status for ${currentOrder.customerName} from ${previousStatus} to ${nextStatus}.`,
        meta: {
          orderId: currentOrder.id,
          customerName: currentOrder.customerName,
          previousStatus,
          nextStatus
        },
        timestamp: updatedAt
      })
    );

    return draft;
  });

  return {
    ok: true,
    order: updatedOrder
  };
}