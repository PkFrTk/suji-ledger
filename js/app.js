// 应用入口：应用壳、路由、主题、全局快捷键
import { store } from './store.js';
import { icons } from './icons.js';
import { money } from './ui.js';
import { summarize } from './selectors.js';
import { monthKey, addMonths } from './utils.js';

import homePage from './pages/home.js';
import addPage from './pages/entry.js';
import statsPage from './pages/stats.js';
import assetsPage, { accountPage } from './pages/assets.js';
import budgetPage from './pages/budget.js';
import settingsPage from './pages/settings.js';
import { categoriesPage, accountsPage, recurringPage } from './pages/manage.js';
import searchPage from './pages/search.js';

const NAV = [
  { path: '/', label: '账本', icon: 'book', match: (p) => p === '/' },
  { path: '/stats', label: '统计', icon: 'chart', match: (p) => p.startsWith('/stats') },
  { path: '/budget', label: '预算', icon: 'target', match: (p) => p.startsWith('/budget') },
  { path: '/assets', label: '资产', icon: 'wallet', match: (p) => p.startsWith('/assets') || p.startsWith('/account') },
  { path: '/settings', label: '我的', icon: 'settings', match: (p) => p.startsWith('/settings') },
];

const ROUTES = [
  { re: /^\/$/, factory: homePage },
  { re: /^\/stats\/?$/, factory: statsPage },
  { re: /^\/budget\/?$/, factory: budgetPage },
  { re: /^\/assets\/?$/, factory: assetsPage },
  { re: /^\/account\/([^/]+)$/, factory: accountPage, keys: ['id'] },
  { re: /^\/settings\/?$/, factory: settingsPage },
  { re: /^\/settings\/categories$/, factory: categoriesPage },
  { re: /^\/settings\/accounts$/, factory: accountsPage },
  { re: /^\/settings\/recurring$/, factory: recurringPage },
  { re: /^\/search$/, factory: searchPage },
  { re: /^\/add$/, factory: addPage, isEntry: true },
  { re: /^\/edit\/([^/]+)$/, factory: addPage, keys: ['id'], isEntry: true },
];

const app = document.getElementById('app');
let view = null;
let current = null;
let currentPath = '';

export function navigate(path) {
  const target = `#${path}`;
  if (location.hash === target) {
    // 同路由时手动重挂载，保证状态最新
    mount();
    return;
  }
  location.hash = target;
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, queryStr] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(queryStr || '')) };
}

function matchRoute(path) {
  for (const route of ROUTES) {
    const m = path.match(route.re);
    if (m) {
      const params = {};
      (route.keys || []).forEach((key, i) => {
        params[key] = decodeURIComponent(m[i + 1] || '');
      });
      return { ...route, params };
    }
  }
  return null;
}

