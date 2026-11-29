// 选择器：全部为纯函数（state -> 派生数据），便于单测
import {
  monthOf,
  addMonths,
  daysInMonth,
  todayISO,
  parseMonth,
  monthLabel,
  sumBy,
  groupBy,
  sortByDateDesc,
  clamp,
  fromISODate,
  toISODate,
  addDays,
  CN_WEEK,
} from './utils.js';

export function getCategory(state, id) {
  return state.categories.find((c) => c.id === id) || null;
}

export function getAccount(state, id) {
  return state.accounts.find((a) => a.id === id) || null;
}

export function categoryName(state, id) {
  return getCategory(state, id)?.name || '未分类';
}

/** 单笔交易对某账户余额的影响 */
export function entryDelta(entry, accountId) {
  if (entry.type === 'income') return entry.accountId === accountId ? entry.amount : 0;
  if (entry.type === 'expense') return entry.accountId === accountId ? -entry.amount : 0;
  if (entry.type === 'transfer') {
    let d = 0;
    if (entry.accountId === accountId) d -= entry.amount;
    if (entry.toAccountId === accountId) d += entry.amount;
    return d;
  }
  return 0;
}

export function accountBalance(state, accountId, untilIso = '9999-12-31') {
  const account = getAccount(state, accountId);
  if (!account) return 0;
  return (state.entries || []).reduce((acc, e) => {
    if (e.date > untilIso) return acc;
    return acc + entryDelta(e, accountId);
  }, Number(account.initial) || 0);
}

export function netWorth(state, untilIso = '9999-12-31') {
  return (state.accounts || [])
    .filter((a) => !a.archived)
    .reduce((acc, a) => acc + accountBalance(state, a.id, untilIso), 0);
}

export function assetsSummary(state) {
  const balances = (state.accounts || [])
    .filter((a) => !a.archived)
    .map((a) => ({ account: a, balance: accountBalance(state, a.id) }));
  const assets = sumBy(balances.filter((b) => b.balance > 0), (b) => b.balance);
  const debts = sumBy(balances.filter((b) => b.balance < 0), (b) => -b.balance);
  return { balances, assets, debts, net: assets - debts, netWorth: netWorth(state) };
}

export function monthEntries(state, month) {
  return (state.entries || []).filter((e) => monthOf(e.date) === month).sort(sortByDateDesc);
}

export function summarize(state, month) {
  const list = monthEntries(state, month);
  const expense = sumBy(list.filter((e) => e.type === 'expense'), (e) => e.amount);
  const income = sumBy(list.filter((e) => e.type === 'income'), (e) => e.amount);
  const days = daysInMonth(month);
  const today = todayISO();
  const isCurrent = month === today.slice(0, 7);
  const elapsed = isCurrent ? fromISODate(today).getDate() : days;
  const maxExpense = list.filter((e) => e.type === 'expense').reduce((max, e) => (e.amount > max.amount ? e : max), { amount: 0, note: '', categoryId: '' });
  return {
    month,
    entries: list,
    expense: Math.round(expense * 100) / 100,
    income: Math.round(income * 100) / 100,
    balance: Math.round((income - expense) * 100) / 100,
    count: list.length,
    expenseCount: list.filter((e) => e.type === 'expense').length,
    avgPerDay: Math.round((expense / Math.max(elapsed, 1)) * 100) / 100,
    days,
    elapsed,
    maxExpense,
  };
}

export function categoryBreakdown(state, month, type = 'expense') {
  const list = monthEntries(state, month).filter((e) => e.type === type);
  const total = sumBy(list, (e) => e.amount);
  const groups = groupBy(list, (e) => e.categoryId || 'uncategorized');
  const rows = [...groups.entries()].map(([categoryId, items]) => {
    const cat = getCategory(state, categoryId);
    const sum = sumBy(items, (e) => e.amount);
    return {
      categoryId,
      name: cat?.name || '未分类',
      icon: cat?.icon || '❓',
      color: cat?.color || '#94A3B8',
      total: Math.round(sum * 100) / 100,
      count: items.length,
      ratio: total > 0 ? sum / total : 0,
    };
  });
  rows.sort((a, b) => b.total - a.total);
  return rows;
}

