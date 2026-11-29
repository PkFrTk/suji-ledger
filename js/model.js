// 数据模型与初始/示例数据
import { uid, todayISO, nowTime, toISODate, addMonths, monthKey, fromISODate, pad2 } from './utils.js';

export const SCHEMA_VERSION = 1;

export const ACCOUNT_TYPES = [
  { id: 'cash', name: '现金', icon: '💵', color: '#22C55E' },
  { id: 'debit', name: '储蓄卡', icon: '🏦', color: '#3B82F6' },
  { id: 'credit', name: '信用卡', icon: '💳', color: '#F43F5E' },
  { id: 'ewallet', name: '电子钱包', icon: '📱', color: '#0EA5E9' },
  { id: 'invest', name: '投资', icon: '📈', color: '#F59E0B' },
  { id: 'loan', name: '借贷', icon: '🤝', color: '#8B5CF6' },
];

export const DEFAULT_CATEGORIES = [
  // 支出
  { id: 'cat_food', name: '餐饮', type: 'expense', icon: '🍜', color: '#F97316' },
  { id: 'cat_traffic', name: '交通', type: 'expense', icon: '🚇', color: '#3B82F6' },
  { id: 'cat_shopping', name: '购物', type: 'expense', icon: '🛍️', color: '#EC4899' },
  { id: 'cat_housing', name: '居住', type: 'expense', icon: '🏠', color: '#8B5CF6' },
  { id: 'cat_fun', name: '娱乐', type: 'expense', icon: '🎬', color: '#F43F5E' },
  { id: 'cat_health', name: '医疗', type: 'expense', icon: '💊', color: '#10B981' },
  { id: 'cat_edu', name: '学习', type: 'expense', icon: '📚', color: '#6366F1' },
  { id: 'cat_comm', name: '通讯', type: 'expense', icon: '📶', color: '#0EA5E9' },
  { id: 'cat_gift', name: '人情', type: 'expense', icon: '🎁', color: '#EAB308' },
  { id: 'cat_travel', name: '旅行', type: 'expense', icon: '✈️', color: '#14B8A6' },
  { id: 'cat_pet', name: '宠物', type: 'expense', icon: '🐾', color: '#A855F7' },
  { id: 'cat_beauty', name: '美容', type: 'expense', icon: '💅', color: '#FB7185' },
  { id: 'cat_sport', name: '运动', type: 'expense', icon: '🏃', color: '#84CC16' },
  { id: 'cat_digital', name: '数码', type: 'expense', icon: '💻', color: '#64748B' },
  { id: 'cat_insurance', name: '保险', type: 'expense', icon: '🛡️', color: '#0D9488' },
  { id: 'cat_other', name: '其他', type: 'expense', icon: '📦', color: '#94A3B8' },
  // 收入
  { id: 'cat_salary', name: '工资', type: 'income', icon: '💰', color: '#16A34A' },
  { id: 'cat_bonus', name: '奖金', type: 'income', icon: '🏆', color: '#F59E0B' },
  { id: 'cat_invest', name: '理财', type: 'income', icon: '📈', color: '#0EA5E9' },
  { id: 'cat_parttime', name: '兼职', type: 'income', icon: '💼', color: '#8B5CF6' },
  { id: 'cat_redpacket', name: '红包', type: 'income', icon: '🧧', color: '#EF4444' },
  { id: 'cat_reimburse', name: '报销', type: 'income', icon: '🧾', color: '#14B8A6' },
  { id: 'cat_income_other', name: '其他', type: 'income', icon: '✨', color: '#94A3B8' },
];

