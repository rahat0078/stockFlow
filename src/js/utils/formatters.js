/**
 * Shared formatting, ID generation, and HTML-escaping utilities.
 */

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
});

const HTML_ESCAPE_MAP = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
});

export function formatCurrency(amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    return CURRENCY_FORMATTER.format(0);
  }
  return CURRENCY_FORMATTER.format(numericAmount);
}

export function formatDate(isoOrDate) {
  if (!isoOrDate) {
    return 'N/A';
  }

  const parsedDate = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(parsedDate.getTime())) {
    return 'Invalid date';
  }

  return DATE_TIME_FORMATTER.format(parsedDate);
}

export function generateId(prefix = 'id') {
  const cleanPrefix = String(prefix || 'id')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '') || 'id';

  const randomSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().split('-')[0]
      : Math.random().toString(36).slice(2, 8);

  return `${cleanPrefix}-${Date.now().toString(36)}-${randomSuffix}`;
}

export function escapeHtml(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}