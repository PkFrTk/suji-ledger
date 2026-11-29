import test from 'node:test';
import assert from 'node:assert/strict';
import { evalAmount, formatMoney, formatCompact, addMonths, daysInMonth, monthLabel, dateLabel, todayISO, addDays, utf8ToBase64, hasNativeShell } from '../js/utils.js';
import { createInitialState, createEntry, buildDemoState } from '../js/model.js';
import {
  accountBalance,
  netWorth,
  summarize,
  categoryBreakdown,
  budgetStatus,
  suggestCategory,
  calendarHeatmap,
  monthlySeries,
  netWorthSeries,
  assetsSummary,
  frequentEntries,
  searchEntries,
} from '../js/selectors.js';
import { createStore, memoryBackend, nextOccurrence, normalizeState } from '../js/store.js';

function stateWith(entries = [], mutate) {
  const s = createInitialState();
  s.entries = entries.map((e) => createEntry(e));
  if (mutate) mutate(s);
  return s;
}

test('evalAmount 支持四则运算与括号，拒绝非法输入', () => {
  assert.equal(evalAmount('12.5+3'), 15.5);
  assert.equal(evalAmount('100/3'), 33.33);
  assert.equal(evalAmount('(2+3)*4'), 20);
  assert.equal(evalAmount('-5+8'), 3);
  assert.equal(evalAmount('0.1+0.2'), 0.3);
  assert.equal(evalAmount('1/0'), null);
  assert.equal(evalAmount('abc'), null);
  assert.equal(evalAmount('1++2'), null);
  assert.equal(evalAmount(''), null);
});

test('formatters', () => {
  assert.equal(formatMoney(1234.5), '¥1,234.50');
  assert.equal(formatMoney(-20), '-¥20.00');
  assert.equal(formatMoney(20, { sign: true }), '+¥20.00');
  assert.equal(formatMoney(1234.567, { trim: true }), '¥1,234.57');
  assert.equal(formatCompact(12345), '1.2万');
  assert.equal(formatCompact(9800), '9800');
});

test('月份计算与月末天数', () => {
  assert.equal(addMonths('2026-01', 1), '2026-02');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(daysInMonth('2026-02'), 28);
  assert.equal(monthLabel('2026-11'), '2026年11月');
});

test('相对日期标签', () => {
  assert.equal(dateLabel(todayISO()), '今天');
  assert.equal(dateLabel(addDays(todayISO(), -1)), '昨天');
});

test('账户余额：收入/支出/转账', () => {
  const s = stateWith([
    { type: 'expense', amount: 100, accountId: 'acc_alipay', date: '2026-11-02' },
    { type: 'income', amount: 500, accountId: 'acc_cmb', date: '2026-11-03' },
    { type: 'transfer', amount: 200, accountId: 'acc_cmb', toAccountId: 'acc_alipay', date: '2026-11-04' },
  ]);
  const init = (id) => s.accounts.find((a) => a.id === id).initial;
  const initialTotal = s.accounts.reduce((acc, a) => acc + a.initial, 0);
  assert.equal(accountBalance(s, 'acc_alipay'), init('acc_alipay') - 100 + 200);
  assert.equal(accountBalance(s, 'acc_cmb'), init('acc_cmb') + 500 - 200);
  assert.equal(netWorth(s), initialTotal + 500 - 100);
});

test('汇总与分类占比', () => {
  const s = stateWith([
    { type: 'expense', amount: 300, categoryId: 'cat_food', accountId: 'acc_cash', date: '2026-11-01' },
    { type: 'expense', amount: 100, categoryId: 'cat_traffic', accountId: 'acc_cash', date: '2026-11-02' },
    { type: 'income', amount: 1000, categoryId: 'cat_salary', accountId: 'acc_cmb', date: '2026-11-10' },
    { type: 'expense', amount: 999, categoryId: 'cat_food', accountId: 'acc_cash', date: '2026-12-01' },
  ]);
  const sum = summarize(s, '2026-11');
  assert.equal(sum.expense, 400);
  assert.equal(sum.income, 1000);
  assert.equal(sum.balance, 600);
  assert.equal(sum.count, 3);
  const rows = categoryBreakdown(s, '2026-11');
  assert.equal(rows[0].name, '餐饮');
  assert.equal(rows[0].ratio, 0.75);
  assert.equal(rows.length, 2);
});

