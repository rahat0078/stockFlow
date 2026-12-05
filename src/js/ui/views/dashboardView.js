/**
 * Dashboard & Analytics view (DOM rendering of live KPIs, low-stock alerts,
 * top-selling products, and recent orders).
 */

import { getState } from '../../core/store.js';
import { getDashboardMetrics } from '../../services/analyticsService.js';
import { escapeHtml, formatCurrency, formatDate } from '../../utils/formatters.js';
import { navigateTo } from '../components/layout.js';
import {
  renderEmptyState,
  renderOrderStatusBadge,
  renderStockBadge,
  renderTableShell
} from '../components/common.js';

let boundContainer = null;

function renderKpiCards(metrics) {
  const breakdown = metrics.orderStatusBreakdown || {};
  const lowAlertClass = metrics.lowStockCount > 0 ? 'text-warning' : 'text-success';

  return `
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div class="stat bg-base-100 border border-base-300 rounded-box p-4 shadow-sm">
        <div class="stat-title text-xs font-medium">Total Products</div>
        <div class="stat-value text-2xl sm:text-3xl">${metrics.totalProducts}</div>
        <div class="stat-desc text-xs flex items-center justify-between pt-1">
          <span>Active catalog items</span>
          <button type="button" data-nav="products" class="link link-primary text-xs font-medium">
            Manage
          </button>
        </div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4 shadow-sm">
        <div class="stat-title text-xs font-medium">Total Orders</div>
        <div class="stat-value text-2xl sm:text-3xl">${metrics.totalOrders}</div>
        <div class="stat-desc text-xs pt-1">
          ${breakdown.Pending || 0} Pending · ${breakdown.Processing || 0} Processing · ${breakdown.Completed || 0} Completed
        </div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4 shadow-sm">
        <div class="stat-title text-xs font-medium">Total Revenue</div>
        <div class="stat-value text-2xl sm:text-3xl text-primary">${escapeHtml(formatCurrency(metrics.totalRevenue))}</div>
        <div class="stat-desc text-xs pt-1">
          Excludes ${breakdown.Cancelled || 0} cancelled order(s)
        </div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-4 shadow-sm">
        <div class="stat-title text-xs font-medium">Low-Stock Alerts</div>
        <div class="stat-value text-2xl sm:text-3xl ${lowAlertClass}">${metrics.lowStockCount}</div>
        <div class="stat-desc text-xs flex items-center justify-between pt-1">
          <span>Low or out-of-stock items</span>
          <button type="button" data-nav="inventory" class="link link-primary text-xs font-medium">
            Restock
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderLowStockSection(lowStockProducts) {
  const rowsHtml = (lowStockProducts || [])
    .map((item) => {
      return `
        <tr>
          <td>
            <div class="font-semibold text-sm">${escapeHtml(item.name)}</div>
            <div class="text-xs text-base-content/60 font-mono">${escapeHtml(item.sku)}</div>
          </td>
          <td class="font-mono text-sm">${Number(item.stock)} / ${Number(item.lowStockThreshold)}</td>
          <td class="text-right">${renderStockBadge(item.stock, item.lowStockThreshold)}</td>
        </tr>
      `;
    })
    .join('');

  const emptyHtml = renderEmptyState({
    title: 'All stock levels healthy',
    description: 'No products are currently low on stock or out of stock.'
  });

  return `
    <div class="card bg-base-100 border border-base-300 shadow-sm">
      <div class="card-body p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base">Low-Stock &amp; Out-of-Stock Products</h2>
            <p class="text-xs text-base-content/65">Prioritized by stock urgency (stock vs. threshold)</p>
          </div>
          <button type="button" data-nav="inventory" class="btn btn-ghost btn-xs border border-base-300">
            Inventory
          </button>
        </div>

        ${renderTableShell({
          headers: ['Product', 'Stock / Limit', 'Status'],
          bodyHtml: rowsHtml,
          emptyStateHtml: emptyHtml
        })}
      </div>
    </div>
  `;
}

function renderTopSellingSection(topSellingProducts) {
  const rowsHtml = (topSellingProducts || [])
    .map((item, idx) => {
      return `
        <tr>
          <td>
            <div class="flex items-center gap-2">
              <span class="badge badge-ghost badge-xs font-mono">#${idx + 1}</span>
              <div>
                <div class="font-semibold text-sm">${escapeHtml(item.name)}</div>
                <div class="text-xs text-base-content/60 font-mono">${escapeHtml(item.sku)}</div>
              </div>
            </div>
          </td>
          <td class="text-right font-mono font-semibold text-sm">${Number(item.unitsSold)}</td>
          <td class="text-right font-semibold text-sm">${escapeHtml(formatCurrency(item.revenue))}</td>
        </tr>
      `;
    })
    .join('');

  const emptyHtml = renderEmptyState({
    title: 'No sales recorded yet',
    description: 'Create active customer orders to see top-selling products here.'
  });

  return `
    <div class="card bg-base-100 border border-base-300 shadow-sm">
      <div class="card-body p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base">Top-Selling Products</h2>
            <p class="text-xs text-base-content/65">Ranked by units sold across active orders</p>
          </div>
          <button type="button" data-nav="products" class="btn btn-ghost btn-xs border border-base-300">
            Catalog
          </button>
        </div>

        ${renderTableShell({
          headers: ['Product', 'Units Sold', 'Revenue'],
          bodyHtml: rowsHtml,
          emptyStateHtml: emptyHtml
        })}
      </div>
    </div>
  `;
}

function renderRecentOrdersSection(recentOrders) {
  const rowsHtml = (recentOrders || [])
    .map((order) => {
      const itemCount = Array.isArray(order.items) ? order.items.length : 0;
      return `
        <tr>
          <td>
            <div class="font-mono font-semibold text-sm">${escapeHtml(order.id)}</div>
            <div class="text-xs text-base-content/60">${escapeHtml(formatDate(order.createdAt))}</div>
          </td>
          <td>
            <div class="font-medium text-sm">${escapeHtml(order.customerName)}</div>
            <div class="text-xs text-base-content/60">${itemCount} line item(s)</div>
          </td>
          <td>${renderOrderStatusBadge(order.status)}</td>
          <td class="text-right font-semibold text-sm">${escapeHtml(formatCurrency(order.totalAmount))}</td>
        </tr>
      `;
    })
    .join('');

  const emptyHtml = renderEmptyState({
    title: 'No recent orders',
    description: 'Customer orders will appear here as soon as they are created.',
    actionHtml: `<button type="button" data-nav="orders" class="btn btn-sm btn-primary">+ Create Order</button>`
  });

  return `
    <div class="card bg-base-100 border border-base-300 shadow-sm">
      <div class="card-body p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base">Recent Orders</h2>
            <p class="text-xs text-base-content/65">Latest customer orders across all statuses</p>
          </div>
          <button type="button" data-nav="orders" class="btn btn-ghost btn-xs border border-base-300">
            View All Orders
          </button>
        </div>

        ${renderTableShell({
          headers: ['Order ID', 'Customer', 'Status', 'Total'],
          bodyHtml: rowsHtml,
          emptyStateHtml: emptyHtml
        })}
      </div>
    </div>
  `;
}

function handleDashboardClick(event) {
  const navBtn = event.target.closest('[data-nav]');
  if (!navBtn) {
    return;
  }

  const targetRoute = navBtn.dataset.nav;
  if (targetRoute) {
    navigateTo(targetRoute);
  }
}

export function renderDashboardView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleDashboardClick);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleDashboardClick);
    boundContainer = container;
  }

  const state = getState();
  const metrics = getDashboardMetrics(state, {
    recentOrdersLimit: 5,
    topProductsLimit: 5
  });

  container.innerHTML = `
    <section class="space-y-6">
      ${renderKpiCards(metrics)}

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${renderLowStockSection(metrics.lowStockProducts)}
        ${renderTopSellingSection(metrics.topSellingProducts)}
      </div>

      ${renderRecentOrdersSection(metrics.recentOrders)}
    </section>
  `;
}