/**
 * Reusable field validators and inline form error helpers.
 */

import { escapeHtml } from './formatters.js';

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9-_]{2,29}$/;

export function isRequiredText(value, fieldLabel = 'This field') {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    return { valid: false, message: `${fieldLabel} is required.` };
  }
  return { valid: true, message: '' };
}

export function isPositiveNumber(value, fieldLabel = 'Amount') {
  if (value === '' || value === null || value === undefined) {
    return { valid: false, message: `${fieldLabel} is required.` };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, message: `${fieldLabel} must be greater than 0.` };
  }
  return { valid: true, message: '' };
}

export function isNonNegativeInteger(value, fieldLabel = 'Quantity') {
  if (value === '' || value === null || value === undefined) {
    return { valid: false, message: `${fieldLabel} is required.` };
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    return { valid: false, message: `${fieldLabel} must be a whole number of 0 or more.` };
  }
  return { valid: true, message: '' };
}

export function isValidSku(value) {
  const normalized = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!normalized) {
    return { valid: false, message: 'SKU is required.' };
  }
  if (!SKU_PATTERN.test(normalized)) {
    return {
      valid: false,
      message: 'SKU must be 3-30 characters using uppercase letters, numbers, hyphens, or underscores.'
    };
  }
  return { valid: true, message: '' };
}

export function setFieldError(inputElement, message) {
  if (!inputElement) {
    return;
  }

  inputElement.classList.add('input-error', 'select-error');
  inputElement.setAttribute('aria-invalid', 'true');

  const parent = inputElement.parentElement;
  if (!parent) {
    return;
  }

  let errorEl = parent.querySelector('[data-field-error]');
  if (!errorEl) {
    errorEl = document.createElement('p');
    errorEl.setAttribute('data-field-error', 'true');
    errorEl.className = 'text-error text-xs mt-1';
    parent.appendChild(errorEl);
  }

  errorEl.innerHTML = escapeHtml(message);
}

export function clearFormErrors(formElement) {
  if (!formElement) {
    return;
  }

  formElement.querySelectorAll('.input-error, .select-error').forEach((el) => {
    el.classList.remove('input-error', 'select-error');
    el.removeAttribute('aria-invalid');
  });

  formElement.querySelectorAll('[data-field-error]').forEach((errorEl) => {
    errorEl.remove();
  });
}