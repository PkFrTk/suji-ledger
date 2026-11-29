// 通用 UI：金额显示、Toast、弹窗、空状态、事件代理
import { store } from './store.js';
import { icons } from './icons.js';
import { formatMoney, formatCompact, escapeHtml, uid } from './utils.js';

export { escapeHtml };

export function money(value, opts = {}) {
  const s = store.getState().settings;
  if (s.hideAmount) return `${s.currencySymbol}••••`;
  return formatMoney(value, { symbol: s.currencySymbol, ...opts });
}

export function moneyCompact(value) {
  const s = store.getState().settings;
  if (s.hideAmount) return '••••';
  return `${s.currencySymbol}${formatCompact(value)}`;
}

export function qs(root, selector) {
  return root.querySelector(selector);
}

export function delegate(root, type, selector, handler) {
  root.addEventListener(type, (event) => {
    const target = event.target.closest(selector);
    if (target && root.contains(target)) handler(event, target);
  });
}

/* ---------------------------------- Toast --------------------------------- */
let toastTimer = null;

export function toast(message, type = 'info', duration = 2400) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast toast-${type}">${type === 'success' ? icons.check : type === 'error' ? icons.info : icons.spark}<span>${escapeHtml(message)}</span></div>`;
  const node = root.firstElementChild;
  requestAnimationFrame(() => node.classList.add('is-in'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.classList.remove('is-in');
    setTimeout(() => {
      if (root.firstElementChild === node) root.innerHTML = '';
    }, 200);
  }, duration);
}

/* ---------------------------------- 弹窗 --------------------------------- */
export function openModal({ title, body = '', footer = '', size = 'md', onMount, closeOnBackdrop = true }) {
  const dialog = document.createElement('dialog');
  dialog.className = `modal modal-${size}`;
  dialog.innerHTML = `
    <div class="modal-card">
      <header class="modal-head">
        <h2>${escapeHtml(title)}</h2>
        <button class="icon-btn" type="button" data-close aria-label="关闭">${icons.close}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  document.body.appendChild(dialog);
  const close = () => {
    if (dialog.open) dialog.close();
  };
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && closeOnBackdrop) close();
    if (e.target.closest('[data-close]')) close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  onMount?.(dialog, close);
  return { dialog, close };
}

export function openFormModal({ title, body, submitText = '保存', cancelText = '取消', danger = false, size = 'md', onSubmit, onMount, extraFooter = '' }) {
  return openModal({
    title,
    size,
    body: `<form class="modal-form" novalidate>${body}</form>`,
    footer: `<button type="button" class="btn btn-ghost" data-close>${escapeHtml(cancelText)}</button>${extraFooter}<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-submit>${escapeHtml(submitText)}</button>`,
    onMount: (dialog, close) => {
      const form = dialog.querySelector('form');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitBtn = dialog.querySelector('[data-submit]');
        submitBtn?.setAttribute('disabled', 'true');
        try {
          const result = onSubmit ? await onSubmit(new FormData(form), { dialog, close, form }) : undefined;
          if (result !== false) close();
        } catch (err) {
          toast(err?.message || '操作失败', 'error');
        } finally {
          submitBtn?.removeAttribute('disabled');
        }
      });
      // 提交按钮位于 footer（form 之外），手动触发提交
      dialog.querySelector('[data-submit]')?.addEventListener('click', (event) => {
        event.preventDefault();
        form.requestSubmit();
      });
      setTimeout(() => dialog.querySelector('input,select,textarea')?.focus(), 60);
      onMount?.(dialog, close, form);
    },
  });
}

export function confirmDialog({ title = '确认操作', message = '', confirmText = '确定', cancelText = '取消', danger = true }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const { dialog, close } = openModal({
      title,
      size: 'sm',
      body: `<p class="modal-text">${escapeHtml(message)}</p>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>${escapeHtml(cancelText)}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHtml(confirmText)}</button>`,
      onMount(dlg) {
        dlg.querySelector('[data-confirm]').addEventListener('click', () => {
          finish(true);
          close();
        });
        dlg.addEventListener('close', () => finish(false));
      },
    });
    if (!dialog.open) finish(false);
  });
}

/* --------------------------------- 通用片段 -------------------------------- */
export function field({ label, name, type = 'text', value = '', placeholder = '', hint = '', attrs = '', options = null }) {
  const id = `f_${name}_${uid('x').slice(0, 5)}`;
  const control =
    type === 'select'
      ? `<select class="input" id="${id}" name="${name}" ${attrs}>${(options || [])
          .map((o) => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
          .join('')}</select>`
      : type === 'textarea'
        ? `<textarea class="input" id="${id}" name="${name}" rows="3" placeholder="${escapeHtml(placeholder)}" ${attrs}>${escapeHtml(value)}</textarea>`
        : type === 'date'
          ? `<input class="input" id="${id}" name="${name}" type="date" value="${escapeHtml(value)}" ${attrs} />`
          : `<input class="input" id="${id}" name="${name}" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" ${attrs} />`;
  return `<label class="field" for="${id}"><span class="field-label">${escapeHtml(label)}</span>${control}${hint ? `<span class="field-hint">${escapeHtml(hint)}</span>` : ''}</label>`;
}

export function sheetRow({ icon, title, subtitle = '', value = '', danger = false, action = '', chevron = true }) {
  return `<button type="button" class="row-link ${danger ? 'is-danger' : ''}" ${action}>
    ${icon ? `<span class="row-icon">${icon}</span>` : ''}
    <span class="row-main"><span class="row-title">${title}</span>${subtitle ? `<span class="row-sub">${subtitle}</span>` : ''}</span>
    ${value ? `<span class="row-value">${value}</span>` : ''}
    ${chevron ? `<span class="row-chevron">${icons.chevronRight}</span>` : ''}
  </button>`;
}

export function emptyState({ icon = '📒', title = '还没有数据', desc = '', action = '' }) {
  return `<div class="empty">
    <div class="empty-icon">${icon}</div>
    <h3>${escapeHtml(title)}</h3>
    ${desc ? `<p>${escapeHtml(desc)}</p>` : ''}
    ${action ? `<div class="empty-action">${action}</div>` : ''}
  </div>`;
}

export function progressBar(ratio, { color = 'var(--accent)', height = 6 } = {}) {
  const pct = Math.max(0, Math.min(ratio, 1)) * 100;
  return `<div class="bar" style="height:${height}px"><div class="bar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>`;
}

export function tag(text, tone = 'default') {
  return `<span class="tag tag-${tone}">${escapeHtml(text)}</span>`;
}

export function sectionHead(title, action = '') {
  return `<div class="section-head"><h2>${escapeHtml(title)}</h2>${action}</div>`;
}

export function avatarBadge(name, color) {
  const ch = String(name || '?').trim().slice(0, 1) || '?';
  return `<span class="avatar" style="--avatar-color:${color || 'var(--accent)'}">${escapeHtml(ch)}</span>`;
}
