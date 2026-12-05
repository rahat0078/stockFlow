/**
 * Activity log view (DOM rendering, summary counts, search, and category filters).
 */

import { getState } from '../../core/store.js';
import {
  ACTIVITY_CATEGORIES,
  getActivityCategoryLabel,
  getFilteredActivities,
  normalizeActivityItem
} from '../../services/activityService.js';
import { escapeHtml, formatDate } from '../../utils/formatters.js';
import { renderEmptyState } from '../components/common.js';

const activityFilterState = {
  search: '',
  category: 'ALL'
};

const CATEGORY_BADGE_CLASSES = Object.freeze({
  [ACTIVITY_CATEGORIES.PRODUCT]: 'badge-primary badge-outline',
  [ACTIVITY_CATEGORIES.INVENTORY]: 'badge-info badge-outline',
  [ACTIVITY_CATEGORIES.ORDER_CREATED]: 'badge-success badge-outline',
  [ACTIVITY_CATEGORIES.ORDER_STATUS]: 'badge-warning badge-outline',
  [ACTIVITY_CATEGORIES.ORDER_CANCELLED]: 'badge-error badge-outline'
});

let boundContainer = null;

function computeCategoryCounts(rawActivities = []) {
  const normalized = (rawActivities || []).map(normalizeActivityItem);
  let productCount = 0;
  let inventoryCount = 0;
  let orderCount = 0;
  let cancelledCount = 0;

  normalized.forEach((item) => {
    if (item.category === ACTIVITY_CATEGORIES.PRODUCT) {
      productCount += 1;
    } else if (item.category === ACTIVITY_CATEGORIES.INVENTORY) {
      inventoryCount += 1;
    } else if (
      item.category === ACTIVITY_CATEGORIES.ORDER_CREATED ||
      item.category === ACTIVITY_CATEGORIES.ORDER_STATUS
    ) {
      orderCount += 1;
    } else if (item.category === ACTIVITY_CATEGORIES.ORDER_CANCELLED) {
      cancelledCount += 1;
    }
  });

  return {
    total: normalized.length,
    productCount,
    inventoryCount,
    orderCount,
    cancelledCount
  };
}

function renderSummaryStrip(counts) {
  return `
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
      <div class="stat bg-base-100 border border-base-300 rounded-box p-3.5">
        <div class="stat-title text-xs">Total Events</div>
        <div class="stat-value text-xl">${counts.total}</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-3.5">
        <div class="stat-title text-xs">Products</div>
        <div class="stat-value text-xl text-primary">${counts.productCount}</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-3.5">
        <div class="stat-title text-xs">Inventory</div>
        <div class="stat-value text-xl text-info">${counts.inventoryCount}</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-3.5">
        <div class="stat-title text-xs">Orders</div>
        <div class="stat-value text-xl text-success">${counts.orderCount}</div>
      </div>

      <div class="stat bg-base-100 border border-base-300 rounded-box p-3.5 col-span-2 sm:col-span-1">
        <div class="stat-title text-xs">Cancellations</div>
        <div class="stat-value text-xl text-error">${counts.cancelledCount}</div>
      </div>
    </div>
  `;
}

function renderMetaChips(meta = {}) {
  if (!meta || typeof meta !== 'object') {
    return '';
  }

  const chips = [];
  if (meta.orderId) {
    chips.push(`Order: ${escapeHtml(meta.orderId)}`);
  }
  if (meta.sku) {
    chips.push(`SKU: ${escapeHtml(meta.sku)}`);
  }
  if (meta.previousStatus && meta.nextStatus) {
    chips.push(`${escapeHtml(meta.previousStatus)} -> ${escapeHtml(meta.nextStatus)}`);
  }

  if (chips.length === 0) {
    return '';
  }

  return `
    <div class="flex flex-wrap gap-1.5 mt-1.5">
      ${chips
        .map(
          (text) =>
            `<span class="badge badge-ghost badge-xs font-mono text-[11px]">${text}</span>`
        )
        .join('')}
    </div>
  `;
}

