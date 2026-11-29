import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, openModal, confirmDialog, emptyState, progressBar } from '../ui.js';
import {
  summarize,
  budgetStatus,
  frequentEntries,
  getCategory,
  getAccount,
  netWorth,
} from '../selectors.js';
import { monthKey, monthLabel, addMonths, dateLabel, groupBy, sumBy } from '../utils.js';

export default function createHome(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  let month = monthKey();
  const state = () => store.getState();

  el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'prev-month') {
      month = addMonths(month, -1);
      render();
    } else if (action === 'next-month') {
      if (month < monthKey()) {
        month = addMonths(month, 1);
        render();
      }
    } else if (action === 'this-month') {
      month = monthKey();
      render();
    } else if (action === 'toggle-hide') {
      store.setSettings({ hideAmount: !state().settings.hideAmount });
    } else if (action === 'open-entry') {
      openEntryModal(btn.dataset.id);
    } else if (action === 'quick') {
      ctx.navigate(btn.dataset.href);
    } else if (action === 'first-entry') {
      ctx.navigate('/add');
    } else if (action === 'load-demo') {
      store.loadDemo();
      month = monthKey();
      toast('已载入示例数据，随意翻翻看', 'success');
    }
  });

  function greeting() {
    const hour = new Date().getHours();
    const prefix = hour < 5 ? '夜深了' : hour < 9 ? '早上好' : hour < 12 ? '上午好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    const name = state().settings.ownerName;
    return name ? `${prefix}，${name}` : prefix;
  }

  function renderWelcome(s) {
    return `
      <header class="home-head">
        <div>
          <div class="hello">${greeting()}</div>
          <div class="home-title">${escapeHtml(s.settings.appName || '素记')}</div>
        </div>
      </header>
      <section class="welcome">
        <div class="eyebrow">本地优先 · 无需注册</div>
        <h1>只属于你的账本</h1>
        <p>没有账号、没有广告、没有云端同步。所有数据都保存在这台设备的浏览器里，你可以随时导出成文件带走。</p>
        <div class="welcome-actions">
          <button class="btn btn-primary" data-action="first-entry">${icons.plus}记第一笔</button>
          <button class="btn btn-outline" data-action="load-demo">载入示例数据</button>
        </div>
        <div class="feature-grid">
          <div class="feature"><div class="f-icon">⚡️</div><div class="f-title">3 秒记一笔</div><div class="f-desc">数字键盘 + 常用模板，记完即走</div></div>
          <div class="feature"><div class="f-icon">🧠</div><div class="f-title">智能分类</div><div class="f-desc">输入备注，自动猜出分类</div></div>
          <div class="feature"><div class="f-icon">📊</div><div class="f-title">看得懂的统计</div><div class="f-desc">分类占比、趋势、消费热力图</div></div>
          <div class="feature"><div class="f-icon">🔒</div><div class="f-title">数据属于你</div><div class="f-desc">JSON / CSV 随时导出</div></div>
        </div>
      </section>
      ${emptyState({ icon: '📒', title: '还没有账目', desc: '点上面的按钮记第一笔，或者先载入示例数据体验一下。' })}`;
  }

  function quickChips(s) {
    const freq = frequentEntries(s, 40).filter((item) => item.type === 'expense');
    const seen = new Set();
    const picked = [];
    for (const item of freq) {
      const key = item.categoryId || item.note;
      if (seen.has(key)) continue;
      seen.add(key);
      picked.push(item);
      if (picked.length >= 6) break;
    }
    const chips = picked.length
      ? picked
      : [...(s.categories || [])].filter((c) => c.type === 'expense').slice(0, 6).map((c) => ({ type: 'expense', categoryId: c.id, accountId: s.accounts[0]?.id, amount: 0, note: '' }));
    return `<div class="quick-row">${chips
      .map((item) => {
        const cat = getCategory(s, item.categoryId);
        const params = new URLSearchParams({ type: item.type || 'expense' });
        if (item.categoryId) params.set('categoryId', item.categoryId);
        if (item.accountId) params.set('accountId', item.accountId);
        if (item.amount) params.set('amount', String(item.amount));
        if (item.note) params.set('note', item.note);
        return `<button class="quick-chip" data-action="quick" data-href="/add?${params.toString()}">
          <span class="q-emoji">${cat?.icon || '📝'}</span>
          <span>${escapeHtml(item.note || cat?.name || '记一笔')}</span>
          ${item.amount ? `<span class="q-amount">¥${Number(item.amount).toFixed(0)}</span>` : ''}
        </button>`;
      })
      .join('')}</div>`;
  }

  function entryRow(s, entry) {
    const cat = getCategory(s, entry.categoryId);
    const acc = getAccount(s, entry.accountId);
    const to = getAccount(s, entry.toAccountId);
    const sign = entry.type === 'expense' ? '-' : entry.type === 'income' ? '+' : '';
    const cls = entry.type === 'expense' ? 'is-expense' : entry.type === 'income' ? 'is-income' : 'is-transfer';
    const title = entry.note || (entry.type === 'transfer' ? `转账到${to?.name || ''}` : cat?.name || '未分类');
    const sub = entry.type === 'transfer' ? `${acc?.name || '?'} → ${to?.name || '?'}` : `${cat?.name || '未分类'} · ${acc?.name || '?'}`;
    return `<button class="tx" data-action="open-entry" data-id="${entry.id}">
      <span class="tx-icon" style="--cat-color:${entry.type === 'transfer' ? 'var(--accent)' : cat?.color || '#94A3B8'}">${entry.type === 'transfer' ? icons.swap : cat?.icon || '📦'}</span>
      <span class="tx-main">
        <span class="tx-title">${escapeHtml(title)}</span>
        <span class="tx-sub">${escapeHtml(sub)}</span>
      </span>
      <span class="tx-amount ${cls}">${sign}${money(entry.amount)}</span>
    </button>`;
  }

  function monthList(s) {
    const sum = summarize(s, month);
    if (!sum.entries.length) {
      return emptyState({
        icon: '🗒️',
        title: '这个月还没有记录',
        desc: '从一笔早餐开始，慢慢就有感觉了。',
        action: `<a class="btn btn-primary btn-sm" href="#/add">记一笔</a>`,
      });
    }
    const groups = groupBy(sum.entries, (e) => e.date);
    const dates = [...groups.keys()].sort().reverse();
    return `<div class="month-list">${dates
      .map((date) => {
        const items = groups.get(date);
        const dayExpense = sumBy(items.filter((e) => e.type === 'expense'), (e) => e.amount);
        const dayIncome = sumBy(items.filter((e) => e.type === 'income'), (e) => e.amount);
        const totalText = dayExpense > 0 ? `支出 ${money(dayExpense)}` : dayIncome > 0 ? `收入 ${money(dayIncome)}` : '';
        return `<section class="day-group">
          <div class="day-head"><span>${dateLabel(date)}</span><span class="day-total">${totalText}</span></div>
          ${items.map((e) => entryRow(s, e)).join('')}
        </section>`;
      })
      .join('')}</div>`;
  }

  function openEntryModal(id) {
    const s = state();
    const entry = s.entries.find((e) => e.id === id);
    if (!entry) return;
    const cat = getCategory(s, entry.categoryId);
    const acc = getAccount(s, entry.accountId);
    const to = getAccount(s, entry.toAccountId);
    const typeLabel = { expense: '支出', income: '收入', transfer: '转账' }[entry.type] || '支出';
    const sign = entry.type === 'expense' ? '-' : entry.type === 'income' ? '+' : '';
    const rows = [
      ['分类', entry.type === 'transfer' ? '账户互转' : `${cat?.icon || ''} ${cat?.name || '未分类'}`],
      ['账户', entry.type === 'transfer' ? `${acc?.name || '?'} → ${to?.name || '?'}` : acc?.name || '?'],
      ['日期', `${entry.date} ${entry.time || ''}`],
    ];
    const { close } = openModal({
      title: '账目详情',
      body: `
        <div class="detail-amount ${entry.type === 'expense' ? 'expense-text' : entry.type === 'income' ? 'income-text' : ''}">${sign}${money(entry.amount)}</div>
        <div class="detail-meta">
          ${rows.map(([k, v]) => `<div class="detail-row"><span>${k}</span><strong>${escapeHtml(v)}</strong></div>`).join('')}
          ${entry.note ? `<div class="detail-row"><span>备注</span><strong>${escapeHtml(entry.note)}</strong></div>` : ''}
          <div class="detail-row"><span>类型</span><strong>${typeLabel}</strong></div>
        </div>
        <button class="btn btn-ghost btn-sm detail-delete" data-act="delete">${icons.trash}删除这笔</button>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>关闭</button>
        <button type="button" class="btn btn-outline" data-act="copy">${icons.copy}复制</button>
        <button type="button" class="btn btn-primary" data-act="edit">${icons.edit}编辑</button>`,
      onMount(dialog) {
        dialog.querySelector('[data-act="edit"]').addEventListener('click', () => {
          close();
          ctx.navigate(`/edit/${entry.id}`);
        });
        dialog.querySelector('[data-act="copy"]').addEventListener('click', () => {
          close();
          store.duplicateEntry(entry.id);
          toast('已复制为今天的一笔', 'success');
        });
        dialog.querySelector('[data-act="delete"]').addEventListener('click', async () => {
          close();
          const ok = await confirmDialog({ title: '删除这笔账目？', message: '删除后无法恢复，可在备份中找回。', confirmText: '删除' });
          if (!ok) return;
          store.deleteEntry(entry.id);
          toast('已删除');
        });
      },
    });
  }

  function html() {
    const s = state();
    if (!s.entries.length && !s.settings.onboardingDone) return renderWelcome(s);

    const sum = summarize(s, month);
    const prevSum = summarize(s, addMonths(month, -1));
    const isCurrent = month === monthKey();
    const budget = budgetStatus(s, month);
    const delta = prevSum.expense > 0 ? (sum.expense - prevSum.expense) / prevSum.expense : null;
    const deltaText =
      delta === null
        ? '上月暂无记录'
        : `较上月 ${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta * 100).toFixed(1)}%`;
    const deltaClass = delta === null ? '' : delta >= 0 ? 'up' : 'down';

    return `
      <header class="home-head">
        <div>
          <div class="hello">${escapeHtml(greeting())}</div>
          <div class="home-title">
            <span class="month-switch">
              <button data-action="prev-month" aria-label="上个月">${icons.chevronLeft}</button>
              <span class="month-label">${monthLabel(month)}</span>
              <button data-action="next-month" aria-label="下个月" ${isCurrent ? 'disabled' : ''}>${icons.chevronRight}</button>
            </span>
            ${isCurrent ? '' : `<button class="month-back" data-action="this-month">回到本月</button>`}
          </div>
        </div>
        <div class="head-tools">
          <a class="btn btn-primary btn-sm only-desktop" href="#/add">${icons.plus}记一笔</a>
          <button class="icon-btn" data-action="toggle-hide" aria-label="${s.settings.hideAmount ? '显示金额' : '隐藏金额'}">${s.settings.hideAmount ? icons.eyeOff : icons.eye}</button>
          <a class="icon-btn" href="#/search" aria-label="搜索">${icons.search}</a>
        </div>
      </header>

      <section class="hero">
        <div class="hero-label">本月支出</div>
        <div class="hero-amount">${money(sum.expense)}</div>
        <div class="hero-compare">
          <span class="${deltaClass}">${deltaText}</span>
          <span class="faint">· ${sum.expenseCount} 笔 · 日均 ${money(sum.avgPerDay)}</span>
        </div>
        <div class="hero-metrics">
          <div class="metric"><div class="k">收入</div><div class="v income-text">${money(sum.income)}</div></div>
          <div class="metric"><div class="k">结余</div><div class="v">${money(sum.balance)}</div></div>
          <div class="metric"><div class="k">净资产</div><div class="v">${money(netWorth(s))}</div></div>
        </div>
      </section>

      ${quickChips(s)}

      ${
        budget.hasBudget
          ? `<div class="budget-mini">
              <div class="bm-head">
                <span>${monthLabel(month)}预算 · 已用 ${Math.round(budget.ratio * 100)}%</span>
                <span class="bm-num">${money(budget.spent)} / ${money(budget.total)}</span>
              </div>
              ${progressBar(Math.min(budget.ratio, 1), { color: budget.overBudget ? 'var(--danger)' : 'var(--accent)' })}
              <div class="bm-foot">
                <span>${budget.overBudget ? `已超支 ${money(-budget.remaining)}` : `还剩 ${money(budget.remaining)}`}</span>
                <span>${isCurrent ? `日均可用 ${money(budget.dailyAllowance)}` : '本月已结束'}</span>
              </div>
            </div>`
          : `<div class="budget-mini"><div class="bm-head"><span>还没有设置预算</span><a class="section-link" href="#/budget">去设置 ›</a></div><div class="bm-foot"><span>给花钱定个上限，月底不慌</span></div></div>`
      }

      ${s.meta?.pinnedNote ? `<div class="hint-banner" style="margin-top:13px">${icons.sparkles}<span>${escapeHtml(s.meta.pinnedNote)}</span></div>` : ''}

      <div class="section-head">
        <h2>本月流水</h2>
        <a class="section-link" href="#/stats">查看统计 ${icons.chevronRight}</a>
      </div>
      ${monthList(s)}
    `;
  }

  function render() {
    el.innerHTML = html();
  }

  return { el, render };
}
