import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, toast, openFormModal, confirmDialog, field, sectionHead } from '../ui.js';
import { todayISO, downloadFile, pickTextFile, hasNativeShell } from '../utils.js';
import { exportCSV, parseImport, backupFileName, exportICS } from '../transfer.js';
import { summarize, netWorth } from '../selectors.js';
import { monthKey } from '../utils.js';

const THEMES = [
  { id: 'light', label: '浅色', icon: 'sun' },
  { id: 'dark', label: '深色', icon: 'moon' },
  { id: 'system', label: '跟随系统', icon: 'settings' },
];

const ACCENTS = [
  { id: 'jade', name: '青瓷', color: '#2e7d62' },
  { id: 'indigo', name: '靛蓝', color: '#3f5fbf' },
  { id: 'clay', name: '陶土', color: '#b4603f' },
  { id: 'amber', name: '琥珀', color: '#a9791f' },
];

function bytesLabel(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export default function createSettings(ctx) {
  const el = document.createElement('div');
  el.className = 'page';

  el.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action],[data-toggle],[data-theme-opt],[data-accent-opt]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (btn.dataset.themeOpt) {
      store.setSettings({ theme: btn.dataset.themeOpt });
      toast(`已切换为${THEMES.find((t) => t.id === btn.dataset.themeOpt)?.label || ''}主题`);
      return;
    }
    if (btn.dataset.accentOpt) {
      store.setSettings({ accent: btn.dataset.accentOpt });
      return;
    }
    if (btn.dataset.toggle) {
      const key = btn.dataset.toggle;
      const current = !!store.getState().settings[key];
      store.setSettings({ [key]: !current });
      return;
    }

    if (action === 'edit-profile') return editProfile();
    if (action === 'export-json') return exportJson();
    if (action === 'export-csv') return exportCsvFile();
    if (action === 'export-ics') return exportIcs();
    if (action === 'import-backup') return importBackup();
    if (action === 'import-bill') return importBill();
    if (action === 'load-demo') return loadDemo();
    if (action === 'clear-transactions') return clearTransactions();
    if (action === 'reset-all') return resetAll();
    if (action === 'pin-note') return editPinnedNote();
  });

  function editProfile() {
    const s = store.getState().settings;
    openFormModal({
      title: '个人设置',
      body: `${field({ label: '昵称', name: 'ownerName', value: s.ownerName, placeholder: '怎么称呼你', attrs: 'maxlength="10"' })}
        ${field({ label: '账本名称', name: 'appName', value: s.appName, placeholder: '素记', attrs: 'maxlength="8"' })}
        <p class="field-hint">昵称只保存在本地，用于首页问候。</p>`,
      onSubmit: (data) => {
        store.setSettings({
          ownerName: String(data.get('ownerName') || '').trim(),
          appName: String(data.get('appName') || '').trim() || '素记',
        });
        toast('已保存', 'success');
        return true;
      },
    });
  }

  function editPinnedNote() {
    const s = store.getState();
    openFormModal({
      title: '写一句给本月的话',
      body: field({ label: '提醒自己', name: 'note', type: 'textarea', value: s.meta?.pinnedNote || '', placeholder: '例如：这个月少点外卖 🍳', attrs: 'maxlength="60"' }),
      onSubmit: (data) => {
        store.setMeta({ pinnedNote: String(data.get('note') || '').trim() });
        toast('已更新', 'success');
        return true;
      },
    });
  }

  function exportJson() {
    const raw = store.exportData();
    const saved = downloadFile(backupFileName(), raw, 'application/json');
    store.setSettings({ lastBackupAt: Date.now() });
    toast(saved ? `已保存到 ${saved}` : '备份文件已导出', 'success');
  }

  function exportCsvFile() {
    const raw = exportCSV(store.getState());
    const saved = downloadFile(`素记账单-${todayISO()}.csv`, raw, 'text/csv');
    toast(saved ? `已保存到 ${saved}` : '记账单 CSV 已导出', 'success');
  }

  function exportIcs() {
    const ics = exportICS(store.getState());
    if (!ics.includes('BEGIN:VEVENT')) {
      toast('还没有周期账单或信用卡还款日可导出', 'info');
      return;
    }
    const saved = downloadFile('素记-账单提醒.ics', ics, 'text/calendar');
    toast(saved ? `已保存到 ${saved}` : '日历提醒已导出，导入手机日历即可', 'success');
  }

  async function importBackup() {
    const file = await pickTextFile('.json,application/json');
    if (!file) return;
    const ok = await confirmDialog({
      title: '导入备份',
      message: `将用「${file.name}」覆盖当前全部数据，确定吗？建议先导出一份当前备份。`,
      confirmText: '覆盖导入',
    });
    if (!ok) return;
    try {
      store.importData(file.text);
      toast('备份已导入', 'success');
    } catch (err) {
      toast(err?.message || '备份文件无法解析', 'error');
    }
  }

  async function importBill() {
    const file = await pickTextFile('.csv,text/csv');
    if (!file) return;
    try {
      const result = parseImport(file.text, store.getState());
      if (!result.entries.length) {
        toast('没有解析到可导入的账目', 'error');
        return;
      }
      const { stats } = result;
      const ok = await confirmDialog({
        title: `识别到 ${stats.total} 笔账单`,
        message: `${stats.format} · ${stats.minDate} ~ ${stats.maxDate}｜支出 ¥${stats.expense.toFixed(2)}，收入 ¥${stats.income.toFixed(2)}。重复 ${stats.duplicates} 笔已跳过，另有 ${stats.skipped} 行忽略。`,
        confirmText: '导入账单',
        danger: false,
      });
      if (!ok) return;
      const added = store.addEntriesBatch(result.entries);
      toast(`成功导入 ${added.length} 笔账目`, 'success');
    } catch (err) {
      toast(err?.message || '账单解析失败', 'error');
    }
  }

  async function loadDemo() {
    const ok = await confirmDialog({
      title: '载入示例数据？',
      message: '会替换当前全部数据，仅用于体验。你的真实账目建议先导出备份。',
      confirmText: '载入示例',
      danger: false,
    });
    if (!ok) return;
    store.loadDemo();
    toast('示例数据已载入', 'success');
  }

  async function clearTransactions() {
    const ok = await confirmDialog({ title: '清空所有账目？', message: '账户和分类会保留，账目将全部删除且无法恢复。', confirmText: '确认清空' });
    if (!ok) return;
    store.clearTransactions();
    toast('账目已清空');
  }

  async function resetAll() {
    const ok = await confirmDialog({ title: '恢复初始状态？', message: '会删除全部账目、账户、分类与设置，回到刚安装时的样子。', confirmText: '全部重置' });
    if (!ok) return;
    store.resetAll();
    toast('已恢复初始状态');
  }

  function html() {
    const s = store.getState();
    const settings = s.settings;
    const summary = summarize(s, monthKey());
    const size = bytesLabel(new Blob([JSON.stringify(s)]).size);
    const lastBackup = settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '还没有备份过';
    const native = hasNativeShell();
    const appVersion = globalThis.AndroidShell?.getVersionName?.() || '1.0.1';
    const storageHint = native
      ? `Android 版已开启本机自动保存：每次改动会自动写入应用私有备份（当前数据约 ${size}）。导出的 JSON / CSV / ICS 会保存到系统「下载」目录，可随时分享或转移到新手机。`
      : `完整导入导出，永久免费，不锁会员。所有数据保存在浏览器 localStorage 中（约 ${size}），换设备请用「导出备份」搬运。`;

    return `
      <header class="page-head">
        <div class="head-main">
          <div class="page-title">我的</div>
          <div class="page-sub">本地优先 · 数据属于你</div>
        </div>
      </header>

      <button class="card" data-action="edit-profile" style="display:flex;align-items:center;gap:14px;width:100%;text-align:left;margin-bottom:20px">
        <span class="brand-mark" style="width:52px;height:52px;border-radius:17px;font-size:24px">${escapeHtml((settings.ownerName || '素').slice(0, 1))}</span>
        <span style="flex:1;min-width:0">
          <span style="display:block;font-size:17px;font-weight:600">${escapeHtml(settings.ownerName || '未设置昵称')}</span>
          <span style="display:block;font-size:12px;color:var(--text-3);margin-top:2px">${escapeHtml(s.settings.appName)} · ${s.entries.length} 笔账目 · 净资产 ${money(netWorth(s))}</span>
        </span>
        ${icons.chevronRight}
      </button>

      <div class="settings-group">
        <div class="settings-label">外观</div>
        <div class="list">
          <div class="theme-options">
            ${THEMES.map(
              (t) => `<button class="theme-opt ${settings.theme === t.id ? 'is-active' : ''}" data-theme-opt="${t.id}">
                <span class="theme-preview"><i></i><i></i></span>${t.label}
              </button>`,
            ).join('')}
          </div>
          <div class="accent-options">
            <span class="field-label" style="margin-right:4px">强调色</span>
            ${ACCENTS.map((a) => `<button class="accent-dot ${settings.accent === a.id ? 'is-active' : ''}" style="--dot-color:${a.color}" data-accent-opt="${a.id}" title="${a.name}" aria-label="${a.name}"></button>`).join('')}
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-label">记账</div>
        <div class="list">
          <div class="setting-row">
            <span class="row-main"><span class="row-title">隐藏金额</span><span class="row-sub">首页与列表中用 •••• 代替数字</span></span>
            <button class="switch ${settings.hideAmount ? 'is-on' : ''}" data-toggle="hideAmount" role="switch" aria-checked="${settings.hideAmount}" aria-label="隐藏金额"></button>
          </div>
          <div class="setting-row">
            <span class="row-main"><span class="row-title">预算提醒</span><span class="row-sub">超支时在预算页给出提示</span></span>
            <button class="switch ${settings.budgetAlert ? 'is-on' : ''}" data-toggle="budgetAlert" role="switch" aria-checked="${settings.budgetAlert}" aria-label="预算提醒"></button>
          </div>
          <button class="setting-row" data-action="pin-note">
            <span class="row-main"><span class="row-title">给本月写句话</span><span class="row-sub">${escapeHtml(s.meta?.pinnedNote || '显示在首页的一句自我提醒')}</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </button>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-label">管理</div>
        <div class="list">
          <a class="setting-row" href="#/settings/accounts">
            <span class="row-icon">${icons.wallet}</span>
            <span class="row-main"><span class="row-title">账户管理</span><span class="row-sub">${s.accounts.length} 个账户</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </a>
          <a class="setting-row" href="#/settings/categories">
            <span class="row-icon">${icons.tag}</span>
            <span class="row-main"><span class="row-title">分类管理</span><span class="row-sub">${s.categories.filter((c) => c.type === 'expense').length} 个支出 · ${s.categories.filter((c) => c.type === 'income').length} 个收入</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </a>
          <a class="setting-row" href="#/settings/recurring">
            <span class="row-icon">${icons.repeat}</span>
            <span class="row-main"><span class="row-title">周期账单</span><span class="row-sub">${s.recurring.length} 条自动记账规则</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </a>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-label">数据</div>
        <div class="hint-banner">${icons.download}<span>${storageHint}</span></div>
        <div class="list">
          <button class="setting-row" data-action="export-json">
            <span class="row-icon">${icons.download}</span>
            <span class="row-main"><span class="row-title">导出备份（JSON）</span><span class="row-sub">包含全部账目、账户、分类与设置</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </button>
          <button class="setting-row" data-action="export-csv">
            <span class="row-icon">${icons.tag}</span>
            <span class="row-main"><span class="row-title">导出记账单（CSV）</span><span class="row-sub">可用 Excel / 表格软件直接打开</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </button>
          <button class="setting-row" data-action="import-backup">
            <span class="row-icon">${icons.upload}</span>
            <span class="row-main"><span class="row-title">导入备份</span><span class="row-sub">从 JSON 备份恢复，覆盖当前数据</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </button>
          <button class="setting-row" data-action="import-bill">
            <span class="row-icon">${icons.spark}</span>
            <span class="row-main"><span class="row-title">导入支付宝 / 微信账单</span><span class="row-sub">本地解析 CSV，自动分类与去重</span></span>
            <span class="tag tag-accent">1 次记 1 个月</span>
          </button>
          <button class="setting-row" data-action="export-ics">
            <span class="row-icon">${icons.calendar}</span>
            <span class="row-main"><span class="row-title">导出日历提醒（.ics）</span><span class="row-sub">周期账单与信用卡还款日写进手机日历</span></span>
            <span class="row-chevron">${icons.chevronRight}</span>
          </button>
        </div>
        <p class="field-hint" style="margin:8px 4px 0">上次备份：${escapeHtml(lastBackup)}</p>
      </div>

      <div class="settings-group">
        <div class="settings-label">危险操作</div>
        <div class="list">
          <button class="setting-row" data-action="load-demo">
            <span class="row-icon">${icons.sparkles}</span>
            <span class="row-main"><span class="row-title">载入示例数据</span><span class="row-sub">覆盖当前数据，用于体验功能</span></span>
          </button>
          <button class="setting-row" data-action="clear-transactions">
            <span class="row-icon">${icons.trash}</span>
            <span class="row-main"><span class="row-title" style="color:var(--danger)">清空账目</span><span class="row-sub">保留账户与分类</span></span>
          </button>
          <button class="setting-row" data-action="reset-all">
            <span class="row-icon">${icons.refresh}</span>
            <span class="row-main"><span class="row-title" style="color:var(--danger)">恢复初始状态</span><span class="row-sub">删除全部本地数据</span></span>
          </button>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-label">关于</div>
        <div class="list">
          <div class="setting-row">
            <span class="row-icon">${icons.info}</span>
            <span class="row-main"><span class="row-title">素记 · SuJi</span><span class="row-sub">版本 ${appVersion}${native ? ' · Android 版' : ' · PWA'} · 零依赖、可离线的本地记账本</span></span>
          </div>
          <div class="setting-row">
            <span class="row-icon">${icons.cloudOff}</span>
            <span class="row-main"><span class="row-title">没有服务器</span><span class="row-sub">不上传、不联网、不注册，断网也能用</span></span>
          </div>
          <div class="setting-row">
            <span class="row-icon">${icons.sparkles}</span>
            <span class="row-main"><span class="row-title">快捷键</span><span class="row-sub">N 记一笔 · / 搜索 · Esc 返回</span></span>
          </div>
        </div>
        <p class="field-hint" style="margin:10px 4px 0;text-align:center">素记 · 只属于你的账本</p>
      </div>
      <div style="height:8px"></div>
    `;
  }

  return { el, render: () => (el.innerHTML = html()) };
}
