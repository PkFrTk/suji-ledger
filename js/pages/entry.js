import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, confirmDialog } from '../ui.js';
import { getCategory, getAccount, suggestCategory, frequentEntries } from '../selectors.js';
import { todayISO, nowTime, dateLabel, evalAmount, formatMoney } from '../utils.js';

export default function createEntry(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  el.reactive = false; // 草稿状态不跟随全局刷新

  const s0 = store.getState();
  const editing = ctx.params?.id ? s0.entries.find((e) => e.id === ctx.params.id) : null;
  const q = ctx.query || {};

  if (ctx.params?.id && !editing) {
    el.innerHTML = `<div class="page"><div class="empty"><h3>找不到这笔账目</h3><a class="btn btn-primary btn-sm" href="#/">回到账本</a></div></div>`;
    return { el, render: () => {}, reactive: false };
  }

  const draft = {
    id: editing?.id || null,
    type: editing?.type || (q.type === 'income' ? 'income' : q.type === 'transfer' ? 'transfer' : 'expense'),
    amountExpr: editing ? String(editing.amount) : q.amount ? String(q.amount) : '',
    categoryId: editing?.categoryId || q.categoryId || null,
    accountId: editing?.accountId || q.accountId || s0.accounts[0]?.id || '',
    toAccountId: editing?.toAccountId || s0.accounts[1]?.id || s0.accounts[0]?.id || '',
    date: q.date || editing?.date || todayISO(),
    time: editing?.time || nowTime(),
    note: editing?.note || q.note || '',
  };
  let manualCategory = false;
  let lastSuggested = null;

  const state = () => store.getState();
  const accounts = () => state().accounts.filter((a) => !a.archived);
  const cats = () => state().categories.filter((c) => c.type === (draft.type === 'income' ? 'income' : 'expense') && !c.archived);

  const numValue = () => evalAmount(draft.amountExpr);
  const hasOperator = () => /[+\-*/×÷]/.test(draft.amountExpr.slice(1));

  function fallbackCategory() {
    const pool = state().categories.filter((c) => c.type === (draft.type === 'income' ? 'income' : 'expense'));
    return pool.find((c) => c.name === '其他')?.id || pool[0]?.id || null;
  }

  /* --------------------------------- 渲染 --------------------------------- */
  function typeSegment() {
    return `<div class="segmented seg-wide">
      ${[
        ['expense', '支出'],
        ['income', '收入'],
        ['transfer', '转账'],
      ]
        .map(([value, label]) => `<button data-type="${value}" class="${draft.type === value ? 'is-active' : ''}">${label}</button>`)
        .join('')}
    </div>`;
  }

  function categoryGrid() {
    if (draft.type === 'transfer') return '';
    return `<div class="cat-grid">
      ${cats()
        .map(
          (c) => `<button class="cat-item ${draft.categoryId === c.id ? 'is-active' : ''}" data-cat="${c.id}" style="--cat-color:${c.color}">
            <span class="ci-icon">${c.icon}</span>
            <span class="ci-name">${escapeHtml(c.name)}</span>
          </button>`,
        )
        .join('')}
    </div>`;
  }

  function accountChips() {
    return `<div class="account-chips">
      ${accounts()
        .map(
          (a) => `<button class="account-chip ${draft.accountId === a.id ? 'is-active' : ''}" data-acc="${a.id}" style="--acct-color:${a.color}">
            <span class="ac-dot"></span>${escapeHtml(a.name)}
          </button>`,
        )
        .join('')}
    </div>`;
  }

  function transferRow() {
    const options = (selected) =>
      accounts()
        .map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${escapeHtml(a.name)}</option>`)
        .join('');
    return `<div class="transfer-row">
      <select class="input" data-field="accountId" aria-label="转出账户">${options(draft.accountId)}</select>
      <span class="transfer-arrow">${icons.swap}</span>
      <select class="input" data-field="toAccountId" aria-label="转入账户">${options(draft.toAccountId)}</select>
    </div>`;
  }

  function calcLine() {
    if (hasOperator() && numValue() !== null) {
      return `<span class="eq">= ${money(numValue())}</span>`;
    }
    if (lastSuggested && draft.type !== 'transfer' && !manualCategory) {
      return `<span class="suggest">建议分类 · ${escapeHtml(lastSuggested.icon)} ${escapeHtml(lastSuggested.name)}</span>`;
    }
    return draft.type === 'transfer' ? '账户之间互转，不计入收支' : '输入金额，可连续计算（如 12.5+8）';
  }

  function templateList() {
    return frequentEntries(state(), 10).filter((t) => t.type === draft.type);
  }

  function quickTemplates() {
    if (draft.type === 'transfer') return '';
    const list = templateList();
    if (!list.length) return '';
    return `<div class="entry-quick">
      <div class="settings-label">常用</div>
      <div class="quick-row">
        ${list
          .map((t, index) => {
            const cat = getCategory(state(), t.categoryId);
            return `<button class="quick-chip" data-template="${index}">
              <span class="q-emoji">${cat?.icon || '📝'}</span>
              <span>${escapeHtml(t.note || cat?.name || '')}</span>
              <span class="q-amount">¥${Number(t.amount).toFixed(0)}</span>
            </button>`;
          })
          .join('')}
      </div>
    </div>`;
  }

  function pageHTML() {
    const isEdit = !!draft.id;
    return `
      <div class="entry-page">
        <div class="entry-top">
          <button class="icon-btn is-bare" data-action="back" aria-label="返回">${icons.close}</button>
          <div class="entry-title">${isEdit ? '编辑账目' : '记一笔'}</div>
          ${isEdit ? `<button class="icon-btn is-bare is-danger" data-action="delete" aria-label="删除">${icons.trash}</button>` : `<span style="width:34px"></span>`}
        </div>

        <div class="entry-body">
          <div class="entry-amount">
            <div class="amt-line">
              <span class="amt-symbol">${state().settings.currencySymbol}</span>
              <span class="amt-display ${draft.amountExpr ? '' : 'is-empty'}" data-amount>${draft.amountExpr || '0.00'}</span>
            </div>
            <div class="entry-calc" data-calc>${calcLine()}</div>
          </div>

          <div style="margin:8px 0 4px">${typeSegment()}</div>

          ${draft.type === 'transfer' ? transferRow() : categoryGrid()}

          <div class="entry-meta">
            ${draft.type === 'transfer' ? '' : accountChips()}
            <div class="meta-row">
              <span class="meta-chip">${icons.calendar}<span data-date-label>${dateLabel(draft.date)}</span>
                <input type="date" value="${draft.date}" data-field="date" aria-label="选择日期" />
              </span>
              <input class="note-input" data-field="note" value="${escapeHtml(draft.note)}" placeholder="备注（可选）" maxlength="60" autocomplete="off" />
            </div>
          </div>
          ${quickTemplates()}
        </div>

        <div class="keypad-wrap">
          <div class="keypad">
            ${['1', '2', '3']
              .map((k) => `<button data-key="${k}">${k}</button>`)
              .join('')}
            <button class="key-del" data-key="del" aria-label="删除">${icons.back}</button>
            ${['4', '5', '6'].map((k) => `<button data-key="${k}">${k}</button>`).join('')}
            <button class="key-op" data-key="+">+</button>
            ${['7', '8', '9'].map((k) => `<button data-key="${k}">${k}</button>`).join('')}
            <button class="key-op" data-key="-">−</button>
            <button data-key=".">.</button>
            <button data-key="0">0</button>
            <button class="key-op" data-key="=">=</button>
            <button class="key-save" data-key="save">完成</button>
          </div>
        </div>
      </div>`;
  }

  /* -------------------------------- 局部更新 ------------------------------- */
  function updateAmount() {
    const node = el.querySelector('[data-amount]');
    if (node) {
      node.textContent = draft.amountExpr || '0.00';
      node.classList.toggle('is-empty', !draft.amountExpr);
    }
    const calc = el.querySelector('[data-calc]');
    if (calc) calc.innerHTML = calcLine();
  }

  function updateCategoryDOM() {
    el.querySelectorAll('[data-cat]').forEach((node) => {
      node.classList.toggle('is-active', node.dataset.cat === draft.categoryId);
    });
  }

  function selectCategory(id, { manual = true } = {}) {
    draft.categoryId = id;
    if (manual) manualCategory = true;
    updateCategoryDOM();
    updateAmount();
  }

  /* --------------------------------- 输入 --------------------------------- */
  function pressKey(key) {
    const expr = draft.amountExpr;
    if (key === 'save') return save();
    if (key === 'del') {
      draft.amountExpr = expr.slice(0, -1);
      return updateAmount();
    }
    if (key === '=') {
      const value = evalAmount(expr);
      if (value !== null && value > 0) draft.amountExpr = String(value);
      return updateAmount();
    }
    if (key === '+' || key === '-') {
      if (!expr) return;
      if (/[+\-*/]$/.test(expr)) draft.amountExpr = expr.slice(0, -1) + key;
      else draft.amountExpr = expr + key;
      return updateAmount();
    }
    if (key === '.') {
      const lastNum = expr.split(/[+\-*/]/).pop();
      if (lastNum.includes('.')) return;
      draft.amountExpr = expr ? `${expr}.` : '0.';
      return updateAmount();
    }
    // 数字
    if (expr.length >= 18) return;
    if (expr === '0') draft.amountExpr = key;
    else if (/[+\-*/]0$/.test(expr) && key !== '0') draft.amountExpr = expr.slice(0, -1) + key;
    else draft.amountExpr = expr + key;
    updateAmount();
  }

  function onNoteInput(value) {
    draft.note = value;
    if (draft.type === 'transfer') return;
    const suggestion = suggestCategory(state(), value, draft.type === 'income' ? 'income' : 'expense');
    lastSuggested = suggestion;
    if (suggestion && !manualCategory && draft.categoryId !== suggestion.id) {
      draft.categoryId = suggestion.id;
      updateCategoryDOM();
    }
    if (suggestion && manualCategory && draft.categoryId === suggestion.id) {
      // 保持一致
    }
    const calc = el.querySelector('[data-calc]');
    if (calc) calc.innerHTML = calcLine();
  }

  /* --------------------------------- 保存 --------------------------------- */
  function save() {
    const amount = numValue();
    if (!amount || amount <= 0) {
      toast('请输入有效金额', 'error');
      return;
    }
    if (draft.type === 'transfer') {
      if (!draft.toAccountId || draft.toAccountId === draft.accountId) {
        toast('转出和转入账户不能相同', 'error');
        return;
      }
    }
    const payload = {
      type: draft.type,
      amount,
      categoryId: draft.type === 'transfer' ? null : draft.categoryId || fallbackCategory(),
      accountId: draft.accountId,
      toAccountId: draft.type === 'transfer' ? draft.toAccountId : null,
      date: draft.date,
      time: draft.time,
      note: draft.note.trim(),
    };
    try {
      if (draft.id) store.updateEntry(draft.id, payload);
      else store.addEntry(payload);
      toast(`${draft.id ? '已保存' : '已记录'} ${money(amount)}`, 'success');
      ctx.navigate('/');
    } catch (err) {
      toast(err?.message || '保存失败', 'error');
    }
  }

  /* --------------------------------- 事件 --------------------------------- */
  el.addEventListener('click', async (event) => {
    const keyBtn = event.target.closest('[data-key]');
    if (keyBtn) {
      pressKey(keyBtn.dataset.key);
      return;
    }
    const catBtn = event.target.closest('[data-cat]');
    if (catBtn) {
      selectCategory(catBtn.dataset.cat);
      return;
    }
    const tplBtn = event.target.closest('[data-template]');
    if (tplBtn) {
      const tpl = templateList()[Number(tplBtn.dataset.template)];
      if (tpl) {
        draft.amountExpr = String(tpl.amount);
        draft.note = tpl.note || '';
        draft.accountId = tpl.accountId;
        if (tpl.categoryId) selectCategory(tpl.categoryId, { manual: true });
        const noteInput = el.querySelector('[data-field="note"]');
        if (noteInput) noteInput.value = draft.note;
        el.querySelectorAll('[data-acc]').forEach((n) => n.classList.toggle('is-active', n.dataset.acc === draft.accountId));
        updateAmount();
      }
      return;
    }
    const accBtn = event.target.closest('[data-acc]');
    if (accBtn) {
      draft.accountId = accBtn.dataset.acc;
      el.querySelectorAll('[data-acc]').forEach((n) => n.classList.toggle('is-active', n.dataset.acc === draft.accountId));
      return;
    }
    const typeBtn = event.target.closest('[data-type]');
    if (typeBtn) {
      if (draft.type !== typeBtn.dataset.type) {
        draft.type = typeBtn.dataset.type;
        draft.categoryId = null;
        manualCategory = false;
        lastSuggested = null;
        if (draft.type === 'transfer' && draft.toAccountId === draft.accountId) {
          draft.toAccountId = accounts().find((a) => a.id !== draft.accountId)?.id || '';
        }
        el.innerHTML = pageHTML();
      }
      return;
    }
    const action = event.target.closest('[data-action]');
    if (action) {
      if (action.dataset.action === 'back') ctx.navigate('/');
      if (action.dataset.action === 'delete') {
        const ok = await confirmDialog({ title: '删除这笔账目？', message: '删除后无法恢复。', confirmText: '删除' });
        if (!ok) return;
        store.deleteEntry(draft.id);
        toast('已删除');
        ctx.navigate('/');
      }
    }
  });

  el.addEventListener('input', (event) => {
    if (event.target.matches('[data-field="note"]')) onNoteInput(event.target.value);
  });

  el.addEventListener('change', (event) => {
    const field = event.target.dataset.field;
    if (field === 'date') {
      draft.date = event.target.value || todayISO();
      const label = el.querySelector('[data-date-label]');
      if (label) label.textContent = dateLabel(draft.date);
    } else if (field === 'accountId') {
      draft.accountId = event.target.value;
    } else if (field === 'toAccountId') {
      draft.toAccountId = event.target.value;
    }
  });

  // 备注为空时，如果有默认推荐也可以先算一次
  if (!draft.categoryId && draft.type !== 'transfer' && !editing) {
    // 不主动选，等待用户输入备注或手动点
  }

  function render() {
    el.innerHTML = pageHTML();
  }

  return { el, render };
}
