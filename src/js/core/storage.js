/**
 * LocalStorage persistence wrapper for StockFlow state.
 * Guards against JSON parse errors, quota issues, and malformed payloads.
 */

import { STORAGE_KEY } from '../utils/constants.js';

function isValidStateShape(candidate) {
  return Boolean(
    candidate &&
      typeof candidate === 'object' &&
      Array.isArray(candidate.products) &&
      Array.isArray(candidate.orders) &&
      Array.isArray(candidate.stockHistory) &&
      Array.isArray(candidate.activities)
  );
}

export function loadState(key = STORAGE_KEY) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    if (!isValidStateShape(parsed)) {
      console.warn('Stored state shape is invalid; falling back to seed state.');
      return null;
    }

    return parsed;
  } catch (error) {
    console.warn('Failed to load state from LocalStorage:', error);
    return null;
  }
}

export function saveState(state, key = STORAGE_KEY) {
  try {
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(key, serialized);
    return true;
  } catch (error) {
    console.error('Failed to save state to LocalStorage:', error);
    return false;
  }
}

export function clearState(key = STORAGE_KEY) {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.error('Failed to clear state from LocalStorage:', error);
    return false;
  }
}