export function dailySeries(state, month) {
  const days = daysInMonth(month);
  const { year, month: m } = parseMonth(month);
  const buckets = new Map();
  for (const e of monthEntries(state, month)) {
    const day = fromISODate(e.date).getDate();
    if (!buckets.has(day)) buckets.set(day, { expense: 0, income: 0 });
    const b = buckets.get(day);
    if (e.type === 'expense') b.expense += e.amount;
    if (e.type === 'income') b.income += e.amount;
  }
  return Array.from({ length: days }, (_, i) => {
    const day = i + 1;
    const b = buckets.get(day) || { expense: 0, income: 0 };
    return {
      date: `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      expense: Math.round(b.expense * 100) / 100,
      income: Math.round(b.income * 100) / 100,
    };
  });
}

export function monthlySeries(state, endMonth, count = 6) {
  const rows = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const month = addMonths(endMonth, -i);
    const s = summarize(state, month);
    rows.push({ month, label: monthLabel(month, 'short'), expense: s.expense, income: s.income });
  }
  return rows;
}

export function netWorthSeries(state, endMonth, count = 6) {
  const rows = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const month = addMonths(endMonth, -i);
    const days = daysInMonth(month);
    const iso = `${month}-${String(days).padStart(2, '0')}`;
    rows.push({ month, label: monthLabel(month, 'short'), value: Math.round(netWorth(state, iso) * 100) / 100 });
  }
  return rows;
}

export function resolveBudget(state, month, categoryId = null) {
  const wanted = categoryId || null;
  const specific = (state.budgets || []).find((b) => b.month === month && (b.categoryId || null) === wanted);
  if (specific) return specific;
  return (state.budgets || []).find((b) => b.month === 'default' && (b.categoryId || null) === wanted) || null;
}

export function budgetStatus(state, month) {
  const s = summarize(state, month);
  const totalRule = resolveBudget(state, month, null);
  const total = Number(totalRule?.amount) || 0;
  const today = todayISO();
  const isCurrent = month === today.slice(0, 7);
  const leftDays = isCurrent ? Math.max(s.days - s.elapsed + 1, 1) : 0;

  const categories = (state.categories || [])
    .filter((c) => c.type === 'expense' && !c.archived)
    .map((c) => {
      const rule = resolveBudget(state, month, c.id);
      if (!rule || !rule.amount) return null;
      const spent = sumBy(
        s.entries.filter((e) => e.type === 'expense' && e.categoryId === c.id),
        (e) => e.amount,
      );
      return {
        budget: rule.amount,
        spent: Math.round(spent * 100) / 100,
        remaining: Math.round((rule.amount - spent) * 100) / 100,
        ratio: rule.amount > 0 ? spent / rule.amount : 0,
        category: c,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.ratio - a.ratio);

  return {
    month,
    total,
    spent: s.expense,
    remaining: Math.round((total - s.expense) * 100) / 100,
    ratio: total > 0 ? s.expense / total : 0,
    dailyAllowance: total > 0 && leftDays > 0 ? Math.max((total - s.expense) / leftDays, 0) : 0,
    categories,
    hasBudget: total > 0,
    overBudget: total > 0 && s.expense > total,
    leftDays,
  };
}

/* ------------------------------ 智能分类建议 ------------------------------ */
const KEYWORD_RULES = [
  ['餐饮', ['饭', '餐', '外卖', '咖啡', '奶茶', '火锅', '烧烤', '早餐', '午餐', '晚餐', '食堂', '零食', '水果', '瑞幸', '星巴克', '麦当劳', '肯德基', '沙县', '超市', '菜市场', '美团', '饿了么']],
  ['交通', ['地铁', '公交', '打车', '滴滴', '高铁', '火车', '机票', '加油', '油费', '停车', '共享单车', '网约车', '出租车', '过路费']],
  ['购物', ['淘宝', '京东', '拼多多', '衣服', '鞋', '日用品', '化妆品', '优衣库', '无印', '购物', '快递', '天猫']],
  ['居住', ['房租', '物业', '水费', '电费', '燃气', '宽带', '家政', '装修', '家具']],
  ['娱乐', ['电影', '游戏', '剧本杀', 'livehouse', '演唱会', '会员', 'ktv', '桌游', '门票']],
  ['医疗', ['医院', '药店', '挂号', '体检', '牙医', '药']],
  ['学习', ['书', '课程', '学费', '培训', '考试', 'kindle', '得到']],
  ['通讯', ['话费', '流量', '手机费', '宽带费']],
  ['人情', ['红包', '礼物', '份子钱', '请客', '随礼']],
  ['旅行', ['机票', '酒店', '民宿', '旅游', '门票', '签证', '行李箱']],
  ['宠物', ['猫粮', '狗粮', '宠物', '猫砂', '疫苗']],
  ['美容', ['理发', '美发', '美甲', '护肤', '美容', '剪发']],
  ['运动', ['健身', '游泳', '瑜伽', '球', '跑步', 'keep']],
  ['数码', ['手机', '电脑', '耳机', '键盘', '显示器', '充电', '相机']],
  ['保险', ['保险', '社保', '保费']],
];

const INCOME_KEYWORD_RULES = [
  ['工资', ['工资', '月薪', '薪资', '薪水', '发薪']],
  ['奖金', ['奖金', '年终奖', '绩效', '提成']],
  ['理财', ['理财', '利息', '基金', '股票', '分红', '收益']],
  ['兼职', ['兼职', '私活', '副业', '稿费']],
  ['红包', ['红包', '礼金']],
  ['报销', ['报销', '退费', '退款', '退款成功']],
];

export function suggestCategory(state, note, type = 'expense') {
  const text = String(note || '').trim();
  if (!text) return null;
  const pool = (state.categories || []).filter((c) => c.type === type && !c.archived);
  const rules = type === 'income' ? INCOME_KEYWORD_RULES : KEYWORD_RULES;

  // 1) 同名历史备注优先（最近一次）
  const history = (state.entries || [])
    .filter((e) => e.type === type && e.note === text && e.categoryId)
    .sort((a, b) => (a.date === b.date ? (b.time || '').localeCompare(a.time || '') : a.date < b.date ? 1 : -1));
  if (history.length) {
    const hit = pool.find((c) => c.id === history[0].categoryId);
    if (hit) return hit;
  }

  // 2) 关键词打分
  let best = null;
  let bestScore = 0;
  for (const [catName, words] of rules) {
    const cat = pool.find((c) => c.name === catName);
    if (!cat) continue;
    for (const w of words) {
      if (text.includes(w) && w.length > bestScore) {
        best = cat;
        bestScore = w.length;
      }
    }
  }
  return best || null;
}

export function frequentEntries(state, limit = 8) {
  const recent = [...(state.entries || [])].sort(sortByDateDesc).slice(0, 300);
  const map = new Map();
  for (const e of recent) {
    if (!e.note) continue;
    const key = `${e.type}|${e.categoryId}|${e.note}`;
    const item = map.get(key);
    if (item) item.count += 1;
    else map.set(key, { entry: e, count: 1 });
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || (b.entry.createdAt || 0) - (a.entry.createdAt || 0))
    .slice(0, limit)
    .map((x) => x.entry);
}

export function recentNotes(state, limit = 6) {
  const seen = new Set();
  const out = [];
  for (const e of [...(state.entries || [])].sort(sortByDateDesc)) {
    if (!e.note || seen.has(e.note)) continue;
    seen.add(e.note);
    out.push(e.note);
    if (out.length >= limit) break;
  }
  return out;
}

export function searchEntries(state, filters = {}) {
  const { keyword = '', type = 'all', categoryId = 'all', accountId = 'all', from = '', to = '' } = filters;
  const kw = String(keyword).trim().toLowerCase();
  return (state.entries || [])
    .filter((e) => {
      if (type !== 'all' && e.type !== type) return false;
      if (categoryId !== 'all' && e.categoryId !== categoryId) return false;
      if (accountId !== 'all' && e.accountId !== accountId && e.toAccountId !== accountId) return false;
      if (from && e.date < from) return false;
      if (to && e.date > to) return false;
      if (kw) {
        const cat = getCategory(state, e.categoryId);
        const acc = getAccount(state, e.accountId);
        const hay = [e.note, cat?.name, acc?.name, e.tags?.join(' '), String(e.amount)].join(' ').toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    })
    .sort(sortByDateDesc);
}

/** 最近 N 周的每日支出热力图（列=周，行=星期） */
export function calendarHeatmap(state, weeks = 14, endIso = todayISO()) {
  const { startOfWeek = 1 } = state.settings || {};
  const end = fromISODate(endIso);
  const endDow = (end.getDay() - startOfWeek + 7) % 7; // 0=周起始
  const lastWeekStart = addDays(endIso, -endDow);
  const cells = [];
  const totals = new Map();
  for (const e of state.entries || []) {
    if (e.type !== 'expense') continue;
    totals.set(e.date, (totals.get(e.date) || 0) + e.amount);
  }
  const max = Math.max(1, ...totals.values());
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const weekStart = addDays(lastWeekStart, -w * 7);
    const week = [];
    for (let d = 0; d < 7; d += 1) {
      const iso = addDays(weekStart, d);
      const total = Math.round((totals.get(iso) || 0) * 100) / 100;
      const future = iso > endIso;
      let level = 0;
      if (total > 0) {
        const r = total / max;
        level = r > 0.75 ? 4 : r > 0.45 ? 3 : r > 0.2 ? 2 : 1;
      }
      week.push({ date: iso, total, level, future, label: `${fromISODate(iso).getMonth() + 1}/${fromISODate(iso).getDate()}` });
    }
    cells.push(week);
  }
  return { weeks: cells, max, weekdays: [0, 1, 2, 3, 4, 5, 6].map((i) => CN_WEEK[(startOfWeek + i) % 7]) };
}

export function monthProgress(state, month = todayISO().slice(0, 7)) {
  const today = todayISO();
  const days = daysInMonth(month);
  const elapsed = month === today.slice(0, 7) ? fromISODate(today).getDate() : days;
  return clamp(elapsed / days, 0, 1);
}
