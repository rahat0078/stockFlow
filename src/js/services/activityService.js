/**
 * Activity log business logic service.
 * Pure domain logging, normalization, and filtering: never accesses the DOM directly.
 */

import { getState, setState } from '../core/store.js';
import { generateId } from '../utils/formatters.js';

export const ACTIVITY_CATEGORIES = Object.freeze({
  PRODUCT: 'PRODUCT',
  INVENTORY: 'INVENTORY',
  ORDER_CREATED: 'ORDER_CREATED',
  ORDER_STATUS: 'ORDER_STATUS',
  ORDER_CANCELLED: 'ORDER_CANCELLED'
});

const CATEGORY_LABELS = Object.freeze({
  [ACTIVITY_CATEGORIES.PRODUCT]: 'Product',
  [ACTIVITY_CATEGORIES.INVENTORY]: 'Inventory',
  [ACTIVITY_CATEGORIES.ORDER_CREATED]: 'Order Created',
  [ACTIVITY_CATEGORIES.ORDER_STATUS]: 'Order Status',
  [ACTIVITY_CATEGORIES.ORDER_CANCELLED]: 'Order Cancelled'
});

const ACTION_TO_CATEGORY = Object.freeze({
  PRODUCT_SEEDED: ACTIVITY_CATEGORIES.PRODUCT,
  PRODUCT_CREATED: ACTIVITY_CATEGORIES.PRODUCT,
  PRODUCT_UPDATED: ACTIVITY_CATEGORIES.PRODUCT,
  PRODUCT_DELETED: ACTIVITY_CATEGORIES.PRODUCT,
  STOCK_ADJUSTED: ACTIVITY_CATEGORIES.INVENTORY,
  THRESHOLD_UPDATED: ACTIVITY_CATEGORIES.INVENTORY,
  ORDER_CREATED: ACTIVITY_CATEGORIES.ORDER_CREATED,
  ORDER_STATUS_UPDATED: ACTIVITY_CATEGORIES.ORDER_STATUS,
  ORDER_CANCELLED: ACTIVITY_CATEGORIES.ORDER_CANCELLED
});

export function getActivityCategoryLabel(category) {
  return CATEGORY_LABELS[category] || 'System Activity';
}

export function normalizeActivityCategory(rawCategory, rawType = '') {
  const upperCat = String(rawCategory || '').trim().toUpperCase();
  if (CATEGORY_LABELS[upperCat]) {
    return upperCat;
  }

  const upperType = String(rawType || '').trim().toUpperCase();
  if (ACTION_TO_CATEGORY[upperType]) {
    return ACTION_TO_CATEGORY[upperType];
  }

  if (upperType.includes('CANCEL')) {
    return ACTIVITY_CATEGORIES.ORDER_CANCELLED;
  }
  if (upperType.includes('STATUS')) {
    return ACTIVITY_CATEGORIES.ORDER_STATUS;
  }
  if (upperType.includes('ORDER')) {
    return ACTIVITY_CATEGORIES.ORDER_CREATED;
  }
  if (upperType.includes('STOCK') || upperType.includes('THRESHOLD')) {
    return ACTIVITY_CATEGORIES.INVENTORY;
  }
  if (upperType.includes('PRODUCT')) {
    return ACTIVITY_CATEGORIES.PRODUCT;
  }

  return ACTIVITY_CATEGORIES.PRODUCT;
}

export function buildActivityEntry({
  type = 'SYSTEM_EVENT',
  category = null,
  title = '',
  description = '',
  meta = {},
  timestamp = null
} = {}) {
  const normalizedType = String(type || 'SYSTEM_EVENT').trim() || 'SYSTEM_EVENT';
  const normalizedCategory = normalizeActivityCategory(category, normalizedType);
  const cleanDescription = String(description || '').trim() || 'Recorded system event.';
  const cleanTitle =
    String(title || '').trim() ||
    getActivityCategoryLabel(normalizedCategory);
  const validTimestamp =
    timestamp && !Number.isNaN(new Date(timestamp).getTime())
      ? new Date(timestamp).toISOString()
      : new Date().toISOString();

  const safeMeta = meta && typeof meta === 'object' && !Array.isArray(meta)
    ? { ...meta }
    : {};

  return {
    id: generateId('act'),
    type: normalizedType,
    action: normalizedType,
    category: normalizedCategory,
    title: cleanTitle,
    description: cleanDescription,
    meta: safeMeta,
    timestamp: validTimestamp
  };
}

export function normalizeActivityItem(rawItem = {}) {
  const item = rawItem && typeof rawItem === 'object' ? rawItem : {};
  const rawType = item.type || item.action || 'SYSTEM_EVENT';
  const category = normalizeActivityCategory(item.category, rawType);
  const description = String(item.description || '').trim() || 'Recorded system activity.';
  const title = String(item.title || '').trim() || getActivityCategoryLabel(category);
  const timestamp =
    item.timestamp && !Number.isNaN(new Date(item.timestamp).getTime())
      ? new Date(item.timestamp).toISOString()
      : new Date(0).toISOString();

  return {
    id: String(item.id || generateId('act')),
    type: String(rawType),
    action: String(item.action || rawType),
    category,
    title,
    description,
    meta: item.meta && typeof item.meta === 'object' ? item.meta : {},
    timestamp
  };
}

export function recordActivity(payload = {}) {
  const entry = buildActivityEntry(payload);

  setState((draft) => {
    draft.activities = Array.isArray(draft.activities) ? draft.activities : [];
    draft.activities.unshift(entry);
    return draft;
  });

  return { ok: true, activity: entry };
}

export function getFilteredActivities(filters = {}, stateOverride = null) {
  const state = stateOverride || getState();
  const rawList = Array.isArray(state.activities) ? state.activities : [];
  const normalizedList = rawList.map(normalizeActivityItem);

  const searchTerm = String(filters.search || '').trim().toLowerCase();
  const categoryFilter = filters.category || 'ALL';

  const matching = normalizedList.filter((activity) => {
    const matchesCategory =
      categoryFilter === 'ALL' || activity.category === categoryFilter;
    if (!matchesCategory) {
      return false;
    }

    if (!searchTerm) {
      return true;
    }

    const metaValuesText = Object.values(activity.meta || {})
      .filter((val) => val !== null && val !== undefined)
      .map((val) => String(val).toLowerCase())
      .join(' ');

    const haystacks = [
      activity.title.toLowerCase(),
      activity.description.toLowerCase(),
      activity.type.toLowerCase(),
      getActivityCategoryLabel(activity.category).toLowerCase(),
      metaValuesText
    ];

    return haystacks.some((text) => text.includes(searchTerm));
  });

  return matching.sort((a, b) =>
    String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
  );
}

export function clearActivities() {
  setState((draft) => {
    draft.activities = [];
    return draft;
  });
  return { ok: true };
}