// 状态容器：加载/持久化/增删改/订阅。不触碰 DOM，可在 node 中测试
import {
  SCHEMA_VERSION,
  createInitialState,
  buildDemoState,
  createEntry,
  createCategory,
  createAccount,
  createBudget,
  createRecurring,
  DEFAULT_CATEGORIES,
} from './model.js';
import { monthOf, todayISO, addMonths, fromISODate, toISODate, parseMonth } from './utils.js';

export const STORAGE_KEY = 'suji.state.v1';

export function memoryBackend() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function defaultBackend() {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return memoryBackend();
    const probe = '__suji_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryBackend();
  }
}

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const state = {
    version: SCHEMA_VERSION,
    createdAt: raw.createdAt || Date.now(),
    updatedAt: raw.updatedAt || Date.now(),
    settings: { ...base.settings, ...(raw.settings || {}) },
    categories: Array.isArray(raw.categories) && raw.categories.length ? raw.categories.map((c) => createCategory(c)) : base.categories,
    accounts: Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts.map((a) => createAccount(a)) : base.accounts,
    entries: Array.isArray(raw.entries) ? raw.entries.map((e) => createEntry(e)) : [],
    budgets: Array.isArray(raw.budgets) ? raw.budgets.map((b) => createBudget(b)) : base.budgets,
    recurring: Array.isArray(raw.recurring) ? raw.recurring.map((r) => createRecurring(r)) : [],
    meta: { demoLoaded: false, pinnedNote: '', ...(raw.meta || {}) },
  };
  return state;
}

