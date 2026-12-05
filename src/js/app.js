/**
 * StockFlow Application Entry Point (ES6+ Module).
 * Initializes centralized state/persistence, mounts UI layout,
 * and imports shared UI/utility modules without business logic.
 */

import { initStore } from './core/store.js';
import { initLayout } from './ui/components/layout.js';
import { openModal, closeModal, confirmAction } from './ui/components/modal.js';
import { showToast } from './ui/components/toast.js';
import {
  renderStockBadge,
  renderOrderStatusBadge,
  renderEmptyState,
  renderTableShell
} from './ui/components/common.js';
import { formatCurrency, formatDate, generateId, escapeHtml } from './utils/formatters.js';
import {
  isRequiredText,
  isPositiveNumber,
  isNonNegativeInteger,
  isValidSku,
  setFieldError,
  clearFormErrors
} from './utils/validators.js';

function registerSharedUiReferences() {
  // Keeps shared UI/utility modules wired cleanly for upcoming feature milestones.
  return {
    openModal,
    closeModal,
    confirmAction,
    showToast,
    renderStockBadge,
    renderOrderStatusBadge,
    renderEmptyState,
    renderTableShell,
    formatCurrency,
    formatDate,
    generateId,
    escapeHtml,
    isRequiredText,
    isPositiveNumber,
    isNonNegativeInteger,
    isValidSku,
    setFieldError,
    clearFormErrors
  };
}

function bootstrapApp() {
  initStore();
  initLayout();
  registerSharedUiReferences();
}

document.addEventListener('DOMContentLoaded', bootstrapApp);