/**
 * Shared UI presentation helpers for badges, empty states, and table shells.
 */

import { escapeHtml } from '../../utils/formatters.js';

const ORDER_BADGE_MAP = Object.freeze({
  Pending: 'badge-warning',
  Processing: 'badge-info',
  Completed: 'badge-success',
  Cancelled: 'badge-error'
});

export function renderStockBadge(stock, lowStockThreshold = 5) {
  const qty = Number(stock);
  const threshold = Number(lowStockThreshold);
  const safeQty = Number.isFinite(qty) ? qty : 0;
  const safeThreshold = Number.isFinite(threshold) && threshold >= 0 ? threshold : 5;

  if (safeQty <= 0) {
    return `<span class="badge badge-error badge-sm font-medium">Out of Stock (0)</span>`;
  }

  if (safeQty <= safeThreshold) {
    return `<span class="badge badge-warning badge-sm font-medium">Low Stock (${safeQty})</span>`;
  }

  return `<span class="badge badge-success badge-sm font-medium">In Stock (${safeQty})</span>`;
}

export function renderOrderStatusBadge(status) {
  const normalizedStatus = String(status || 'Pending');
  const badgeClass = ORDER_BADGE_MAP[normalizedStatus] || 'badge-ghost';
  return `<span class="badge ${badgeClass} badge-sm font-medium">${escapeHtml(normalizedStatus)}</span>`;
}

export function renderEmptyState({
  title = 'No records found',
  description = 'There is no data to display right now.',
  actionHtml = ''
} = {}) {
  return `
    <div class="text-center py-10 px-4 border border-dashed border-base-300 rounded-box bg-base-100">
      <h3 class="font-semibold text-base text-base-content">${escapeHtml(title)}</h3>
      <p class="text-sm text-base-content/65 mt-1 max-w-md mx-auto">${escapeHtml(description)}</p>
      ${actionHtml ? `<div class="mt-4">${actionHtml}</div>` : ''}
    </div>
  `;
}

export function renderTableShell({
  headers = [],
  bodyHtml = '',
  emptyStateHtml = ''
} = {}) {
  if (!bodyHtml || !bodyHtml.trim()) {
    return emptyStateHtml || renderEmptyState();
  }

  const headerCells = headers
    .map((header) => `<th class="bg-base-200/70 text-xs uppercase tracking-wider">${escapeHtml(header)}</th>`)
    .join('');

  return `
    <div class="overflow-x-auto bg-base-100 border border-base-300 rounded-box">
      <table class="table table-zebra w-full">
        <thead>
          <tr>${headerCells}</tr>
        </thead>
        <tbody>
          ${bodyHtml}
        </tbody>
      </table>
    </div>
  `;
}