export function createStore(options = {}) {
  const backend = options.backend || defaultBackend();
  let state = normalizeState(safeParse(backend.getItem(STORAGE_KEY)));
  const listeners = new Set();
  let lastError = null;

  function safeParse(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function snapshot() {
    return state;
  }

  function persist() {
    state.updatedAt = Date.now();
    try {
      backend.setItem(STORAGE_KEY, JSON.stringify(state));
      lastError = null;
    } catch (err) {
      lastError = err;
      console.warn('[suji] 持久化失败', err);
    }
  }

  function emit(type, detail = {}) {
    for (const fn of listeners) {
      try {
        fn(snapshot(), { type, ...detail });
      } catch (err) {
        console.error('[suji] subscriber error', err);
      }
    }
  }

  function commit(type, detail) {
    persist();
    emit(type, detail);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  const api = {
    getState: snapshot,
    subscribe,
    getLastError: () => lastError,

    /* -------------------------------- 账目 -------------------------------- */
    addEntry(data) {
      const entry = createEntry(data);
      if (!(entry.amount > 0)) throw new Error('金额必须大于 0');
      if (entry.type === 'transfer' && (!entry.toAccountId || entry.toAccountId === entry.accountId)) {
        throw new Error('转账需要选择两个不同的账户');
      }
      state.entries.push(entry);
      commit('entry:add', { entry });
      return entry;
    },
    updateEntry(id, patch) {
      const idx = state.entries.findIndex((e) => e.id === id);
      if (idx < 0) return null;
      const merged = createEntry({ ...state.entries[idx], ...patch, id, updatedAt: Date.now() });
      if (!(merged.amount > 0)) throw new Error('金额必须大于 0');
      state.entries[idx] = merged;
      commit('entry:update', { entry: merged });
      return merged;
    },
    deleteEntry(id) {
      const idx = state.entries.findIndex((e) => e.id === id);
      if (idx < 0) return false;
      const [removed] = state.entries.splice(idx, 1);
      commit('entry:delete', { entry: removed });
      return true;
    },
    duplicateEntry(id) {
      const src = state.entries.find((e) => e.id === id);
      if (!src) return null;
      return api.addEntry({ ...src, id: undefined, date: todayISO(), createdAt: undefined, updatedAt: undefined });
    },

    /* -------------------------------- 账户 -------------------------------- */
    addAccount(data) {
      const account = createAccount(data);
      state.accounts.push(account);
      commit('account:add', { account });
      return account;
    },
    updateAccount(id, patch) {
      const idx = state.accounts.findIndex((a) => a.id === id);
      if (idx < 0) return null;
      state.accounts[idx] = createAccount({ ...state.accounts[idx], ...patch, id });
      commit('account:update');
      return state.accounts[idx];
    },
    deleteAccount(id) {
      const remaining = state.accounts.filter((a) => a.id !== id);
      if (!remaining.length) throw new Error('至少保留一个账户');
      const fallback = remaining[0].id;
      state.entries.forEach((e) => {
        if (e.accountId === id) e.accountId = fallback;
        if (e.toAccountId === id) e.toAccountId = fallback;
      });
      state.recurring.forEach((r) => {
        if (r.accountId === id) r.accountId = fallback;
      });
      state.accounts = remaining;
      commit('account:delete');
      return true;
    },

    /* -------------------------------- 分类 -------------------------------- */
    addCategory(data) {
      const category = createCategory(data);
      state.categories.push(category);
      commit('category:add', { category });
      return category;
    },
    updateCategory(id, patch) {
      const idx = state.categories.findIndex((c) => c.id === id);
      if (idx < 0) return null;
      state.categories[idx] = createCategory({ ...state.categories[idx], ...patch, id });
      commit('category:update');
      return state.categories[idx];
    },
    deleteCategory(id) {
      const cat = state.categories.find((c) => c.id === id);
      if (!cat) return false;
      const fallback = state.categories.find((c) => c.type === cat.type && c.id !== id && !c.archived);
      state.categories = state.categories.filter((c) => c.id !== id);
      state.entries.forEach((e) => {
        if (e.categoryId === id) e.categoryId = fallback?.id || null;
      });
      state.budgets = state.budgets.filter((b) => b.categoryId !== id);
      state.recurring.forEach((r) => {
        if (r.categoryId === id) r.categoryId = fallback?.id || null;
      });
      commit('category:delete');
      return true;
    },
    resetCategories() {
      const custom = state.categories.filter((c) => !DEFAULT_CATEGORIES.some((d) => d.id === c.id));
      const defaults = DEFAULT_CATEGORIES.map((c, i) => createCategory({ ...c, order: i }));
      const ids = new Set(defaults.map((c) => c.id));
      state.categories = [...defaults, ...custom.filter((c) => !ids.has(c.id))];
      commit('category:reset');
    },

    /* -------------------------------- 预算 -------------------------------- */
    setBudget({ month = 'default', categoryId = null, amount }) {
      const value = Math.round((Number(amount) || 0) * 100) / 100;
      const idx = state.budgets.findIndex((b) => b.month === month && (b.categoryId || null) === (categoryId || null));
      if (!(value > 0)) {
        if (idx >= 0) state.budgets.splice(idx, 1);
        commit('budget:remove');
        return null;
      }
      if (idx >= 0) state.budgets[idx] = { ...state.budgets[idx], amount: value };
      else state.budgets.push(createBudget({ month, categoryId, amount: value }));
      commit('budget:set');
      return true;
    },

    /** 批量写入预算：一次提交，减少重复渲染 */
    applyBudgetPlan({ month = 'default', total, categories = {} }) {
      const upsert = (categoryId, amount) => {
        const value = Math.round((Number(amount) || 0) * 100) / 100;
        const idx = state.budgets.findIndex((b) => b.month === month && (b.categoryId || null) === (categoryId || null));
        if (!(value > 0)) {
          if (idx >= 0) state.budgets.splice(idx, 1);
          return;
        }
        if (idx >= 0) state.budgets[idx] = { ...state.budgets[idx], amount: value };
        else state.budgets.push(createBudget({ month, categoryId, amount: value }));
      };
      if (total !== undefined) upsert(null, total);
      for (const [categoryId, amount] of Object.entries(categories)) upsert(categoryId, amount);
      commit('budget:plan');
    },

    /** 批量导入账目（CSV 解析后调用） */
    addEntriesBatch(list) {
      const added = [];
      for (const item of list || []) {
        try {
          const entry = createEntry(item);
          if (entry.amount > 0) {
            state.entries.push(entry);
            added.push(entry);
          }
        } catch {
          /* 跳过非法行 */
        }
      }
      if (added.length) commit('entries:batch', { count: added.length });
      return added;
    },

    /* ------------------------------ 周期账单 ------------------------------ */
    upsertRecurring(data) {
      if (data.id) {
        const idx = state.recurring.findIndex((r) => r.id === data.id);
        if (idx >= 0) {
          state.recurring[idx] = createRecurring({ ...state.recurring[idx], ...data, id: data.id });
          commit('recurring:update');
          return state.recurring[idx];
        }
      }
      const item = createRecurring(data);
      state.recurring.push(item);
      commit('recurring:add');
      return item;
    },
    deleteRecurring(id) {
      state.recurring = state.recurring.filter((r) => r.id !== id);
      commit('recurring:delete');
    },
    /** 把到期周期账单补记为真实账目，返回新增条数 */
    postDueRecurring(today = todayISO()) {
      let created = 0;
      let guard = 0;
      for (const rule of [...state.recurring]) {
        if (!rule.active) continue;
        while (rule.nextDate <= today && guard < 400) {
          guard += 1;
          state.entries.push(
            createEntry({
              type: rule.type,
              amount: rule.amount,
              categoryId: rule.categoryId,
              accountId: rule.accountId,
              date: rule.nextDate,
              time: '09:00',
              note: rule.note || rule.name,
              tags: ['周期'],
            }),
          );
          rule.lastPostedAt = Date.now();
          rule.nextDate = nextOccurrence(rule.nextDate, rule.freq);
          created += 1;
        }
      }
      if (created) commit('recurring:posted', { created });
      return created;
    },

    /* -------------------------------- 设置 -------------------------------- */
    setSettings(patch) {
      state.settings = { ...state.settings, ...patch };
      commit('settings:update');
    },
    setMeta(patch) {
      state.meta = { ...state.meta, ...patch };
      commit('meta:update');
    },

    /* -------------------------------- 数据 -------------------------------- */
    replaceState(raw) {
      state = normalizeState(raw);
      commit('state:replace');
      return state;
    },
    exportData() {
      return JSON.stringify({ app: 'suji', exportedAt: new Date().toISOString(), state: snapshot() }, null, 2);
    },
    importData(raw) {
      let payload = raw;
      if (typeof raw === 'string') payload = JSON.parse(raw);
      const candidate = payload?.state || payload;
      if (!candidate || !Array.isArray(candidate.entries)) throw new Error('不是有效的备份文件');
      state = normalizeState(candidate);
      commit('state:replace');
      return state;
    },
    loadDemo() {
      state = buildDemoState();
      commit('state:demo');
      return state;
    },
    clearTransactions() {
      state.entries = [];
      commit('entry:clear');
    },
    resetAll() {
      state = createInitialState();
      state.settings.onboardingDone = true;
      commit('state:reset');
      return state;
    },
    /** 首次打开：自动补记到期周期账单 */
    bootstrap() {
      return api.postDueRecurring();
    },
  };

  return api;
}

export function nextOccurrence(iso, freq) {
  const d = fromISODate(iso);
  if (freq === 'daily') d.setDate(d.getDate() + 1);
  else if (freq === 'weekly') d.setDate(d.getDate() + 7);
  else if (freq === 'yearly') {
    const { year, month } = parseMonth(monthOf(iso));
    const day = fromISODate(iso).getDate();
    const target = new Date(year + 1, month - 1, 1);
    const days = new Date(year + 1, month, 0).getDate();
    target.setDate(Math.min(day, days));
    return toISODate(target);
  } else {
    const { year, month } = parseMonth(monthOf(iso));
    const day = fromISODate(iso).getDate();
    const target = new Date(year, month, 1); // 下个月 1 号
    const days = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, days));
    return toISODate(target);
  }
  return toISODate(d);
}

export function createDefaultStore() {
  return createStore();
}

export const store = createDefaultStore();
