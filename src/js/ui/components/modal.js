/**
 * DaisyUI 5 Modal and Promise-based confirmation dialog component.
 */

import { escapeHtml } from '../../utils/formatters.js';

let activeEscapeHandler = null;
let activeOnClose = null;

function getModalContainer() {
  return document.getElementById('modal-container');
}

function removeEscapeListener() {
  if (activeEscapeHandler) {
    document.removeEventListener('keydown', activeEscapeHandler);
    activeEscapeHandler = null;
  }
}

export function closeModal(invokeCallback = true) {
  const container = getModalContainer();
  removeEscapeListener();

  if (container) {
    container.innerHTML = '';
  }

  const callbackToRun = invokeCallback ? activeOnClose : null;
  activeOnClose = null;

  if (typeof callbackToRun === 'function') {
    callbackToRun();
  }
}

export function openModal({
  title = '',
  bodyHtml = '',
  footerHtml = '',
  sizeClass = 'max-w-lg',
  onClose = null
} = {}) {
  const container = getModalContainer();
  if (!container) {
    return null;
  }

  // Close any previously open modal cleanly before mounting a new one
  closeModal(false);
  activeOnClose = typeof onClose === 'function' ? onClose : null;

  container.innerHTML = `
    <div class="modal modal-open" role="dialog" aria-modal="true">
      <div class="modal-box ${escapeHtml(sizeClass)} relative">
        <div class="flex items-center justify-between gap-3 pb-3 border-b border-base-300">
          <h3 class="font-bold text-lg">${escapeHtml(title)}</h3>
          <button
            type="button"
            data-modal-close
            aria-label="Close modal"
            class="btn btn-sm btn-circle btn-ghost"
          >
            ✕
          </button>
        </div>

        <div class="py-4">
          ${bodyHtml}
        </div>

        ${
          footerHtml
            ? `<div class="modal-action mt-2 pt-3 border-t border-base-300 flex justify-end gap-2">${footerHtml}</div>`
            : ''
        }
      </div>
      <div class="modal-backdrop bg-neutral/40" data-modal-backdrop></div>
    </div>
  `;

  const dialogEl = container.querySelector('.modal');
  const backdropEl = container.querySelector('[data-modal-backdrop]');

  dialogEl?.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(true));
  });

  backdropEl?.addEventListener('click', () => closeModal(true));

  activeEscapeHandler = (event) => {
    if (event.key === 'Escape') {
      closeModal(true);
    }
  };
  document.addEventListener('keydown', activeEscapeHandler);

  return dialogEl;
}

export function confirmAction({
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false
} = {}) {
  return new Promise((resolve) => {
    let settled = false;

    const finish = (confirmed) => {
      if (settled) {
        return;
      }
      settled = true;
      closeModal(false);
      resolve(confirmed);
    };

    const confirmBtnClass = danger ? 'btn-error' : 'btn-primary';
    const bodyHtml = `<p class="text-sm text-base-content/80">${escapeHtml(message)}</p>`;
    const footerHtml = `
      <button type="button" data-confirm-cancel class="btn btn-ghost btn-sm">${escapeHtml(cancelText)}</button>
      <button type="button" data-confirm-ok class="btn ${confirmBtnClass} btn-sm">${escapeHtml(confirmText)}</button>
    `;

    const dialogEl = openModal({
      title,
      bodyHtml,
      footerHtml,
      sizeClass: 'max-w-md',
      onClose: () => finish(false)
    });

    if (!dialogEl) {
      finish(false);
      return;
    }

    dialogEl.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => finish(false));
    dialogEl.querySelector('[data-confirm-ok]')?.addEventListener('click', () => finish(true));
  });
}