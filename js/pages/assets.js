import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, openModal, openFormModal, confirmDialog, field, emptyState, progressBar } from '../ui.js';
import { assetsSummary, accountBalance, netWorthSeries, summarize, getAccount } from '../selectors.js';
import { monthKey, monthLabel, addMonths, daysInMonth, groupBy, dateLabel, sortByDateDesc, formatPercent, todayISO, toISODate, fromISODate } from '../utils.js';
import { sparkline, areaChart } from '../charts.js';
import { ACCOUNT_TYPES } from '../model.js';

const typeMeta = (type) => ACCOUNT_TYPES.find((t) => t.id === type) || ACCOUNT_TYPES[1];

function accountFormHtml(account) {
  return `${field({ label: '账户名称', name: 'name', value: account?.name || '', placeholder: '例如：招商银行·储蓄卡', attrs: 'required maxlength="20"' })}
    ${field({
      label: '账户类型',
      name: 'type',
      type: 'select',
      value: account?.type || 'debit',
      options: ACCOUNT_TYPES.map((t) => ({ value: t.id, label: `${t.icon} ${t.name}` })),
    })}
    ${field({
      label: '期初余额',
      name: 'initial',
      type: 'number',
      value: account ? String(account.initial) : '0',
      hint: '信用卡欠款请填负数，例如 -2000',
      attrs: 'step="0.01"',
    })}
    <div class="form-row">
      ${field({ label: '额度（信用卡可选）', name: 'creditLimit', type: 'number', value: account?.creditLimit ? String(account.creditLimit) : '', placeholder: '20000', attrs: 'min="0" step="1000"' })}
      ${field({ label: '还款日（几号）', name: 'repayDay', type: 'number', value: account?.repayDay ? String(account.repayDay) : '', placeholder: '20', attrs: 'min="1" max="28"' })}
    </div>
    ${field({ label: '备注', name: 'note', value: account?.note || '', placeholder: '可选，例如：工资卡', attrs: 'maxlength="30"' })}`;
}

/** 距离下一个还款日还有几天 */
export function daysToRepay(account, today = todayISO()) {
  if (!account?.repayDay) return null;
  const t = new Date();
  const month = monthKey(t);
  const day = Math.min(account.repayDay, daysInMonth(month));
  let date = `${month}-${String(day).padStart(2, '0')}`;
  if (date < today) {
    const nextMonth = addMonths(month, 1);
    date = `${nextMonth}-${String(Math.min(account.repayDay, daysInMonth(nextMonth))).padStart(2, '0')}`;
  }
  return Math.max(0, Math.ceil((fromISODate(date) - fromISODate(today)) / 86400000));
}

function openAccountModal(account, onDone) {
  openFormModal({
    title: account ? '编辑账户' : '添加账户',
    submitText: account ? '保存' : '添加',
    body: accountFormHtml(account),
    onSubmit: (data) => {
      const payload = {
        name: String(data.get('name') || '').trim(),
        type: String(data.get('type') || 'debit'),
        initial: Number(data.get('initial')) || 0,
        creditLimit: Number(data.get('creditLimit')) || 0,
        repayDay: Number(data.get('repayDay')) || null,
        note: String(data.get('note') || '').trim(),
      };
      if (!payload.name) throw new Error('请填写账户名称');
      if (account) store.updateAccount(account.id, payload);
      else store.addAccount(payload);
      toast(account ? '账户已更新' : '账户已添加', 'success');
      onDone?.();
      return true;
    },
  });
}

