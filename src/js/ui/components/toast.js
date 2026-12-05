/**
 * DaisyUI 5 Toast notification component.
 */

import { escapeHtml } from '../../utils/formatters.js';

const TOAST_TYPE_CLASSES = Object.freeze({
  info: 'alert-info',
  success: 'alert-success',
  warning: 'alert-warning',
  error: 'alert-error'
});

function getToastContainer() {
  return document.getElementById('toast-container');
}

function dismissToast(toastItem, timerId) {
  if (timerId) {
    window.clearTimeout(timerId);
  }
  if (toastItem && toastItem.parentElement) {
    toastItem.remove();
  }
}

export function showToast(message, type = 'info', durationMs = 3000) {
  const container = getToastContainer();
  if (!container) {
    return null;
  }

  const alertModifier = TOAST_TYPE_CLASSES[type] || TOAST_TYPE_CLASSES.info;
  const toastItem = document.createElement('div');
  toastItem.setAttribute('role', 'status');
  toastItem.className = `alert ${alertModifier} shadow-md flex items-center justify-between gap-3 min-w-[260px] max-w-sm`;

  toastItem.innerHTML = `
    <span class="text-sm font-medium">${escapeHtml(message)}</span>
    <button type="button" aria-label="Dismiss notification" class="btn btn-ghost btn-xs btn-circle">
      ✕
    </button>
  `;

  let timerId = null;
  if (Number(durationMs) > 0) {
    timerId = window.setTimeout(() => {
      dismissToast(toastItem, timerId);
    }, Number(durationMs));
  }

  const closeBtn = toastItem.querySelector('button');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      dismissToast(toastItem, timerId);
    });
  }

  container.appendChild(toastItem);
  return toastItem;
}