import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, openFormModal, confirmDialog, field, emptyState } from '../ui.js';
import { getCategory, getAccount } from '../selectors.js';
import { todayISO } from '../utils.js';

const COLORS = ['#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#6366F1', '#3B82F6', '#0EA5E9', '#14B8A6', '#10B981', '#84CC16', '#EAB308', '#64748B'];

function colorPicker(value) {
  return `<div class="field"><span class="field-label">颜色</span><div class="color-picker">${COLORS.map(
    (color) => `<label class="color-opt" style="--c:${color}"><input type="radio" name="color" value="${color}" ${value === color ? 'checked' : ''} /><span></span></label>`,
  ).join('')}</div></div>`;
}

function categoryForm(category) {
  return `${field({ label: '名称', name: 'name', value: category?.name || '', placeholder: '例如：咖啡', attrs: 'required maxlength="8"' })}
    ${field({
      label: '类型',
      name: 'type',
      type: 'select',
      value: category?.type || 'expense',
      options: [
        { value: 'expense', label: '支出' },
        { value: 'income', label: '收入' },
      ],
    })}
    ${field({ label: '图标（emoji）', name: 'icon', value: category?.icon || '📦', placeholder: '🍜', attrs: 'maxlength="4"' })}
    ${colorPicker(category?.color || COLORS[0])}`;
}

function openCategoryModal(category) {
  openFormModal({
    title: category ? '编辑分类' : '新增分类',
    submitText: category ? '保存' : '添加',
    body: categoryForm(category),
    onSubmit: (data) => {
      const payload = {
        name: String(data.get('name') || '').trim(),
        type: String(data.get('type') || 'expense'),
        icon: String(data.get('icon') || '📦').trim() || '📦',
        color: String(data.get('color') || COLORS[0]),
      };
      if (!payload.name) throw new Error('请填写分类名称');
      if (category) store.updateCategory(category.id, payload);
      else store.addCategory(payload);
      toast(category ? '分类已更新' : '分类已添加', 'success');
      return true;
    },
  });
}

/* -------------------------------- 分类管理 -------------------------------- */
export function categoriesPage(ctx) {
  const el = document.createElement('div');
  el.className = 'page';

  el.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action]');
    if (btn && btn.dataset.action === 'add') return openCategoryModal(null);
    const row = event.target.closest('[data-cat-id]');
    if (!row) return;
    const category = store.getState().categories.find((c) => c.id === row.dataset.catId);
    if (!category) return;
    openFormModal({
      title: '管理分类',
      body: `${categoryForm(category)}`,
      submitText: '保存',
      extraFooter: `<button type="button" class="btn btn-ghost" data-del style="margin-right:auto;color:var(--danger)">删除分类</button>`,
      onSubmit: (data) => {
        const payload = {
          name: String(data.get('name') || '').trim(),
          type: String(data.get('type') || 'expense'),
          icon: String(data.get('icon') || '📦').trim() || '📦',
          color: String(data.get('color') || COLORS[0]),
        };
        if (!payload.name) throw new Error('请填写分类名称');
        store.updateCategory(category.id, payload);
        toast('分类已更新', 'success');
        return true;
      },
      onMount: (dialog, close) => {
        dialog.querySelector('[data-del]')?.addEventListener('click', async () => {
          close();
          const ok = await confirmDialog({
            title: `删除「${category.name}」？`,
            message: '该分类下的账目会转移到同类型的「其他」分类，不会丢失。',
            confirmText: '删除',
          });
          if (!ok) return;
          store.deleteCategory(category.id);
          toast('分类已删除');
        });
      },
    });
  });

  function list(s, type, title) {
    const cats = s.categories.filter((c) => c.type === type);
    return `<div class="settings-group">
      <div class="settings-label">${title} · ${cats.length}</div>
      <div class="list">
        ${cats
          .map((c) => {
            const count = s.entries.filter((e) => e.categoryId === c.id).length;
            return `<button class="cat-editor-row" data-cat-id="${c.id}">
              <span class="cat-icon" style="--cat-color:${c.color};width:32px;height:32px;font-size:16px">${c.icon}</span>
              <span class="ce-name">${escapeHtml(c.name)}</span>
              <span class="ce-count">${count} 笔</span>
              <span class="row-chevron">${icons.chevronRight}</span>
            </button>`;
          })
          .join('')}
      </div>
    </div>`;
  }

  function html() {
    const s = store.getState();
    return `
      <div class="back-head">
        <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.back}</button>
        <div class="page-title" style="flex:1">分类管理</div>
        <button class="icon-btn" data-action="add" aria-label="新增分类">${icons.plus}</button>
      </div>
      <div class="hint-banner">${icons.sparkles}<span>分类可以自由增删改。记账时输入备注，素记会按关键词自动匹配分类。</span></div>
      ${list(s, 'expense', '支出分类')}
      ${list(s, 'income', '收入分类')}
      <div style="height:20px"></div>`;
  }

  el.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="back"]')) ctx.navigate('/settings');
  });

  return { el, render: () => (el.innerHTML = html()) };
}