export default function createAssets(ctx) {
  const el = document.createElement('div');
  el.className = 'page';

  el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'open-account') ctx.navigate(`/account/${btn.dataset.id}`);
    else if (btn.dataset.action === 'add-account') openAccountModal(null, () => {});
  });

  function accountGroups(s) {
    const groups = new Map(ACCOUNT_TYPES.map((t) => [t.id, []]));
    for (const a of s.accounts.filter((x) => !x.archived)) {
      if (!groups.has(a.type)) groups.set(a.type, []);
      groups.get(a.type).push(a);
    }
    return [...groups.entries()]
      .map(([type, list]) => {
        const meta = typeMeta(type);
        const total = list.reduce((acc, a) => acc + accountBalance(s, a.id), 0);
        return { type, meta, list, total };
      })
      .filter((g) => g.list.length);
  }

  function html() {
    const s = store.getState();
    const summary = assetsSummary(s);
    const series = netWorthSeries(s, monthKey(), 6).map((r) => r.value);
    const prevNet = series.length > 1 ? series[series.length - 2] : summary.netWorth;
    const delta = summary.netWorth - prevNet;
    const groups = accountGroups(s);

    return `
      <header class="page-head">
        <div class="head-main">
          <div class="page-title">资产</div>
          <div class="page-sub">${s.accounts.filter((a) => !a.archived).length} 个账户 · 每月自动汇总</div>
        </div>
        <div class="head-tools">
          <button class="icon-btn" data-action="add-account" aria-label="添加账户">${icons.plus}</button>
        </div>
      </header>

      <section class="net-card">
        <div class="net-label">净资产</div>
        <div class="net-value">${money(summary.netWorth)}</div>
        <div class="hero-compare">
          <span class="${delta >= 0 ? 'down' : 'up'}">较上月 ${delta >= 0 ? '+' : ''}${money(delta)}</span>
          <span class="faint">· ${series.length} 个月走势</span>
        </div>
        <div style="margin-top:12px">${sparkline(series, { width: 300, height: 44, color: 'var(--accent)' })}</div>
        <div class="net-split">
          <div class="metric"><div class="k">总资产</div><div class="v income-text">${money(summary.assets)}</div></div>
          <div class="metric"><div class="k">总负债</div><div class="v expense-text">${money(summary.debts)}</div></div>
        </div>
      </section>

      ${groups
        .map(
          (group) => `<div class="acct-head" style="--dot-color:${group.meta.color}">
            <span class="dot"></span>${group.meta.name} · ${group.list.length} 个
            <span class="sum">${money(group.total)}</span>
          </div>
          <div class="list">
            ${group.list
              .map((a) => {
                const balance = accountBalance(s, a.id);
                const used = Math.max(0, -balance);
                const sub =
                  a.type === 'credit' && a.creditLimit
                    ? `已用 ${money(used)} / 额度 ${money(a.creditLimit)}`
                    : escapeHtml(a.note || group.meta.name);
                return `<button class="acct-row" data-action="open-account" data-id="${a.id}">
                  <span class="avatar" style="--avatar-color:${a.color}">${escapeHtml(a.name.slice(0, 1))}</span>
                  <span class="acct-main">
                    <span class="acct-name">${escapeHtml(a.name)}</span>
                    <span class="acct-sub">${sub}</span>
                  </span>
                  <span class="acct-balance ${balance < 0 ? 'is-negative' : ''}">${money(balance)}</span>
                </button>`;
              })
              .join('')}
          </div>`,
        )
        .join('')}

      ${groups.length ? '' : emptyState({ icon: '🏦', title: '还没有账户', desc: '添加现金、银行卡或信用卡，开始管理净资产。', action: `<button class="btn btn-primary btn-sm" data-action="add-account">添加账户</button>` })}
      <div style="height:12px"></div>
    `;
  }

  return { el, render: () => (el.innerHTML = html()) };
}

