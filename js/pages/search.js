import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, emptyState } from '../ui.js';
import { searchEntries, getCategory, getAccount } from '../selectors.js';
import { dateLabel, groupBy, sumBy, escapeHtml as esc } from '../utils.js';

export default function createSearch(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  const s0 = store.getState();
  const filters = {
    keyword: '',
    type: 'all',
    categoryId: ctx.query?.categoryId || 'all',
    accountId: ctx.query?.accountId || 'all',
    from: '',
    to: '',
  };

  el.innerHTML = `
    <div class="back-head">
      <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.back}</button>
      <div class="page-title" style="flex:1">搜索</div>
    </div>
    <div class="search-input-wrap">
      ${icons.search}
      <input class="search-input" type="search" placeholder="搜备注、分类、账户、金额…" autocomplete="off" />
      <button class="search-clear" data-action="clear" aria-label="清空" style="display:none">${icons.close}</button>
    </div>
    <div class="filter-bar" style="margin-top:12px">
      <div class="segmented">
        ${[
          ['all', '全部'],
          ['expense', '支出'],
          ['income', '收入'],
          ['transfer', '转账'],
        ]
          .map(([value, label]) => `<button data-type="${value}" class="${filters.type === value ? 'is-active' : ''}">${label}</button>`)
          .join('')}
      </div>
      <select class="input" data-filter="categoryId" style="width:auto;height:34px;border-radius:10px;font-size:12.5px;padding:0 30px 0 10px">
        <option value="all">全部分类</option>
        ${s0.categories.map((c) => `<option value="${c.id}" ${filters.categoryId === c.id ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}
      </select>
      <select class="input" data-filter="accountId" style="width:auto;height:34px;border-radius:10px;font-size:12.5px;padding:0 30px 0 10px">
        <option value="all">全部账户</option>
        ${s0.accounts.map((a) => `<option value="${a.id}" ${filters.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
      </select>
    </div>
    <div class="filter-bar">
      <label class="meta-chip" style="height:34px;font-size:12px">${icons.calendar}从<input type="date" data-filter="from" style="position:absolute;inset:0;opacity:0" /></label>
      <label class="meta-chip" style="height:34px;font-size:12px">${icons.calendar}到<input type="date" data-filter="to" style="position:absolute;inset:0;opacity:0" /></label>
      <button class="btn btn-ghost btn-sm" data-action="reset-filters">${icons.refresh}重置</button>
    </div>
    <div id="search-results"></div>
  `;

  const input = el.querySelector('.search-input');
  const results = el.querySelector('#search-results');

  function renderResults() {
    const s = store.getState();
    const list = searchEntries(s, filters);
    const totalExpense = sumBy(list.filter((e) => e.type === 'expense'), (e) => e.amount);
    const totalIncome = sumBy(list.filter((e) => e.type === 'income'), (e) => e.amount);

    el.querySelector('.search-clear').style.display = filters.keyword ? 'grid' : 'none';

    if (!list.length) {
      results.innerHTML = emptyState({
        icon: '🔍',
        title: '没有找到匹配的账目',
        desc: filters.keyword ? '换个关键词，或者放宽筛选条件试试。' : '输入关键词开始搜索。',
      });
      return;
    }

    const groups = groupBy(list, (e) => e.date);
    const dates = [...groups.keys()].sort().reverse();
    results.innerHTML = `
      <div class="search-summary">
        <span>找到 <b>${list.length}</b> 笔</span>
        <span>支出 <b>${money(totalExpense)}</b></span>
        <span>收入 <b>${money(totalIncome)}</b></span>
      </div>
      ${dates
        .map((date) => {
          const items = groups.get(date);
          return `<section class="day-group">
            <div class="day-head"><span>${dateLabel(date)}</span><span class="day-total">${items.length} 笔</span></div>
            ${items
              .map((e) => {
                const cat = getCategory(s, e.categoryId);
                const acc = getAccount(s, e.accountId);
                const sign = e.type === 'expense' ? '-' : e.type === 'income' ? '+' : '';
                return `<button class="tx" data-id="${e.id}">
                  <span class="tx-icon" style="--cat-color:${e.type === 'transfer' ? 'var(--accent)' : cat?.color || '#94A3B8'}">${e.type === 'transfer' ? icons.swap : cat?.icon || '📦'}</span>
                  <span class="tx-main"><span class="tx-title">${escapeHtml(e.note || cat?.name || '未分类')}</span><span class="tx-sub">${escapeHtml(cat?.name || '转账')} · ${escapeHtml(acc?.name || '')}</span></span>
                  <span class="tx-amount ${e.type === 'income' ? 'is-income' : e.type === 'transfer' ? 'is-transfer' : 'is-expense'}">${sign}${money(e.amount)}</span>
                </button>`;
              })
              .join('')}
          </section>`;
        })
        .join('')}
      <p class="field-hint" style="text-align:center;margin:14px 0 6px">最多展示全部匹配结果 · 点条目可编辑</p>
    `;
  }

  input.addEventListener('input', () => {
    filters.keyword = input.value.trim();
    renderResults();
  });

  el.addEventListener('change', (event) => {
    const field = event.target.dataset.filter;
    if (!field) return;
    filters[field] = event.target.value;
    renderResults();
  });

  el.addEventListener('click', (event) => {
    const typeBtn = event.target.closest('[data-type]');
    if (typeBtn && typeBtn.dataset.type) {
      filters.type = typeBtn.dataset.type;
      el.querySelectorAll('[data-type]').forEach((n) => n.classList.toggle('is-active', n.dataset.type === filters.type));
      renderResults();
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'back') return ctx.navigate('/');
    if (action === 'clear') {
      filters.keyword = '';
      input.value = '';
      renderResults();
      input.focus();
      return;
    }
    if (action === 'reset-filters') {
      Object.assign(filters, { keyword: '', type: 'all', categoryId: 'all', accountId: 'all', from: '', to: '' });
      input.value = '';
      el.querySelectorAll('[data-type]').forEach((n) => n.classList.toggle('is-active', n.dataset.type === 'all'));
      el.querySelector('[data-filter="categoryId"]').value = 'all';
      el.querySelector('[data-filter="accountId"]').value = 'all';
      el.querySelector('[data-filter="from"]').value = '';
      el.querySelector('[data-filter="to"]').value = '';
      renderResults();
      return;
    }
    const row = event.target.closest('.tx[data-id]');
    if (row) ctx.navigate(`/edit/${row.dataset.id}`);
  });

  function render() {
    renderResults();
  }

  return { el, render, reactive: false };
}