export const DEFAULT_ACCOUNTS = [
  { id: 'acc_cash', name: '现金', type: 'cash', initial: 1200, color: '#22C55E', note: '钱包里的零钱' },
  { id: 'acc_alipay', name: '支付宝', type: 'ewallet', initial: 4800, color: '#1677FF', note: '日常支付主力' },
  { id: 'acc_wechat', name: '微信钱包', type: 'ewallet', initial: 4200, color: '#07C160', note: '小额与红包' },
  { id: 'acc_cmb', name: '招商银行·储蓄卡', type: 'debit', initial: 48600, color: '#E4002B', note: '工资卡' },
  { id: 'acc_credit', name: '招商银行·信用卡', type: 'credit', initial: -2380.5, color: '#B91C1C', note: '每月 20 日还款', creditLimit: 20000, billDay: 5, repayDay: 20 },
];

export const DEFAULT_SETTINGS = {
  appName: '素记',
  ownerName: '',
  currencySymbol: '¥',
  currencyName: '元',
  theme: 'system', // light | dark | system
  accent: 'jade', // jade | indigo | clay | amber
  hideAmount: false,
  budgetAlert: true,
  /** 每月从几号开始统计（1 = 自然月） */
  monthStartDay: 1,
  startOfWeek: 1,
  onboardingDone: false,
  lastBackupAt: null,
  createdAt: null,
};

export function createCategory(data = {}) {
  return {
    id: data.id || uid('cat'),
    name: data.name || '新分类',
    type: data.type === 'income' ? 'income' : 'expense',
    icon: data.icon || '📦',
    color: data.color || '#94A3B8',
    archived: false,
    order: data.order ?? 999,
  };
}

export function createAccount(data = {}) {
  return {
    id: data.id || uid('acc'),
    name: data.name || '新账户',
    type: data.type || 'debit',
    initial: Number(data.initial) || 0,
    color: data.color || '#3B82F6',
    note: data.note || '',
    archived: false,
    order: data.order ?? 999,
    // 信用卡 / 花呗类账户的负债信息
    creditLimit: Math.max(Number(data.creditLimit) || 0, 0),
    billDay: Number(data.billDay) || null,
    repayDay: Number(data.repayDay) || null,
  };
}

export function createEntry(data = {}) {
  return {
    id: data.id || uid('tx'),
    type: data.type === 'income' || data.type === 'transfer' ? data.type : 'expense',
    amount: Math.round((Number(data.amount) || 0) * 100) / 100,
    categoryId: data.categoryId || null,
    accountId: data.accountId || 'acc_cash',
    toAccountId: data.type === 'transfer' ? data.toAccountId || null : null,
    date: data.date || todayISO(),
    time: data.time || nowTime(),
    note: data.note || '',
    tags: Array.isArray(data.tags) ? data.tags.filter(Boolean) : [],
    createdAt: data.createdAt || Date.now(),
    updatedAt: data.updatedAt || Date.now(),
  };
}

export function createBudget(data = {}) {
  return {
    id: data.id || uid('bg'),
    month: data.month || 'default', // 'default' = 每月默认预算
    categoryId: data.categoryId || null, // null = 总预算
    amount: Math.round((Number(data.amount) || 0) * 100) / 100,
  };
}

export function createRecurring(data = {}) {
  return {
    id: data.id || uid('rc'),
    name: data.name || '',
    type: data.type === 'income' ? 'income' : 'expense',
    amount: Math.round((Number(data.amount) || 0) * 100) / 100,
    categoryId: data.categoryId || null,
    accountId: data.accountId || 'acc_cmb',
    note: data.note || '',
    freq: ['daily', 'weekly', 'monthly', 'yearly'].includes(data.freq) ? data.freq : 'monthly',
    nextDate: data.nextDate || todayISO(),
    active: data.active !== false,
    lastPostedAt: data.lastPostedAt || null,
  };
}

