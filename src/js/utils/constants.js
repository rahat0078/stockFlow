/**
 * Shared domain constants for StockFlow.
 */

export const STORAGE_KEY = 'STOCKFLOW_STATE_V1';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export const ORDER_STATUSES = Object.freeze({
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled'
});

export const ORDER_STATUS_LIST = Object.freeze([
  ORDER_STATUSES.PENDING,
  ORDER_STATUSES.PROCESSING,
  ORDER_STATUSES.COMPLETED,
  ORDER_STATUSES.CANCELLED
]);

export const PRODUCT_CATEGORIES = Object.freeze([
  'Electronics',
  'Accessories',
  'Home & Office',
  'Storage & Cables',
  'Audio & Peripherals'
]);