function renderShell() {
  const settings = store.getState().settings;
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <span class="brand-mark">素</span>
          <span class="brand-text">
            <span class="brand-name">${settings.appName || '素记'}</span>
            <span class="brand-sub">只属于你的账本</span>
          </span>
        </div>
        <nav class="nav" aria-label="主导航">
          ${NAV.map(
            (item) => `<a class="nav-item" href="#${item.path}" data-nav-item="${item.path}">
              ${icons[item.icon]}<span>${item.label}</span>
            </a>`,
          ).join('')}
        </nav>
        <div class="sidebar-foot">
          <div>
            <div class="mini-label">本月支出</div>
            <div class="mini-value" data-side-expense>—</div>
          </div>
          <div class="privacy">${icons.cloudOff}<span>数据只存在这台设备</span></div>
        </div>
      </aside>
      <main class="main">
        <div class="view" id="view"></div>
      </main>
      <nav class="tabbar" aria-label="底部导航">
        ${NAV.map(
          (item) => `<a class="tab-item" href="#${item.path}" data-nav-item="${item.path}">
            ${icons[item.icon]}<span>${item.label}</span>
          </a>`,
        ).join('')}
      </nav>
      <a class="fab" href="#/add" aria-label="记一笔">${icons.plus}</a>
    </div>`;
  view = document.getElementById('view');
}

function updateNav(path) {
  document.querySelectorAll('[data-nav-item]').forEach((node) => {
    const item = NAV.find((n) => n.path === node.dataset.navItem);
    node.classList.toggle('is-active', !!item && item.match(path));
  });
}

function updateSidebarSummary() {
  const target = document.querySelector('[data-side-expense]');
  const settings = store.getState().settings;
  const brand = document.querySelector('.brand-name');
  if (brand) brand.textContent = settings.appName || '素记';
  if (!target) return;
  const sum = summarize(store.getState(), monthKey());
  target.textContent = money(sum.expense);
}

function applyTheme() {
  const settings = store.getState().settings;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const theme = settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : settings.theme || 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.accent = settings.accent || 'jade';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#101410' : '#f5f6f1');
}

function mount() {
  const { path, query } = parseHash();
  const route = matchRoute(path);
  if (!route) {
    location.hash = '#/';
    return;
  }
  if (current?.destroy) current.destroy();
  const page = route.factory({
    store,
    params: route.params || {},
    query,
    navigate,
    path,
  });
  view.innerHTML = '';
  view.appendChild(page.el);
  current = page;
  currentPath = path;
  page.render();
  document.body.classList.toggle('is-entry', !!route.isEntry);
  document.body.classList.toggle('no-fab', path.startsWith('/settings') || path.startsWith('/search'));
  updateNav(path);
  window.scrollTo(0, 0);
}

function handleDemoParam() {
  try {
    const params = new URLSearchParams(location.search);
    const demo = params.get('demo');
    if (demo) {
      const isEmpty = store.getState().entries.length === 0;
      if (demo === 'reset' || isEmpty) {
        store.loadDemo();
      }
    }
    const theme = params.get('theme');
    if (theme === 'light' || theme === 'dark') store.setSettings({ theme });
  } catch {
    /* 忽略 */
  }
}

function registerShortcuts() {
  window.addEventListener('keydown', (event) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
    if (typing) return;
    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      navigate('/add');
    } else if (event.key === '/') {
      event.preventDefault();
      navigate('/search');
    } else if (event.key === 'Escape' && currentPath !== '/') {
      navigate('/');
    }
  });
}

/** Android APK：从本机自动备份恢复数据；之后每次改动自动写备份 */
function setupNativeShell() {
  const bridge = globalThis.AndroidShell;
  if (!bridge) return;
  document.documentElement.classList.add('is-native');

  try {
    const hasLocalState = !!localStorage.getItem('suji.state.v1');
    if (!hasLocalState && typeof bridge.readAutoBackup === 'function') {
      const raw = bridge.readAutoBackup();
      if (raw) {
        store.importData(raw);
        toast('已从本机自动备份恢复数据', 'success');
      }
    }
  } catch (err) {
    console.warn('[suji] 自动备份恢复失败', err);
  }

  let backupTimer = null;
  const writeBackup = () => {
    try {
      if (typeof bridge.writeAutoBackup === 'function') bridge.writeAutoBackup(store.exportData());
    } catch (err) {
      console.warn('[suji] 自动备份写入失败', err);
    }
  };
  store.subscribe(() => {
    clearTimeout(backupTimer);
    backupTimer = setTimeout(writeBackup, 1500);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(backupTimer);
      writeBackup();
    }
  });
  window.addEventListener('pagehide', writeBackup);
}

function boot() {
  renderShell();
  handleDemoParam();
  applyTheme();
  store.bootstrap();
  setupNativeShell();
  updateSidebarSummary();

  store.subscribe(() => {
    applyTheme();
    updateSidebarSummary();
    if (current && current.reactive !== false) {
      current.render();
    }
  });

  window.addEventListener('hashchange', mount);
  window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
    if (store.getState().settings.theme === 'system') applyTheme();
  });

  mount();
  registerShortcuts();
}

boot();

// 供调试 / 自动化验收使用
window.__SUJI__ = { store, navigate, getPath: () => currentPath };
