// 数据导入导出：CSV 导出、备份 JSON、支付宝/微信/通用 CSV 账单解析、日历提醒
import { monthOf, fromISODate, toISODate, pad2, addMonths, monthKey, todayISO, daysInMonth } from './utils.js';
import { suggestCategory } from './selectors.js';
import { nextOccurrence } from './store.js';

export function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCSV(state) {
  const catName = (id) => state.categories.find((c) => c.id === id)?.name || '';
  const accName = (id) => state.accounts.find((a) => a.id === id)?.name || '';
  const typeName = { expense: '支出', income: '收入', transfer: '转账' };
  const header = ['日期', '时间', '类型', '分类', '账户', '目标账户', '金额', '备注', '标签'];
  const rows = [...state.entries]
    .sort((a, b) => (a.date === b.date ? (a.time || '').localeCompare(b.time || '') : a.date < b.date ? -1 : 1))
    .map((e) =>
      [
        e.date,
        e.time || '',
        typeName[e.type] || e.type,
        catName(e.categoryId),
        accName(e.accountId),
        accName(e.toAccountId),
        Number(e.amount).toFixed(2),
        e.note || '',
        (e.tags || []).join(' '),
      ]
        .map(csvEscape)
        .join(','),
    );
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}`;
}

/** 解析 CSV，支持引号、转义、CRLF */
export function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
}

export function parseMoney(value) {
  const s = String(value ?? '')
    .replace(/[¥￥,，\s元]/g, '')
    .replace(/[^\d.\-]/g, '');
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : null;
}

function findHeaderIndex(rows) {
  return rows.findIndex((r) => r.some((cell) => /交易创建时间|交易时间|交易日期/.test(String(cell))));
}

function indexOfHeader(header, patterns) {
  for (let i = 0; i < header.length; i += 1) {
    const cell = String(header[i] || '').trim();
    if (patterns.some((p) => (p instanceof RegExp ? p.test(cell) : cell.includes(p)))) return i;
  }
  return -1;
}

function parseDateTime(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})[日]?\s*(\d{1,2}):(\d{2})?/);
  if (m) {
    return {
      date: `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`,
      time: `${pad2(m[4])}:${m[5] || '00'}`,
    };
  }
  const d = s.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (d) return { date: `${d[1]}-${pad2(d[2])}-${pad2(d[3])}`, time: '12:00' };
  return null;
}

function guessAccount(state, paymentText) {
  const text = String(paymentText || '');
  const accounts = state.accounts || [];
  const found = accounts.find((a) => a.name && text.includes(a.name));
  if (found) return found;
  if (/花呗|白条/.test(text)) return accounts.find((a) => a.type === 'credit') || accounts.find((a) => /支付宝/.test(a.name));
  if (/信用卡/.test(text)) return accounts.find((a) => a.type === 'credit');
  if (/支付宝|余额宝/.test(text)) return accounts.find((a) => /支付宝/.test(a.name)) || accounts.find((a) => a.type === 'ewallet');
  if (/微信|零钱/.test(text)) return accounts.find((a) => /微信/.test(a.name)) || accounts.find((a) => a.type === 'ewallet');
  if (/银行|储蓄卡|借记卡/.test(text)) return accounts.find((a) => a.type === 'debit');
  if (/现金/.test(text)) return accounts.find((a) => a.type === 'cash');
  return accounts[0] || null;
}

/**
 * 解析支付宝 / 微信 / 通用 CSV 账单
 * @returns {{entries: object[], stats: object}}
 */
export function parseImport(text, state) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('文件为空或无法解析');

  // 通用格式（素记导出的 CSV）
  const genericHeader = rows[0].map((c) => String(c).trim());
  if (genericHeader.includes('日期') && genericHeader.includes('金额')) {
    return parseGeneric(rows, state);
  }

  const headerRow = findHeaderIndex(rows);
  if (headerRow < 0) throw new Error('没找到账单表头（需要「交易时间」等列），请确认是支付宝/微信导出的 CSV');
  const header = rows[headerRow].map((c) => String(c).trim());
  const body = rows.slice(headerRow + 1);

  const col = {
    time: indexOfHeader(header, [/交易创建时间/, /交易时间/, /交易日期/]),
    amount: indexOfHeader(header, [/金额/]),
    direction: indexOfHeader(header, [/收\/支/, /收支/]),
    category: indexOfHeader(header, [/交易分类/, /分类/]),
    peer: indexOfHeader(header, [/交易对方/, /对方/]),
    product: indexOfHeader(header, [/商品说明/, /商品/, /备注/]),
    payment: indexOfHeader(header, [/收\/付款方式/, /支付方式/, /付款方式/, /账户/]),
    status: indexOfHeader(header, [/交易状态/, /当前状态/, /状态/]),
    type: indexOfHeader(header, [/交易类型/]),
  };
  if (col.time < 0 || col.amount < 0) throw new Error('账单缺少「交易时间」或「金额」列');

  const entries = [];
  let skipped = 0;
  let duplicates = 0;
  const existing = new Set(
    (state.entries || []).map((e) => `${e.date}|${e.time}|${e.type}|${Math.round(e.amount * 100)}|${e.note}`),
  );

  for (const r of body) {
    const dt = parseDateTime(r[col.time]);
    const amount = parseMoney(r[col.amount]);
    const direction = col.direction >= 0 ? String(r[col.direction] || '').trim() : '';
    const status = col.status >= 0 ? String(r[col.status] || '') : '';
    if (!dt || !amount) {
      skipped += 1;
      continue;
    }
    if (/不计收支|交易关闭|已关闭/.test(direction + status)) {
      skipped += 1;
      continue;
    }
    let type = 'expense';
    if (/收入|收款|退款/.test(direction)) type = 'income';
    else if (/支出|付款/.test(direction)) type = 'expense';
    else if (/转账/.test(col.type >= 0 ? String(r[col.type] || '') : '')) type = 'transfer';
    else if (!direction) type = 'expense';

    const note = [r[col.peer], r[col.product]].filter(Boolean).map((s) => String(s).trim()).filter(Boolean).join(' · ').slice(0, 60);
    const payText = col.payment >= 0 ? r[col.payment] : '';
    const account = guessAccount(state, payText);
    const cat = suggestCategory(state, note, type === 'income' ? 'income' : 'expense');
    const key = `${dt.date}|${dt.time}|${type}|${Math.round(amount * 100)}|${note}`;
    if (existing.has(key)) {
      duplicates += 1;
      continue;
    }
    existing.add(key);
    entries.push({
      type,
      amount,
      categoryId: cat?.id || (type === 'income' ? 'cat_income_other' : 'cat_other'),
      accountId: account?.id || state.accounts[0]?.id,
      toAccountId: null,
      date: dt.date,
      time: dt.time,
      note,
      tags: ['导入'],
    });
  }

  return {
    entries,
    stats: {
      format: /交易创建时间/.test(header.join('')) ? '支付宝' : '微信/其他',
      total: entries.length,
      skipped,
      duplicates,
      income: entries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0),
      expense: entries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0),
      minDate: entries.reduce((min, e) => (!min || e.date < min ? e.date : min), ''),
      maxDate: entries.reduce((max, e) => (!max || e.date > max ? e.date : max), ''),
    },
  };
}

function parseGeneric(rows, state) {
  const header = rows[0].map((c) => String(c).trim());
  const idx = {
    date: header.indexOf('日期'),
    time: header.indexOf('时间'),
    type: header.indexOf('类型'),
    category: header.indexOf('分类'),
    account: header.indexOf('账户'),
    target: header.indexOf('目标账户'),
    amount: header.indexOf('金额'),
    note: header.indexOf('备注'),
    tags: header.indexOf('标签'),
  };
  const entries = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const dt = parseDateTime(idx.date >= 0 ? r[idx.date] : '');
    const amount = parseMoney(r[idx.amount]);
    if (!dt || !amount) {
      skipped += 1;
      continue;
    }
    const typeText = idx.type >= 0 ? String(r[idx.type]) : '支出';
    const type = /收入/.test(typeText) ? 'income' : /转账/.test(typeText) ? 'transfer' : 'expense';
    const catName = idx.category >= 0 ? String(r[idx.category] || '').trim() : '';
    const cat = (state.categories || []).find((c) => c.name === catName && c.type === (type === 'income' ? 'income' : 'expense'));
    const accName = idx.account >= 0 ? String(r[idx.account] || '').trim() : '';
    const acc = (state.accounts || []).find((a) => a.name === accName) || state.accounts[0];
    const targetName = idx.target >= 0 ? String(r[idx.target] || '').trim() : '';
    const target = (state.accounts || []).find((a) => a.name === targetName);
    entries.push({
      type,
      amount,
      categoryId: type === 'transfer' ? null : cat?.id || null,
      accountId: acc?.id,
      toAccountId: type === 'transfer' ? target?.id || null : null,
      date: dt.date,
      time: idx.time >= 0 && r[idx.time] ? String(r[idx.time]) : dt.time,
      note: idx.note >= 0 ? String(r[idx.note] || '') : '',
      tags: idx.tags >= 0 ? String(r[idx.tags] || '').split(/\s+/).filter(Boolean) : [],
    });
  }
  return {
    entries,
    stats: {
      format: '素记 CSV',
      total: entries.length,
      skipped,
      duplicates: 0,
      income: entries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0),
      expense: entries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0),
      minDate: entries.reduce((min, e) => (!min || e.date < min ? e.date : min), ''),
      maxDate: entries.reduce((max, e) => (!max || e.date > max ? e.date : max), ''),
    },
  };
}

export function backupFileName(prefix = '素记备份') {
  const d = new Date();
  return `${prefix}-${toISODate(d)}-${pad2(d.getHours())}${pad2(d.getMinutes())}.json`;
}

/* ------------------------------- 日历提醒 ------------------------------- */
function icsEscape(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(iso) {
  return String(iso).replace(/-/g, '');
}

/**
 * 生成 .ics 日历：把周期账单与信用卡还款日写进手机日历，绕开 PWA 无推送的限制
 */
export function exportICS(state, { months = 12, today = todayISO() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SuJi//Ledger//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:素记 · 账单提醒',
    'X-WR-TIMEZONE:Asia/Shanghai',
  ];
  const endMonth = addMonths(monthOf(today), months);
  const until = `${endMonth}-01`;

  const pushEvent = (date, summary, description, uidStr, alarmHours = 9) => {
    const next = fromISODate(date);
    next.setDate(next.getDate() + 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uidStr}@suji.local`,
      `DTSTAMP:${icsDate(today)}T000000Z`,
      `DTSTART;VALUE=DATE:${icsDate(date)}`,
      `DTEND;VALUE=DATE:${icsDate(toISODate(next))}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      'BEGIN:VALARM',
      `TRIGGER:-PT${alarmHours}H`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(summary)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  };

  for (const rule of state.recurring || []) {
    if (!rule.active) continue;
    const cat = (state.categories || []).find((c) => c.id === rule.categoryId);
    let date = rule.nextDate;
    let guard = 0;
    while (date && date < until && guard < 500) {
      pushEvent(date, `${rule.type === 'income' ? '收入' : '支出'} · ${rule.name}`, `金额 ${Number(rule.amount).toFixed(2)} 元${cat ? ` · ${cat.name}` : ''}`, `${rule.id}-${date}`);
      date = nextOccurrence(date, rule.freq);
      guard += 1;
    }
  }

  for (const account of state.accounts || []) {
    if (account.type !== 'credit' || !account.repayDay) continue;
    for (let i = 0; i < months; i += 1) {
      const month = addMonths(monthOf(today), i);
      const day = Math.min(account.repayDay, daysInMonth(month));
      const date = `${month}-${pad2(day)}`;
      if (date < today) continue;
      pushEvent(date, `${account.name} · 还款日`, `记得还清本期账单，避免利息`, `${account.id}-${date}`, 10);
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
