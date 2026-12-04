/**
 * Layout and navigation UI controller.
 * Responsible strictly for DOM shell updates, active nav highlighting,
 * mobile drawer toggling, and mounting active view placeholders.
 */

const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Business overview & operational metrics',
    description: 'Dynamic KPIs, low-stock alerts, recent orders, and top-selling products will render here in Milestone 10.'
  },
  products: {
    title: 'Products',
    subtitle: 'Catalog management, search, filtering & sorting',
    description: 'Product catalog table, search/category filters, and add/edit/delete forms will render here in Milestone 05.'
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Stock levels, thresholds & adjustment history',
    description: 'Stock adjustment controls, threshold configuration, and movement logs will render here in Milestone 06.'
  },
  orders: {
    title: 'Orders',
    subtitle: 'Customer order creation & lifecycle management',
    description: 'Order creation workflow, status transitions, and cancellation controls will render here in Milestones 07–08.'
  },
  activity: {
    title: 'Activity Log',
    subtitle: 'Chronological audit trail of system actions',
    description: 'Filterable audit logs for product, inventory, and order events will render here in Milestone 09.'
  }
};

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

export function navigateTo(routeKey) {
  const targetRoute = ROUTES[routeKey] ? routeKey : 'dashboard';
  const routeConfig = ROUTES[targetRoute];

  updateHeader(routeConfig);
  setActiveNavItem(targetRoute);
  renderRoutePlaceholder(targetRoute, routeConfig);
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

  navigateTo('dashboard');
}