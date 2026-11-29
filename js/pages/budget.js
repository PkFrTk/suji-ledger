import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, openFormModal, emptyState, progressBar, field } from '../ui.js';
import { budgetStatus, summarize, resolveBudget } from '../selectors.js';
import { monthKey, monthLabel, addMonths, formatPercent } from '../utils.js';
import { ring } from '../charts.js';

export default function createBudget(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  let month = monthKey();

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
    } else if (action === 'edit-budget') {
      openBudgetModal();
    }
  });

  function openBudgetModal() {
    const s = store.getState();
    const status = budgetStatus(s, month);
    const expenseCats = s.categories.filter((c) => c.type === 'expense' && !c.archived);
    const rows = expenseCats
      .map((c) => {
        const rule = resolveBudget(s, month, c.id);
        return `<label class="budget-input-row">
          <span class="bi-icon" style="--cat-color:${c.color}">${c.icon}</span>
          <span class="bi-name">${escapeHtml(c.name)}</span>
          <span class="bi-input"><input class="input" type="number" min="0" step="50" name="cat_${c.id}" value="${rule?.amount || ''}" placeholder="不限" /></span>
        </label>`;
      })
      .join('');

    openFormModal({
      title: '设置预算',
      size: 'md',
      submitText: '保存预算',
      body: `${field({ label: '每月总预算', name: 'total', type: 'number', value: status.total ? String(status.total) : '', placeholder: '例如 8000', attrs: 'min="0" step="100"' })}
        <p class="field-hint" style="margin:-6px 0 12px">预算按「每月默认」保存，之后每个月自动沿用；这个月已经产生的支出会实时计算进度。</p>
        <div class="settings-label">分类预算（可选）</div>
        <div class="budget-input-list">${rows}</div>`,
      onSubmit: (data) => {
        const categories = {};
        for (const c of expenseCats) {
          const raw = data.get(`cat_${c.id}`);
          if (raw !== null && raw !== '') categories[c.id] = Number(raw) || 0;
          else categories[c.id] = 0;
        }
        store.applyBudgetPlan({ month: 'default', total: Number(data.get('total')) || 0, categories });
        toast('预算已保存', 'success');
        return true;
      },
    });
  }

  function hero(s, status, sum) {
    const pct = Math.min(status.ratio, 1);
    const over = status.overBudget;
    return `<section class="card budget-hero">
      <div class="ring-wrap">
        ${ring(pct, { size: 112, thickness: 11, color: over ? 'var(--danger)' : 'var(--accent)' })}
        <div class="ring-center">
          <strong>${formatPercent(status.ratio, 0)}</strong>
          <span>已用</span>
        </div>
      </div>
      <div class="bh-main">
        <div class="bh-k">${monthLabel(month)}预算</div>
        <div class="bh-v">${money(status.spent)} <span class="faint" style="font-size:14px;font-weight:450">/ ${money(status.total)}</span></div>
        <div class="bh-sub">${over ? `已超支 <span class="expense-text">${money(-status.remaining)}</span>` : `还剩 ${money(status.remaining)}`}</div>
        <div class="bh-sub" style="margin-top:2px">${month === monthKey() ? `按剩余天数，日均可用 ${money(status.dailyAllowance)}` : '该月已结束'}</div>
      </div>
    </section>`;
  }

  function categoryRows(s, status) {
    if (!status.categories.length) {
      return `<div class="empty" style="padding:26px 16px">
        <div class="empty-icon">🎯</div>
        <h3>还没有分类预算</h3>
        <p>给餐饮、购物这些容易超支的分类单独设个上限，更容易管住手。</p>
        <div class="empty-action"><button class="btn btn-outline btn-sm" data-action="edit-budget">设置分类预算</button></div>
      </div>`;
    }
    return status.categories
      .map((row) => {
        const over = row.spent > row.budget;
        const pct = row.budget > 0 ? row.spent / row.budget : 0;
        return `<div class="budget-cat">
          <div class="budget-cat-head">
            <span class="cat-icon" style="--cat-color:${row.category.color};width:30px;height:30px;font-size:15px">${row.category.icon}</span>
            <span class="budget-cat-name">${escapeHtml(row.category.name)}</span>
            <span class="budget-cat-num">${money(row.spent)} / ${money(row.budget)}</span>
          </div>
          ${progressBar(Math.min(pct, 1), { color: over ? 'var(--danger)' : row.category.color || 'var(--accent)' })}
          <div class="budget-cat-foot">
            <span>${over ? `<span class="expense-text">超支 ${money(row.spent - row.budget)}</span>` : `剩余 ${money(row.remaining)}`}</span>
            <span>${formatPercent(pct, 0)}</span>
          </div>
        </div>`;
      })
      .join('');
  }

  function html() {
    const s = store.getState();
    const status = budgetStatus(s, month);
    const sum = summarize(s, month);
    const isCurrent = month === monthKey();
    if (!status.hasBudget) {
      return `
        <header class="page-head">
          <div class="head-main"><div class="page-title">预算</div><div class="page-sub">给花钱定个上限，月底不慌</div></div>
          <div class="head-tools">
            <span class="month-switch">
              <button data-action="prev-month" aria-label="上个月">${icons.chevronLeft}</button>
              <span class="month-label">${monthLabel(month)}</span>
              <button data-action="next-month" aria-label="下个月">${icons.chevronRight}</button>
            </span>
          </div>
        </header>
        <div class="welcome" style="padding:24px 20px">
          <div class="eyebrow">本月已支出 ${money(sum.expense)}</div>
          <h1>先定一个月度预算</h1>
          <p>预算不是限制，而是提前知道钱花到哪里。设一个你觉得舒服的数字，之后随时可以改。</p>
          <div class="welcome-actions">
            <button class="btn btn-primary" data-action="edit-budget">${icons.target}设置预算</button>
          </div>
        </div>
        ${emptyState({ icon: '🎯', title: '还没有预算', desc: '设置之后，首页和这里都会显示实时进度。' })}`;
    }
    return `
      <header class="page-head">
        <div class="head-main"><div class="page-title">预算</div><div class="page-sub">${monthLabel(month)} · 已用 ${formatPercent(status.ratio, 0)}</div></div>
        <div class="head-tools">
          <span class="month-switch">
            <button data-action="prev-month" aria-label="上个月">${icons.chevronLeft}</button>
            <span class="month-label">${monthLabel(month)}</span>
            <button data-action="next-month" aria-label="下个月" ${isCurrent ? 'disabled' : ''}>${icons.chevronRight}</button>
          </span>
          <button class="icon-btn" data-action="edit-budget" aria-label="设置预算">${icons.edit}</button>
        </div>
      </header>

      ${hero(s, status, sum)}
      ${status.overBudget ? `<div class="hint-banner warn" style="margin-top:12px">${icons.info}<span>本月已超支 ${money(-status.remaining)}。别慌，先看看下面哪个分类冲得最猛。</span></div>` : ''}

      <div class="section-head"><h2>分类预算</h2><span class="faint" style="font-size:11.5px">按使用比例排序</span></div>
      <section class="card card-tight">${categoryRows(s, status)}</section>

      <div class="section-head"><h2>本月支出结构</h2><a class="section-link" href="#/stats">去统计看 ${icons.chevronRight}</a></div>
      <section class="card card-tight">
        <div class="metric"><div class="k">已支出</div><div class="v expense-text">${money(sum.expense)}</div></div>
        <div style="margin-top:10px">${progressBar(Math.min(status.ratio, 1), { color: status.overBudget ? 'var(--danger)' : 'var(--accent)', height: 8 })}</div>
        <div class="chart-note"><span>${sum.expenseCount} 笔消费</span><span>日均 ${money(sum.avgPerDay)}</span></div>
      </section>
      <div style="height:12px"></div>
    `;
  }

  function render() {
    el.innerHTML = html();
  }

  return { el, render };
}