/* -------------------------------- 账户管理 -------------------------------- */
export function accountsPage(ctx) {
  const el = document.createElement('div');
  el.className = 'page';

  el.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'back') return ctx.navigate('/settings');
    if (action !== 'add') return;
    openFormModal({
      title: '添加账户',
      submitText: '添加',
      body: `${field({ label: '账户名称', name: 'name', value: '', placeholder: '例如：招商银行·储蓄卡', attrs: 'required maxlength="20"' })}
        ${field({
          label: '账户类型',
          name: 'type',
          type: 'select',
          value: 'debit',
          options: [
            { value: 'cash', label: '💵 现金' },
            { value: 'debit', label: '🏦 储蓄卡' },
            { value: 'credit', label: '💳 信用卡' },
            { value: 'ewallet', label: '📱 电子钱包' },
            { value: 'invest', label: '📈 投资' },
            { value: 'loan', label: '🤝 借贷' },
          ],
        })}
        ${field({ label: '期初余额', name: 'initial', type: 'number', value: '0', hint: '信用卡欠款填负数', attrs: 'step="0.01"' })}`,
      onSubmit: (data) => {
        const name = String(data.get('name') || '').trim();
        if (!name) throw new Error('请填写账户名称');
        store.addAccount({ name, type: String(data.get('type')), initial: Number(data.get('initial')) || 0 });
        toast('账户已添加', 'success');
        return true;
      },
    });
  });

  function html() {
    const s = store.getState();
    return `
      <div class="back-head">
        <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.back}</button>
        <div class="page-title" style="flex:1">账户管理</div>
        <button class="icon-btn" data-action="add" aria-label="添加账户">${icons.plus}</button>
      </div>
      <div class="hint-banner">${icons.info}<span>删除账户时，账户下的账目会自动转移到第一个账户，不会丢失。</span></div>
      <div class="list">
        ${s.accounts
          .map((a) => {
            const balance = s.entries.reduce((acc, e) => {
              if (e.type === 'expense') return e.accountId === a.id ? acc - e.amount : acc;
              if (e.type === 'income') return e.accountId === a.id ? acc + e.amount : acc;
              if (e.type === 'transfer') {
                let d = acc;
                if (e.accountId === a.id) d -= e.amount;
                if (e.toAccountId === a.id) d += e.amount;
                return d;
              }
              return acc;
            }, Number(a.initial) || 0);
            return `<a class="acct-row" href="#/account/${a.id}">
              <span class="avatar" style="--avatar-color:${a.color}">${escapeHtml(a.name.slice(0, 1))}</span>
              <span class="acct-main"><span class="acct-name">${escapeHtml(a.name)}</span><span class="acct-sub">${escapeHtml(a.note || '')}</span></span>
              <span class="acct-balance">${money(balance)}</span>
            </a>`;
          })
          .join('')}
      </div>
      <div style="height:20px"></div>`;
  }

  return { el, render: () => (el.innerHTML = html()) };
}