export function createInitialState() {
  return {
    version: SCHEMA_VERSION,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    settings: { ...DEFAULT_SETTINGS, createdAt: Date.now() },
    categories: DEFAULT_CATEGORIES.map((c, i) => createCategory({ ...c, order: i })),
    accounts: DEFAULT_ACCOUNTS.map((a, i) => createAccount({ ...a, order: i })),
    entries: [],
    budgets: [
      createBudget({ month: 'default', categoryId: null, amount: 10000 }),
      createBudget({ month: 'default', categoryId: 'cat_food', amount: 2200 }),
      createBudget({ month: 'default', categoryId: 'cat_shopping', amount: 1200 }),
      createBudget({ month: 'default', categoryId: 'cat_traffic', amount: 600 }),
      createBudget({ month: 'default', categoryId: 'cat_fun', amount: 600 }),
    ],
    recurring: [],
    meta: { demoLoaded: false, pinnedNote: '' },
  };
}

/* ---------------------------------- 示例数据 --------------------------------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 生成最近三个月可复现的示例账目，让首次打开就有内容可看 */
export function buildDemoState() {
  const state = createInitialState();
  const rand = mulberry32(20261129);
  const entries = [];
  const today = new Date();
  const start = fromISODate(toISODate(new Date(today.getFullYear(), today.getMonth() - 2, 1)));
  const end = fromISODate(toISODate(today));

  const push = (data) => entries.push(createEntry({ ...data, createdAt: Date.now() + entries.length }));

  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const pickWeighted = (pairs) => {
    const r = rand();
    let acc = 0;
    for (const [item, weight] of pairs) {
      acc += weight;
      if (r <= acc) return item;
    }
    return pairs[pairs.length - 1][0];
  };
  const chance = (p) => rand() < p;
  const money = (min, max) => Math.round((min + rand() * (max - min)) * 100) / 100;

  const foodNotes = ['楼下便利店', '公司食堂', '外卖·麻辣烫', '瑞幸咖啡', '和同事聚餐', '早餐豆浆油条', '沙县小吃', '奶茶', '周末火锅', '生鲜超市'];
  const trafficNotes = ['地铁通勤', '滴滴打车', '公交', '共享单车', '加油', '高铁票'];
  const funNotes = ['电影票', 'Switch 游戏', '剧本杀', 'Livehouse', '视频会员', '音乐会员'];
  const shopNotes = ['优衣库', '日用品补货', '京东下单', '淘宝买鞋', '无印良品', '充电线'];
  const catPick = (type) => state.categories.filter((c) => c.type === type);

  const cursor = new Date(start);
  let salaryMonth = start.getMonth();
  while (cursor <= end) {
    const iso = toISODate(cursor);
    const day = cursor.getDate();
    const isCurrentMonth = cursor.getMonth() === today.getMonth();

    // 工资：每月 10 号
    if (day === 10) {
      push({ type: 'income', amount: 18500, categoryId: 'cat_salary', accountId: 'acc_cmb', date: iso, time: '09:12', note: '月薪' });
      salaryMonth = cursor.getMonth();
    }
    // 房租：每月 5 号
    if (day === 5) {
      push({ type: 'expense', amount: 4200, categoryId: 'cat_housing', accountId: 'acc_cmb', date: iso, time: '10:00', note: '房租' });
    }
    // 固定订阅
    if (day === 1) {
      push({ type: 'expense', amount: 25, categoryId: 'cat_fun', accountId: 'acc_alipay', date: iso, time: '08:00', note: '视频会员' });
    }
    if (day === 8) {
      push({ type: 'expense', amount: 39, categoryId: 'cat_comm', accountId: 'acc_alipay', date: iso, time: '20:15', note: '手机话费' });
    }

    // 日常餐饮 1~3 笔
    if (chance(isCurrentMonth && day === today.getDate() ? 0.55 : 0.82)) {
      const n = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < n; i += 1) {
        push({
          type: 'expense',
          amount: money(9, 68),
          categoryId: 'cat_food',
          accountId: pickWeighted([
            ['acc_alipay', 0.5],
            ['acc_wechat', 0.32],
            ['acc_cash', 0.18],
          ]),
          date: iso,
          time: `${pad2(8 + Math.floor(rand() * 12))}:${pad2(Math.floor(rand() * 60))}`,
          note: pick(foodNotes),
        });
      }
    }
    // 交通
    if (chance(0.6)) {
      push({
        type: 'expense',
        amount: money(4, 46),
        categoryId: 'cat_traffic',
        accountId: pickWeighted([
          ['acc_alipay', 0.6],
          ['acc_wechat', 0.4],
        ]),
        date: iso,
        time: '08:35',
        note: pick(trafficNotes),
      });
    }
    // 购物
    if (chance(0.22)) {
      push({
        type: 'expense',
        amount: money(39, 680),
        categoryId: 'cat_shopping',
        accountId: pickWeighted([
          ['acc_alipay', 0.62],
          ['acc_credit', 0.38],
        ]),
        date: iso,
        time: '21:20',
        note: pick(shopNotes),
      });
    }
    // 娱乐
    if (chance(0.16)) {
      push({
        type: 'expense',
        amount: money(30, 260),
        categoryId: 'cat_fun',
        accountId: pickWeighted([
          ['acc_wechat', 0.58],
          ['acc_alipay', 0.42],
        ]),
        date: iso,
        time: '19:45',
        note: pick(funNotes),
      });
    }
    // 信用卡还款：每月 20 日从储蓄卡转入信用卡
    if (day === 20) {
      push({ type: 'transfer', amount: 900, categoryId: null, accountId: 'acc_cmb', toAccountId: 'acc_credit', date: iso, time: '10:30', note: '信用卡还款' });
    }
    // 理财收益：每月 15 日
    if (day === 15) {
      push({ type: 'income', amount: 128.6, categoryId: 'cat_invest', accountId: 'acc_alipay', date: iso, time: '15:00', note: '余额宝收益' });
    }
    // 其他零散
    if (chance(0.12)) {
      const cat = pick(catPick('expense').filter((c) => !['cat_food', 'cat_traffic', 'cat_shopping', 'cat_fun', 'cat_housing'].includes(c.id)));
      push({ type: 'expense', amount: money(20, 320), categoryId: cat.id, accountId: 'acc_alipay', date: iso, time: '15:10', note: cat.name });
    }
    // 偶尔的转账：储蓄卡 → 支付宝
    if (day === 3) {
      push({ type: 'transfer', amount: 1500, categoryId: null, accountId: 'acc_cmb', toAccountId: 'acc_alipay', date: iso, time: '11:00', note: '转到支付宝' });
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  // 最近几天的额外收入
  push({ type: 'income', amount: 200, categoryId: 'cat_redpacket', accountId: 'acc_wechat', date: todayISO(), time: '12:30', note: '朋友红包' });
  const lastMonth = addMonths(monthKey(), -1);
  push({ type: 'income', amount: 1200, categoryId: 'cat_parttime', accountId: 'acc_alipay', date: `${lastMonth}-22`, time: '18:00', note: '周末设计私活' });

  state.entries = entries;
  state.recurring = [
    createRecurring({ name: '房租', type: 'expense', amount: 4200, categoryId: 'cat_housing', accountId: 'acc_cmb', note: '每月房租', freq: 'monthly', nextDate: `${addMonths(monthKey(), 1)}-05`, active: true }),
    createRecurring({ name: '视频会员', type: 'expense', amount: 25, categoryId: 'cat_fun', accountId: 'acc_alipay', note: '视频会员自动续费', freq: 'monthly', nextDate: `${addMonths(monthKey(), 1)}-01`, active: true }),
    createRecurring({ name: '工资', type: 'income', amount: 18500, categoryId: 'cat_salary', accountId: 'acc_cmb', note: '月薪', freq: 'monthly', nextDate: `${addMonths(monthKey(), 1)}-10`, active: true }),
  ];
  state.settings.onboardingDone = true;
  state.meta.demoLoaded = true;
  state.meta.pinnedNote = '本月少点外卖，多在家做饭 🍳';
  return state;
}