test('预算进度：默认预算 + 分类预算 + 超支', () => {
  const s = stateWith([
    { type: 'expense', amount: 5000, categoryId: 'cat_food', accountId: 'acc_cash', date: '2026-11-05' },
  ]);
  const b = budgetStatus(s, '2026-11');
  assert.equal(b.total, 10000);
  assert.equal(b.spent, 5000);
  assert.equal(b.remaining, 5000);
  assert.equal(b.overBudget, false);
  const food = b.categories.find((c) => c.category.id === 'cat_food');
  assert.equal(food.budget, 2200);
  assert.equal(food.spent, 5000);
  assert.ok(food.ratio > 1);
});

test('智能分类建议：关键词与历史备注', () => {
  const s = stateWith([
    { type: 'expense', amount: 25, categoryId: 'cat_food', accountId: 'acc_cash', date: '2026-11-01', note: '瑞幸咖啡' },
  ]);
  assert.equal(suggestCategory(s, '瑞幸咖啡')?.id, 'cat_food');
  assert.equal(suggestCategory(s, '滴滴打车去公司')?.id, 'cat_traffic');
  assert.equal(suggestCategory(s, '交房租')?.id, 'cat_housing');
  assert.equal(suggestCategory(s, 'zzz'), null);
});

test('热力图结构完整且层级有序', () => {
  const s = stateWith([
    { type: 'expense', amount: 100, accountId: 'acc_cash', date: todayISO() },
    { type: 'expense', amount: 10, accountId: 'acc_cash', date: addDays(todayISO(), -3) },
  ]);
  const hm = calendarHeatmap(s, 14);
  assert.equal(hm.weeks.length, 14);
  hm.weeks.forEach((w) => assert.equal(w.length, 7));
  const last = hm.weeks[13][hm.weeks[13].length - 1];
  assert.ok(hm.weeks.flat().some((c) => c.total === 100));
  assert.equal(hm.max, 100);
});

test('最近 6 个月序列长度正确', () => {
  const s = buildDemoState();
  const series = monthlySeries(s, '2026-11', 6);
  assert.equal(series.length, 6);
  assert.equal(series[5].month, '2026-11');
  assert.ok(series[5].expense > 0);
  const nw = netWorthSeries(s, '2026-11', 6);
  assert.equal(nw.length, 6);
});

test('示例数据：净资产 = 期初 + 净收入 - 转账费用（转账不计）', () => {
  const s = buildDemoState();
  const inc = s.entries.filter((e) => e.type === 'income').reduce((a, e) => a + e.amount, 0);
  const exp = s.entries.filter((e) => e.type === 'expense').reduce((a, e) => a + e.amount, 0);
  const initial = s.accounts.reduce((a, x) => a + x.initial, 0);
  assert.equal(Math.round(netWorth(s) * 100) / 100, Math.round((initial + inc - exp) * 100) / 100);
  const assets = assetsSummary(s);
  assert.ok(assets.assets > 0 && assets.debts > 0);
});

test('搜索与常用条目', () => {
  const s = stateWith([
    { type: 'expense', amount: 25, categoryId: 'cat_food', accountId: 'acc_alipay', date: '2026-11-01', note: '瑞幸咖啡' },
    { type: 'expense', amount: 25, categoryId: 'cat_food', accountId: 'acc_alipay', date: '2026-11-02', note: '瑞幸咖啡' },
    { type: 'expense', amount: 88, categoryId: 'cat_fun', accountId: 'acc_wechat', date: '2026-11-03', note: '电影' },
  ]);
  assert.equal(searchEntries(s, { keyword: '瑞幸' }).length, 2);
  assert.equal(searchEntries(s, { type: 'income' }).length, 0);
  assert.equal(searchEntries(s, { accountId: 'acc_wechat' }).length, 1);
  const freq = frequentEntries(s);
  assert.equal(freq[0].note, '瑞幸咖啡');
});

