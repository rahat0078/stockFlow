/**
 * Layout and navigation UI controller.
 * Manages sidebar active state, header metadata, mobile drawer closure,
 * and active view rendering (delegating feature views when implemented).
 */

import { renderActivityView } from '../views/activityView.js';
import { renderDashboardView } from '../views/dashboardView.js';
import { renderInventoryView } from '../views/inventoryView.js';
import { renderOrdersView } from '../views/ordersView.js';
import { renderProductsView } from '../views/productsView.js';

const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Business overview & operational metrics',
    description: 'Real-time KPIs, low-stock alerts, top-selling products, and recent orders.'
  },
  products: {
    title: 'Products',
    subtitle: 'Catalog management, search, filtering & sorting',
    description: 'Manage products, search by name or SKU, filter by category, and sort by price or stock.'
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Stock levels, thresholds & adjustment history',
    description: 'Monitor stock levels, adjust stock quantities, configure low-stock thresholds, and review movement history.'
  },
  orders: {
    title: 'Orders',
    subtitle: 'Customer order creation & lifecycle management',
    description: 'Search, filter, inspect details, transition statuses, and cancel orders with automatic stock restoration.'
  },
  activity: {
    title: 'Activity Log',
    subtitle: 'Chronological audit trail of system actions',
    description: 'Chronological audit log of product actions, stock adjustments, and order events.'
  }
};

let activeRouteKey = 'dashboard';

function updateHeader(routeConfig) {
  const titleEl = document.getElementById('page-title');
  const subtitleEl = document.getElementById('page-subtitle');

  if (titleEl) {
    titleEl.textContent = routeConfig.title;
  }

  if (subtitleEl) {
    subtitleEl.textContent = routeConfig.subtitle;
  }
}

function setActiveNavItem(activeRoute) {
  const navButtons = document.querySelectorAll('#sidebar-nav .nav-link');

  navButtons.forEach((button) => {
    const isMatch = button.dataset.route === activeRoute;
    button.classList.toggle('active', isMatch);
    button.classList.toggle('bg-primary', isMatch);
    button.classList.toggle('text-primary-content', isMatch);
    button.setAttribute('aria-current', isMatch ? 'page' : 'false');
  });
}

function closeMobileDrawer() {
  const drawerCheckbox = document.getElementById('sidebar-drawer');
  if (drawerCheckbox && drawerCheckbox.checked) {
    drawerCheckbox.checked = false;
  }
}

function renderRoutePlaceholder(routeKey, routeConfig) {
  const mainContent = document.getElementById('main-content');
  if (!mainContent) {
    return;
  }

  mainContent.replaceChildren();

  const card = document.createElement('section');
  card.className = 'card bg-base-100 border border-base-300 shadow-sm';

  const cardBody = document.createElement('div');
  cardBody.className = 'card-body gap-3';

  const headerRow = document.createElement('div');
  headerRow.className = 'flex flex-wrap items-center justify-between gap-2';

  const heading = document.createElement('h2');
  heading.className = 'card-title text-lg';
  heading.textContent = `${routeConfig.title} Workspace`;

  const badge = document.createElement('span');
  badge.className = 'badge badge-ghost badge-sm uppercase tracking-wider';
  badge.textContent = `Route: ${routeKey}`;

  const bodyText = document.createElement('p');
  bodyText.className = 'text-sm text-base-content/75';
  bodyText.textContent = routeConfig.description;

  headerRow.append(heading, badge);
  cardBody.append(headerRow, bodyText);
  card.appendChild(cardBody);
  mainContent.appendChild(card);
}

export function renderActiveRoute() {
  const routeConfig = ROUTES[activeRouteKey] || ROUTES.dashboard;
  const mainContent = document.getElementById('main-content');

  updateHeader(routeConfig);
  setActiveNavItem(activeRouteKey);

  if (activeRouteKey === 'products') {
    renderProductsView(mainContent);
  } else if (activeRouteKey === 'inventory') {
    renderInventoryView(mainContent);
  } else if (activeRouteKey === 'orders') {
    renderOrdersView(mainContent);
  } else if (activeRouteKey === 'activity') {
    renderActivityView(mainContent);
  } else {
    renderDashboardView(mainContent);
  }
}

export function navigateTo(routeKey) {
  activeRouteKey = ROUTES[routeKey] ? routeKey : 'dashboard';
  renderActiveRoute();
  closeMobileDrawer();
}

export function initLayout() {
  const sidebarNav = document.getElementById('sidebar-nav');

  if (sidebarNav) {
    sidebarNav.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-route]');
      if (!button) {
        return;
      }

      navigateTo(button.dataset.route);
    });
  }

  navigateTo(activeRouteKey);
}