/* -------------------------------- 账户详情 -------------------------------- */
export function accountPage(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  const accountId = ctx.params.id;
  const state = () => store.getState();
  const account = () => getAccount(state(), accountId);

  if (!account()) {
    el.innerHTML = `<div class="empty"><h3>账户不存在</h3><a class="btn btn-primary btn-sm" href="#/assets">返回资产</a></div>`;
    return { el, render: () => {} };
  }

  el.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'back') ctx.navigate('/assets');
    else if (action === 'edit') openAccountModal(account(), () => {});
    else if (action === 'delete') {
      const ok = await confirmDialog({ title: '删除账户？', message: '该账户下的账目会转移到第一个账户，不会丢失。', confirmText: '删除' });
      if (!ok) return;
      try {
        store.deleteAccount(accountId);
        toast('账户已删除');
        ctx.navigate('/assets');
      } catch (err) {
        toast(err.message, 'error');
      }
    } else if (action === 'search') {
      ctx.navigate(`/search?accountId=${accountId}`);
    }
  });

  function html() {
    const s = state();
    const a = account();
    const meta = typeMeta(a.type);
    const balance = accountBalance(s, a.id);
    const month = monthKey();
    const entries = s.entries.filter((e) => e.accountId === a.id || e.toAccountId === a.id);
    const monthEntriesList = entries.filter((e) => e.date.startsWith(month));
    const monthOut = monthEntriesList.filter((e) => e.type === 'expense' || (e.type === 'transfer' && e.accountId === a.id)).reduce((acc, e) => acc + e.amount, 0);
    const monthIn = monthEntriesList.filter((e) => e.type === 'income' || (e.type === 'transfer' && e.toAccountId === a.id)).reduce((acc, e) => acc + e.amount, 0);
    const series = netWorthSeries(s, month, 6); // 仅用于占位时间轴
    const balanceSeries = (() => {
      const arr = [];
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date();
        d.setMonth(d.getMonth() - i + 1, 0);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        arr.push(accountBalance(s, a.id, iso));
      }
      return arr;
    })();
    const recent = [...entries].sort(sortByDateDesc).slice(0, 40);
    const creditBlock =
      a.type === 'credit' && a.creditLimit
        ? (() => {
            const used = Math.max(0, -balance);
            const available = Math.max(a.creditLimit - used, 0);
            const ratio = a.creditLimit > 0 ? used / a.creditLimit : 0;
            const days = daysToRepay(a);
            return `<section class="card" style="margin-top:12px">
              <div class="card-head">
                <div class="card-title">信用额度</div>
                <span class="tag ${ratio > 0.8 ? 'tag-warn' : 'tag-accent'}">${formatPercent(ratio, 0)} 已用</span>
              </div>
              ${progressBar(Math.min(ratio, 1), { color: ratio > 0.8 ? 'var(--warn)' : 'var(--accent)', height: 8 })}
              <div class="net-split" style="border-top:0;margin-top:10px;padding-top:0">
                <div class="metric"><div class="k">已用</div><div class="v expense-text">${money(used)}</div></div>
                <div class="metric"><div class="k">可用</div><div class="v income-text">${money(available)}</div></div>
              </div>
              <div class="chart-note">
                <span>${a.repayDay ? `每月 ${a.repayDay} 日还款` : '未设置还款日'}</span>
                <span>${days === null ? '' : days === 0 ? '今天还款' : `还有 ${days} 天`}</span>
              </div>
            </section>`;
          })()
        : '';

    return `
      <div class="back-head">
        <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.back}</button>
        <div class="page-title" style="flex:1">${escapeHtml(a.name)}</div>
        <button class="icon-btn is-bare" data-action="edit" aria-label="编辑">${icons.edit}</button>
        <button class="icon-btn is-bare is-danger" data-action="delete" aria-label="删除">${icons.trash}</button>
      </div>

      <section class="account-hero" style="--acct-color:${a.color}">
        <div class="ah-name"><span class="avatar" style="--avatar-color:${a.color}">${escapeHtml(a.name.slice(0, 1))}</span>${meta.icon} ${meta.name}</div>
        <div class="ah-balance ${balance < 0 ? 'expense-text' : ''}">${money(balance)}</div>
        <div class="ah-meta">期初 ${money(a.initial)} · ${a.note || '暂无备注'}</div>
        <div style="margin-top:14px">${sparkline(balanceSeries, { width: 300, height: 46, color: a.color })}</div>
        <div class="net-split">
          <div class="metric"><div class="k">本月流出</div><div class="v expense-text">${money(monthOut)}</div></div>
          <div class="metric"><div class="k">本月流入</div><div class="v income-text">${money(monthIn)}</div></div>
        </div>
      </section>

      ${creditBlock}

      <div class="section-head">
        <h2>账户流水<span class="sub">${entries.length} 笔</span></h2>
        <a class="section-link" href="#/search?accountId=${a.id}">筛选查看 ${icons.chevronRight}</a>
      </div>
      ${
        recent.length
          ? recent
              .map((e) => {
                const cat = s.categories.find((c) => c.id === e.categoryId);
                const isOut = e.accountId === a.id;
                const sign = e.type === 'expense' || (e.type === 'transfer' && isOut) ? '-' : e.type === 'income' || (e.type === 'transfer' && !isOut) ? '+' : '';
                const cls = sign === '-' ? 'expense-text' : 'income-text';
                return `<div class="tx" style="cursor:default">
                  <span class="tx-icon" style="--cat-color:${e.type === 'transfer' ? 'var(--accent)' : cat?.color || '#94A3B8'}">${e.type === 'transfer' ? icons.swap : cat?.icon || '📦'}</span>
                  <span class="tx-main"><span class="tx-title">${escapeHtml(e.note || (e.type === 'transfer' ? '账户互转' : cat?.name || '未分类'))}</span><span class="tx-sub">${dateLabel(e.date)} · ${escapeHtml(cat?.name || '转账')}</span></span>
                  <span class="tx-amount ${cls}">${sign}${money(e.amount)}</span>
                </div>`;
              })
              .join('')
          : emptyState({ icon: '🧾', title: '这个账户还没有流水' })
      }
      <div style="height:20px"></div>
    `;
  }

  return { el, render: () => (el.innerHTML = html()) };
}