/* -------------------------------- 周期账单 -------------------------------- */
export function recurringPage(ctx) {
  const el = document.createElement('div');
  el.className = 'page';

  function openRuleModal(rule) {
    const s = store.getState();
    const cats = s.categories.filter((c) => c.type === (rule?.type === 'income' ? 'income' : 'expense'));
    openFormModal({
      title: rule ? '编辑周期账单' : '新增周期账单',
      submitText: rule ? '保存' : '添加',
      body: `${field({ label: '名称', name: 'name', value: rule?.name || '', placeholder: '例如：房租', attrs: 'required maxlength="20"' })}
        ${field({
          label: '类型',
          name: 'type',
          type: 'select',
          value: rule?.type || 'expense',
          options: [
            { value: 'expense', label: '支出' },
            { value: 'income', label: '收入' },
          ],
        })}
        ${field({ label: '金额', name: 'amount', type: 'number', value: rule ? String(rule.amount) : '', attrs: 'required min="0.01" step="0.01"' })}
        ${field({
          label: '分类',
          name: 'categoryId',
          type: 'select',
          value: rule?.categoryId || cats[0]?.id,
          options: cats.map((c) => ({ value: c.id, label: `${c.icon} ${c.name}` })),
        })}
        ${field({
          label: '账户',
          name: 'accountId',
          type: 'select',
          value: rule?.accountId || s.accounts[0]?.id,
          options: s.accounts.map((a) => ({ value: a.id, label: a.name })),
        })}
        ${field({
          label: '频率',
          name: 'freq',
          type: 'select',
          value: rule?.freq || 'monthly',
          options: [
            { value: 'monthly', label: '每月' },
            { value: 'weekly', label: '每周' },
            { value: 'yearly', label: '每年' },
            { value: 'daily', label: '每天' },
          ],
        })}
        ${field({ label: '下次记账日期', name: 'nextDate', type: 'date', value: rule?.nextDate || todayISO() })}`,
      onSubmit: (data) => {
        const name = String(data.get('name') || '').trim();
        const amount = Number(data.get('amount'));
        if (!name) throw new Error('请填写名称');
        if (!(amount > 0)) throw new Error('金额必须大于 0');
        store.upsertRecurring({
          id: rule?.id,
          name,
          type: String(data.get('type')),
          amount,
          categoryId: String(data.get('categoryId')),
          accountId: String(data.get('accountId')),
          freq: String(data.get('freq')),
          nextDate: String(data.get('nextDate')) || todayISO(),
          note: name,
          active: rule?.active !== false,
        });
        toast(rule ? '规则已更新' : '规则已添加', 'success');
        return true;
      },
    });
  }

  el.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'back') return ctx.navigate('/settings');
    if (action === 'add') return openRuleModal(null);
    if (action === 'post-now') {
      const n = store.postDueRecurring(todayISO());
      toast(n ? `已补记 ${n} 笔到期账目` : '暂时没有到期的周期账单', n ? 'success' : 'info');
      return;
    }
    const rule = store.getState().recurring.find((r) => r.id === btn.dataset.id);
    if (!rule) return;
    if (action === 'edit') return openRuleModal(rule);
    if (action === 'toggle') {
      store.upsertRecurring({ ...rule, active: !rule.active });
      return;
    }
    if (action === 'delete') {
      const ok = await confirmDialog({ title: `删除「${rule.name}」？`, message: '已记入的历史账目不受影响。', confirmText: '删除' });
      if (!ok) return;
      store.deleteRecurring(rule.id);
      toast('规则已删除');
    }
  });

  function html() {
    const s = store.getState();
    const freqLabel = { daily: '每天', weekly: '每周', monthly: '每月', yearly: '每年' };
    return `
      <div class="back-head">
        <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.back}</button>
        <div class="page-title" style="flex:1">周期账单</div>
        <button class="icon-btn" data-action="add" aria-label="新增规则">${icons.plus}</button>
      </div>
      <div class="hint-banner">${icons.repeat}<span>打开素记时会自动补记到期的账目，不用再手动记房租和会员订阅。</span></div>
      ${s.recurring.length
        ? `<div class="list">
            ${s.recurring
              .map((r) => {
                const cat = getCategory(s, r.categoryId);
                const acc = getAccount(s, r.accountId);
                return `<div class="setting-row">
                  <span class="tx-icon" style="--cat-color:${r.type === 'income' ? 'var(--income)' : cat?.color || 'var(--accent)'};width:36px;height:36px;font-size:17px">${r.type === 'income' ? '💰' : cat?.icon || '🔁'}</span>
                  <span class="row-main">
                    <span class="row-title">${escapeHtml(r.name)}</span>
                    <span class="row-sub">${freqLabel[r.freq]} · ${money(r.amount)} · ${escapeHtml(acc?.name || '')} · 下次 ${r.nextDate}</span>
                  </span>
                  <button class="icon-btn is-bare" data-action="toggle" data-id="${r.id}" aria-label="启用或停用" style="opacity:${r.active ? 1 : 0.4}">${r.active ? icons.calendarCheck : icons.calendar}</button>
                  <button class="icon-btn is-bare" data-action="edit" data-id="${r.id}" aria-label="编辑">${icons.edit}</button>
                  <button class="icon-btn is-bare is-danger" data-action="delete" data-id="${r.id}" aria-label="删除">${icons.trash}</button>
                </div>`;
              })
              .join('')}
          </div>
          <div style="display:flex;gap:9px;margin-top:14px">
            <button class="btn btn-outline btn-sm" data-action="post-now">${icons.repeat}立即检查并补记</button>
          </div>`
        : emptyState({
            icon: '🔁',
            title: '还没有周期账单',
            desc: '房租、话费、视频会员……设一次，之后自动记。',
            action: `<button class="btn btn-primary btn-sm" data-action="add">新增规则</button>`,
          })}
      <div style="height:20px"></div>`;
  }

  return { el, render: () => (el.innerHTML = html()) };
}