function renderActivityFeedList(activities) {
  if (!activities || activities.length === 0) {
    const hasFilters =
      Boolean(activityFilterState.search.trim()) || activityFilterState.category !== 'ALL';

    return renderEmptyState({
      title: hasFilters ? 'No matching activity logs' : 'No activity recorded yet',
      description: hasFilters
        ? 'Try clearing your search term or switching the category filter.'
        : 'Product changes, stock adjustments, and order events will appear here automatically.',
      actionHtml: hasFilters
        ? `<button type="button" data-action="reset-filters" class="btn btn-sm btn-outline">Reset Filters</button>`
        : ''
    });
  }

  const rowsHtml = activities
    .map((item) => {
      const badgeClass = CATEGORY_BADGE_CLASSES[item.category] || 'badge-ghost';
      const categoryLabel = getActivityCategoryLabel(item.category);

      return `
        <li class="p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 hover:bg-base-200/40 transition-colors">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge ${badgeClass} badge-sm font-medium">${escapeHtml(categoryLabel)}</span>
              <h3 class="font-semibold text-sm text-base-content">${escapeHtml(item.title)}</h3>
            </div>
            <p class="text-xs sm:text-sm text-base-content/75 wrap-break-word">${escapeHtml(item.description)}</p>
            ${renderMetaChips(item.meta)}
          </div>

          <div class="text-xs text-base-content/60 whitespace-nowrap sm:text-right shrink-0">
            ${escapeHtml(formatDate(item.timestamp))}
          </div>
        </li>
      `;
    })
    .join('');

  return `
    <div class="bg-base-100 border border-base-300 rounded-box overflow-hidden">
      <ul class="divide-y divide-base-300">
        ${rowsHtml}
      </ul>
    </div>
  `;
}

function renderActivitySectionsOnly(container) {
  const summaryEl = container?.querySelector('#activity-summary-strip');
  const feedEl = container?.querySelector('#activity-feed-container');
  if (!summaryEl || !feedEl) {
    return;
  }

  const state = getState();
  const allActivities = Array.isArray(state.activities) ? state.activities : [];
  const counts = computeCategoryCounts(allActivities);
  const filtered = getFilteredActivities(activityFilterState, state);

  summaryEl.innerHTML = renderSummaryStrip(counts);
  feedEl.innerHTML = renderActivityFeedList(filtered);
}

function bindActivityControls(container) {
  const searchInput = container.querySelector('#activity-search-input');
  const categorySelect = container.querySelector('#activity-category-filter');

  searchInput?.addEventListener('input', (event) => {
    activityFilterState.search = event.target.value;
    renderActivitySectionsOnly(container);
  });

  categorySelect?.addEventListener('change', (event) => {
    activityFilterState.category = event.target.value;
    renderActivitySectionsOnly(container);
  });
}

function handleActivityClick(event) {
  const resetBtn = event.target.closest('[data-action="reset-filters"]');
  if (!resetBtn) {
    return;
  }

  activityFilterState.search = '';
  activityFilterState.category = 'ALL';
  renderActivityView(boundContainer);
}

function buildCategoryOptions(selectedCategory) {
  const options = [
    { value: 'ALL', label: 'All Categories' },
    { value: ACTIVITY_CATEGORIES.PRODUCT, label: 'Product' },
    { value: ACTIVITY_CATEGORIES.INVENTORY, label: 'Inventory' },
    { value: ACTIVITY_CATEGORIES.ORDER_CREATED, label: 'Order Created' },
    { value: ACTIVITY_CATEGORIES.ORDER_STATUS, label: 'Order Status' },
    { value: ACTIVITY_CATEGORIES.ORDER_CANCELLED, label: 'Order Cancelled' }
  ];

  return options
    .map((opt) => {
      const selected = opt.value === selectedCategory ? 'selected' : '';
      return `<option value="${escapeHtml(opt.value)}" ${selected}>${escapeHtml(opt.label)}</option>`;
    })
    .join('');
}

export function renderActivityView(container = document.getElementById('main-content')) {
  if (!container) {
    return;
  }

  if (boundContainer && boundContainer !== container) {
    boundContainer.removeEventListener('click', handleActivityClick);
  }

  if (!boundContainer || boundContainer !== container) {
    container.addEventListener('click', handleActivityClick);
    boundContainer = container;
  }

  container.innerHTML = `
    <section class="space-y-4">
      <div id="activity-summary-strip"></div>

      <div class="card bg-base-100 border border-base-300 shadow-sm">
        <div class="card-body p-4 flex flex-col sm:flex-row gap-3">
          <input
            id="activity-search-input"
            type="search"
            value="${escapeHtml(activityFilterState.search)}"
            placeholder="Search logs by description, product, SKU, or order ID..."
            aria-label="Search activity log"
            class="input input-bordered input-sm flex-1"
          />

          <select
            id="activity-category-filter"
            aria-label="Filter activity log by category"
            class="select select-bordered select-sm sm:w-52"
          >
            ${buildCategoryOptions(activityFilterState.category)}
          </select>
        </div>
      </div>

      <div id="activity-feed-container"></div>
    </section>
  `;

  bindActivityControls(container);
  renderActivitySectionsOnly(container);
}