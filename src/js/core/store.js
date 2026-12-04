/**
 * Centralized state store for StockFlow.
 * Pure state + persistence coordinator: never touches the DOM.
 */

import { createSeedState } from '../../data/seed.js';
import { clearState, loadState, saveState } from './storage.js';

let currentState = null;
const listeners = new Set();

function cloneData(value) {
  return structuredClone(value);
}

function notifyListeners() {
  const snapshot = getState();
  listeners.forEach((listener) => {
    listener(snapshot);
  });
}

export function initStore() {
  const persisted = loadState();
  if (persisted) {
    currentState = cloneData(persisted);
  } else {
    currentState = createSeedState();
    saveState(currentState);
  }
  return getState();
}

export function getState() {
  if (!currentState) {
    initStore();
  }
  return cloneData(currentState);
}

export function setState(updater) {
  if (!currentState) {
    initStore();
  }

  const draft = cloneData(currentState);
  const nextState = typeof updater === 'function' ? updater(draft) : updater;

  if (!nextState || typeof nextState !== 'object') {
    throw new Error('setState requires a valid state object or updater returning one.');
  }

  currentState = cloneData(nextState);
  saveState(currentState);
  notifyListeners();
  return getState();
}

export function resetStore() {
  clearState();
  currentState = createSeedState();
  saveState(currentState);
  notifyListeners();
  return getState();
}

export function subscribe(listener) {
  if (typeof listener !== 'function') {
    throw new TypeError('Store subscriber must be a function.');
  }

  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}