test('周期账单：月末日期推进与补记', () => {
  assert.equal(nextOccurrence('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(nextOccurrence('2026-03-31', 'monthly'), '2026-04-30');
  assert.equal(nextOccurrence('2026-02-28', 'yearly'), '2027-02-28');
  assert.equal(nextOccurrence('2026-11-29', 'daily'), '2026-11-30');

  const store = createStore({ backend: memoryBackend() });
  store.upsertRecurring({ name: '房租', type: 'expense', amount: 4200, categoryId: 'cat_housing', accountId: 'acc_cmb', freq: 'monthly', nextDate: '2026-11-01' });
  const created = store.postDueRecurring('2026-12-15');
  assert.equal(created, 2);
  assert.equal(store.getState().entries.length, 2);
  assert.equal(store.getState().recurring[0].nextDate, '2027-01-01');
});

test('Store 增删改与持久化', () => {
  const backend = memoryBackend();
  const store = createStore({ backend });
  const entry = store.addEntry({ type: 'expense', amount: 12.5, categoryId: 'cat_food', accountId: 'acc_alipay', date: '2026-11-20', note: '午饭' });
  assert.equal(store.getState().entries.length, 1);
  store.updateEntry(entry.id, { amount: 20 });
  assert.equal(store.getState().entries[0].amount, 20);
  store.deleteEntry(entry.id);
  assert.equal(store.getState().entries.length, 0);

  store.addEntry({ type: 'expense', amount: 30, accountId: 'acc_cash', date: '2026-11-21' });
  const reloaded = createStore({ backend });
  assert.equal(reloaded.getState().entries.length, 1);
  assert.equal(reloaded.getState().entries[0].amount, 30);
  assert.throws(() => store.addEntry({ type: 'expense', amount: 0 }));
});

test('预算写入/移除', () => {
  const store = createStore({ backend: memoryBackend() });
  store.setBudget({ month: '2026-11', categoryId: 'cat_food', amount: 1500 });
  const s = store.getState();
  assert.ok(s.budgets.some((b) => b.month === '2026-11' && b.categoryId === 'cat_food' && b.amount === 1500));
  store.setBudget({ month: '2026-11', categoryId: 'cat_food', amount: 0 });
  assert.ok(!store.getState().budgets.some((b) => b.month === '2026-11' && b.categoryId === 'cat_food'));
});

test('导入导出往返一致', () => {
  const store = createStore({ backend: memoryBackend() });
  store.addEntry({ type: 'expense', amount: 66, categoryId: 'cat_food', accountId: 'acc_wechat', date: '2026-11-22', note: '火锅' });
  const raw = store.exportData();
  const other = createStore({ backend: memoryBackend() });
  other.importData(raw);
  const s = other.getState();
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].note, '火锅');
  assert.equal(s.entries[0].amount, 66);
});

test('删除账户时迁移账目；删除分类时回落', () => {
  const store = createStore({ backend: memoryBackend() });
  store.addEntry({ type: 'expense', amount: 10, categoryId: 'cat_other', accountId: 'acc_credit', date: '2026-11-01' });
  store.deleteAccount('acc_credit');
  assert.equal(store.getState().entries[0].accountId, 'acc_cash');
  store.deleteCategory('cat_other');
  assert.ok(store.getState().entries[0].categoryId !== 'cat_other');
});

test('原生桥：UTF-8 文本 base64 编码正确', () => {
  const text = '素记 ¥1,234.50 · 导出';
  assert.equal(Buffer.from(utf8ToBase64(text), 'base64').toString('utf8'), text);
  assert.equal(hasNativeShell(), false);
});

test('normalizeState 容错', () => {
  const s = normalizeState({ entries: [{ type: 'expense', amount: '12', date: '2026-11-01' }], settings: null });
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].amount, 12);
  assert.ok(s.settings.currencySymbol);
  const empty = normalizeState('garbage');
  assert.ok(empty.categories.length > 0);
});
