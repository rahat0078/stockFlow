/**
 * Dashboard analytics business logic service.
 * Pure metric calculations over store state: never accesses the DOM directly.
 */

import { getState } from '../core/store.js';
import { DEFAULT_LOW_STOCK_THRESHOLD, ORDER_STATUSES } from '../utils/constants.js';

function roundMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
}

function getOrderRevenueContribution(order) {
  if (!order || order.status === ORDER_STATUSES.CANCELLED) {
    return 0;
  }

  if (Array.isArray(order.items) && order.items.length > 0) {
    const itemsSum = order.items.reduce((sum, item) => {
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
      const safePrice = Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0;
      const lineTotal = item.lineTotal !== undefined && Number.isFinite(Number(item.lineTotal))
        ? Number(item.lineTotal)
        : safeQty * safePrice;
      return sum + lineTotal;
    }, 0);
    return roundMoney(itemsSum);
  }

  const fallbackTotal = Number(order.totalAmount);
  return Number.isFinite(fallbackTotal) && fallbackTotal >= 0 ? roundMoney(fallbackTotal) : 0;
}

function computeOrderStatusBreakdown(orders) {
  const counts = {
    [ORDER_STATUSES.PENDING]: 0,
    [ORDER_STATUSES.PROCESSING]: 0,
    [ORDER_STATUSES.COMPLETED]: 0,
    [ORDER_STATUSES.CANCELLED]: 0
  };

  orders.forEach((order) => {
    if (order && Object.prototype.hasOwnProperty.call(counts, order.status)) {
      counts[order.status] += 1;
    }
  });

  return counts;
}

function computeLowStockProducts(products) {
  return products
    .map((product) => {
      const stock = Number.isFinite(Number(product.stock)) ? Number(product.stock) : 0;
      const threshold =
        Number.isFinite(Number(product.lowStockThreshold)) && Number(product.lowStockThreshold) >= 0
          ? Number(product.lowStockThreshold)
          : DEFAULT_LOW_STOCK_THRESHOLD;

      if (stock <= 0) {
        return {
          ...product,
          stock,
          lowStockThreshold: threshold,
          alertType: 'OUT_OF_STOCK',
          urgencyRank: 0,
          ratio: -1
        };
      }

      if (stock <= threshold) {
        return {
          ...product,
          stock,
          lowStockThreshold: threshold,
          alertType: 'LOW_STOCK',
          urgencyRank: 1,
          ratio: threshold > 0 ? stock / threshold : 0
        };
      }

      return null;
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.urgencyRank !== b.urgencyRank) {
        return a.urgencyRank - b.urgencyRank;
      }
      if (a.ratio !== b.ratio) {
        return a.ratio - b.ratio;
      }
      return a.stock - b.stock;
    });
}

function computeRecentOrders(orders, limit = 5) {
  const safeLimit = Math.max(1, Number(limit) || 5);
  return [...orders]
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, safeLimit);
}

function computeTopSellingProducts(orders, products, limit = 5) {
  const safeLimit = Math.max(1, Number(limit) || 5);
  const catalogMap = new Map(products.map((product) => [product.id, product]));
  const aggregated = new Map();

  orders.forEach((order) => {
    if (!order || order.status === ORDER_STATUSES.CANCELLED) {
      return;
    }

    const items = Array.isArray(order.items) ? order.items : [];
    items.forEach((item) => {
      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return;
      }

      const key = item.productId || item.sku || item.name;
      if (!key) {
        return;
      }

      const unitPrice = Number.isFinite(Number(item.unitPrice)) ? Number(item.unitPrice) : 0;
      const lineRevenue =
        item.lineTotal !== undefined && Number.isFinite(Number(item.lineTotal))
          ? Number(item.lineTotal)
          : qty * unitPrice;

      const catalogMatch = item.productId ? catalogMap.get(item.productId) : null;
      const existing = aggregated.get(key) || {
        productId: item.productId || key,
        name: catalogMatch?.name || item.name || 'Unknown Product',
        sku: catalogMatch?.sku || item.sku || 'N/A',
        unitsSold: 0,
        revenue: 0
      };

      existing.unitsSold += qty;
      existing.revenue = roundMoney(existing.revenue + lineRevenue);
      aggregated.set(key, existing);
    });
  });

  return Array.from(aggregated.values())
    .sort((a, b) => {
      if (b.unitsSold !== a.unitsSold) {
        return b.unitsSold - a.unitsSold;
      }
      if (b.revenue !== a.revenue) {
        return b.revenue - a.revenue;
      }
      return String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' });
    })
    .slice(0, safeLimit);
}

export function getDashboardMetrics(stateOverride = null, options = {}) {
  const state = stateOverride || getState();
  const products = Array.isArray(state?.products) ? state.products : [];
  const orders = Array.isArray(state?.orders) ? state.orders : [];

  const totalProducts = products.length;
  const totalOrders = orders.length;
  const orderStatusBreakdown = computeOrderStatusBreakdown(orders);

  const activeOrderCount = orders.filter(
    (order) => order && order.status !== ORDER_STATUSES.CANCELLED
  ).length;

  const totalRevenue = roundMoney(
    orders.reduce((sum, order) => sum + getOrderRevenueContribution(order), 0)
  );

  const lowStockProducts = computeLowStockProducts(products);
  const recentOrders = computeRecentOrders(orders, options.recentOrdersLimit ?? 5);
  const topSellingProducts = computeTopSellingProducts(
    orders,
    products,
    options.topProductsLimit ?? 5
  );

  return {
    totalProducts,
    totalOrders,
    activeOrderCount,
    totalRevenue,
    orderStatusBreakdown,
    lowStockCount: lowStockProducts.length,
    lowStockProducts,
    recentOrders,
    topSellingProducts
  };
}