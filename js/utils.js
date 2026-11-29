// 纯工具函数：不依赖 DOM，方便 node --test 直接测试
export const CN_WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export const MS_DAY = 86400000;

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export const pad2 = (n) => String(n).padStart(2, '0');

export function toISODate(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fromISODate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayISO() {
  return toISODate(new Date());
}

export function nowTime() {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function monthOf(iso) {
  return String(iso).slice(0, 7);
}

export function parseMonth(key) {
  const [y, m] = String(key).split('-').map(Number);
  return { year: y, month: m };
}

export function addMonths(key, delta) {
  const { year, month } = parseMonth(key);
  const d = new Date(year, month - 1 + delta, 1);
  return monthKey(d);
}

export function addDays(iso, delta) {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

export function monthLabel(key, style = 'long') {
  const { year, month } = parseMonth(key);
  return style === 'short' ? `${month}月` : `${year}年${month}月`;
}

export function daysInMonth(key) {
  const { year, month } = parseMonth(key);
  return new Date(year, month, 0).getDate();
}

export function weekdayOf(iso) {
  return fromISODate(iso).getDay();
}

export function dateLabel(iso) {
  const d = fromISODate(iso);
  const today = fromISODate(todayISO());
  const diff = Math.round((d - today) / MS_DAY);
  if (diff === 0) return '今天';
  if (diff === -1) return '昨天';
  if (diff === -2) return '前天';
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  if (d.getFullYear() === today.getFullYear()) return `${md} 周${CN_WEEK[d.getDay()]}`;
  return `${d.getFullYear()}年${md}`;
}

export function shortDateLabel(iso) {
  const d = fromISODate(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatMoney(value, opts = {}) {
  const { symbol = '¥', decimals = 2, sign = false, trim = false } = opts;
  const n = Number(value);
  const num = Number.isFinite(n) ? n : 0;
  const neg = num < 0;
  const abs = Math.abs(num);
  let body = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (trim) body = body.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  const lead = neg ? '-' : sign && num > 0 ? '+' : '';
  return `${lead}${symbol}${body}`;
}

export function formatCompact(n) {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2).replace(/\.?0+$/, '')}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, '')}万`;
  return `${sign}${Math.round(abs)}`;
}

export function formatPercent(ratio, digits = 0) {
  const n = Number(ratio);
  if (!Number.isFinite(n)) return '0%';
  return `${(n * 100).toFixed(digits)}%`;
}

/** 计算器式金额表达式：支持 + - * / 与括号，非法输入返回 null */
export function evalAmount(input) {
  const expr = String(input ?? '')
    .replace(/\s+/g, '')
    .replace(/[×xX]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/，/g, '');
  if (!expr) return null;
  if (!/^[0-9+\-*/().]+$/.test(expr)) return null;

  const tokens = expr.match(/\d+\.?\d*|\.\d+|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== expr) return null;

  const prec = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const out = [];
  const ops = [];
  let prev = null; // null | 'num' | 'op' | 'open'

  for (const t of tokens) {
    if (/^[\d.]/.test(t)) {
      if (!Number.isFinite(parseFloat(t))) return null;
      out.push(parseFloat(t));
      prev = 'num';
    } else if (t === '(') {
      ops.push(t);
      prev = 'open';
    } else if (t === ')') {
      while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop());
      if (!ops.length) return null;
      ops.pop();
      prev = 'num';
    } else {
      // 一元负号
      if (t === '-' && (prev === null || prev === 'op' || prev === 'open')) {
        out.push(0);
      } else if (prev !== 'num' && prev !== ')') {
        return null;
      }
      while (ops.length && prec[ops[ops.length - 1]] >= prec[t]) out.push(ops.pop());
      ops.push(t);
      prev = 'op';
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op === '(') return null;
    out.push(op);
  }

  const stack = [];
  for (const t of out) {
    if (typeof t === 'number') stack.push(t);
    else {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) return null;
      const r = t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : a / b;
      if (!Number.isFinite(r)) return null;
      stack.push(r);
    }
  }
  if (stack.length !== 1) return null;
  return Math.round(stack[0] * 100) / 100;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function debounce(fn, ms = 120) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function sumBy(list, fn) {
  return (list || []).reduce((acc, item) => acc + (Number(fn(item)) || 0), 0);
}

export function groupBy(list, fn) {
  const map = new Map();
  for (const item of list || []) {
    const key = fn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

export function sortByDateDesc(a, b) {
  if (a.date === b.date) return (b.time || '').localeCompare(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0);
  return a.date < b.date ? 1 : -1;
}

/** UTF-8 文本转 base64（分块处理，避免大文本爆栈） */
export function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function hasNativeShell() {
  return typeof globalThis.AndroidShell !== 'undefined' && globalThis.AndroidShell !== null;
}

/**
 * 导出文件。浏览器里走 Blob 下载；Android APK 里通过原生桥写入系统「下载」目录，
 * 返回保存后的显示路径（浏览器返回 undefined）。
 */
export function downloadFile(filename, content, mime = 'application/json') {
  const bridge = globalThis.AndroidShell;
  if (bridge && typeof bridge.saveFile === 'function') {
    try {
      if (typeof content === 'string') {
        const saved = bridge.saveFile(filename, mime, utf8ToBase64(content));
        if (saved) return saved;
      } else if (typeof Blob !== 'undefined' && content instanceof Blob) {
        return content.arrayBuffer().then((buffer) => {
          const bytes = new Uint8Array(buffer);
          let binary = '';
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
          }
          return bridge.saveFile(filename, mime, btoa(binary));
        });
      }
    } catch (err) {
      console.warn('[suji] 原生保存失败，回退浏览器下载', err);
    }
  }

  const blob = content instanceof Blob ? content : new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return undefined;
}

export function pickTextFile(accept = '.json,.csv,text/plain') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      resolve({ name: file.name, text: await file.text() });
    });
    document.body.appendChild(input);
    input.click();
  });
}

export function isSameMonth(iso, key) {
  return monthOf(iso) === key;
}
