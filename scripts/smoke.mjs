// 零依赖端到端冒烟测试：真实 Chrome + CDP，走一遍核心交互并断言
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const BASE = process.argv.includes('--base')
  ? process.argv[process.argv.indexOf('--base') + 1]
  : 'http://127.0.0.1:4173/';
const PORT = 9600 + Math.floor(Math.random() * 300);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'suji-smoke-'));
const CHROME_LOG = path.join(os.tmpdir(), `suji-chrome-${Date.now()}.log`);
const chromeLogFd = fs.openSync(CHROME_LOG, 'w');
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
const errors = [];
const results = [];

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${PROFILE}`,
    '--window-size=520,1100',
    'about:blank',
  ],
  { stdio: ['ignore', chromeLogFd, chromeLogFd] },
);

function chromeLogTail() {
  try {
    fs.closeSync(chromeLogFd);
  } catch {
    /* ignore */
  }
  try {
    return fs.readFileSync(CHROME_LOG, 'utf8').slice(-4000);
  } catch {
    return '(无法读取 Chrome 日志)';
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitEndpoint() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    // Chrome 提前退出时给出诊断信息
    if (chrome.exitCode !== null && chrome.exitCode !== undefined && i > 5) {
      throw new Error(`Chrome 提前退出（code=${chrome.exitCode}）\n${chromeLogTail()}`);
    }
    await sleep(150);
  }
  throw new Error(`Chrome 调试端口未就绪，路径=${chromePath}\n${chromeLogTail()}`);
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(`EXCEPTION: ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push(`CONSOLE: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      }
    });
  }
  send(method, params = {}) {
    const id = (this.id += 1);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  return new CDP(ws);
}

async function main() {
  await waitEndpoint();
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = await connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.navigate', { url: `${BASE}?demo=1&theme=light#/` });
  await sleep(1600);

  const evaluate = async (expression) => {
    const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(`页面脚本异常: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    return res.result?.value;
  };

  const waitFor = async (expression, timeout = 5000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(120);
    }
    throw new Error(`等待超时: ${expression}`);
  };

  const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail });
    if (!ok) errors.push(`断言失败: ${name} ${detail}`);
  };

  const navigate = async (hash) => {
    await evaluate(`window.__SUJI__.navigate('${hash}')`);
    await sleep(420);
  };

  // 1. 首页
  const home = await evaluate(`(() => {
    const s = window.__SUJI__.store.getState();
    return {
      entries: s.entries.length,
      hero: document.querySelector('.hero-amount')?.textContent || '',
      tab: document.querySelectorAll('.tab-item').length,
      rows: document.querySelectorAll('.day-group .tx').length,
    };
  })()`);
  check('首页渲染 + 示例数据', home.entries > 50 && home.hero.includes('¥'), JSON.stringify(home));
  check('底部导航 5 项', home.tab === 5);
  check('首页流水列表非空', home.rows > 0);

  // 2. 快捷记账：点击 chip → 记账页 → 数字键盘 → 保存
  const before = await evaluate(`window.__SUJI__.store.getState().entries.length`);
  await evaluate(`document.querySelector('.quick-chip').click()`);
  await sleep(500);
  check('快捷记账跳转 #/add', await evaluate(`location.hash.startsWith('#/add')`));
  check('金额已预填', await evaluate(`document.querySelector('.amt-display')?.textContent !== '0.00'`));
  await evaluate(`for (let i = 0; i < 12; i += 1) document.querySelector('[data-key="del"]').click()`);
  await evaluate(`document.querySelector('[data-key="4"]').click()`);
  await evaluate(`document.querySelector('[data-key="5"]').click()`);
  check('键盘输入金额 45', (await evaluate(`document.querySelector('.amt-display')?.textContent`)) === '45');
  await evaluate(`document.querySelector('[data-cat="cat_food"]').click()`);
  await evaluate(`document.querySelector('[data-key="save"]').click()`);
  await sleep(700);
  const after = await evaluate(`window.__SUJI__.store.getState().entries.length`);
  check('记账保存成功（条数 +1）', after === before + 1, `${before} -> ${after}`);
  check('保存后回到账本', (await evaluate(`location.hash`)) === '#/' || (await evaluate(`location.hash`)) === '#');

  // 3. 智能分类建议：输入备注自动匹配分类
  await navigate('/add');
  await evaluate(`(() => {
    const input = document.querySelector('[data-field="note"]');
    input.value = '瑞幸咖啡';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(300);
  check('备注智能匹配餐饮分类', await evaluate(`document.querySelector('[data-cat="cat_food"]')?.classList.contains('is-active')`));

  // 4. 编辑与删除弹窗
  await navigate('/');
  await evaluate(`document.querySelector('.day-group .tx').click()`);
  await sleep(400);
  check('账目详情弹窗打开', await evaluate(`!!document.querySelector('dialog[open] .detail-amount')`));
  await evaluate(`document.querySelector('[data-act="edit"]').click()`);
  await sleep(600);
  check('进入编辑页', await evaluate(`location.hash.startsWith('#/edit/')`));
  await navigate('/');

  // 5. 统计页
  await navigate('/stats');
  const stats = await evaluate(`(() => ({
    donut: !!document.querySelector('.donut'),
    tiles: document.querySelectorAll('.stat-tile').length,
    legend: document.querySelectorAll('.legend-row').length,
    heat: document.querySelectorAll('.hm-cell').length
  }))()`);
  check('统计页图表齐全', stats.donut && stats.tiles === 4 && stats.legend > 0 && stats.heat > 90, JSON.stringify(stats));
  await evaluate(`document.querySelector('[data-action="breakdown"][data-type="income"]').click()`);
  await sleep(300);
  check('分类切换到收入', (await evaluate(`document.querySelector('.donut-center .dc-label')?.textContent`)) === '收入');

  // 6. 预算设置
  await navigate('/budget');
  await evaluate(`document.querySelector('[data-action="edit-budget"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    const input = document.querySelector('dialog[open] input[name="total"]');
    input.value = '9000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('dialog[open] [data-submit]').click();
  })()`);
  await sleep(700);
  const budgetTotal = await evaluate(`window.__SUJI__.store.getState().budgets.find(b => b.month === 'default' && !b.categoryId)?.amount`);
  check('预算保存为 9000', budgetTotal === 9000, String(budgetTotal));

  // 7. 资产与账户详情
  await navigate('/assets');
  check('资产页账户列表', (await evaluate(`document.querySelectorAll('.acct-row').length`)) >= 5);
  await evaluate(`document.querySelector('.acct-row').click()`);
  await sleep(600);
  check('进入账户详情', await evaluate(`location.hash.startsWith('#/account/')`));
  check('账户详情显示余额', await evaluate(`!!document.querySelector('.ah-balance')`));

  // 8. 设置：主题 / 隐藏金额 / 子页面
  await navigate('/settings');
  await evaluate(`document.querySelector('[data-theme-opt="dark"]').click()`);
  await sleep(300);
  check('切换到深色主题', (await evaluate(`document.documentElement.dataset.theme`)) === 'dark');
  await evaluate(`document.querySelector('[data-toggle="hideAmount"]').click()`);
  await sleep(300);
  await navigate('/');
  check('隐藏金额生效', (await evaluate(`document.querySelector('.hero-amount')?.textContent`)).includes('••••'));
  await navigate('/settings');
  await evaluate(`document.querySelector('[data-toggle="hideAmount"]').click()`);
  await evaluate(`document.querySelector('[data-theme-opt="light"]').click()`);
  await navigate('/settings/categories');
  check('分类管理页', (await evaluate(`document.querySelectorAll('.cat-editor-row').length`)) > 10);
  await navigate('/settings/recurring');
  check('周期账单页', (await evaluate(`document.querySelectorAll('.setting-row').length`)) > 0);

  // 9. 搜索
  await navigate('/search');
  await evaluate(`(() => {
    const input = document.querySelector('.search-input');
    input.value = '咖啡';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(400);
  const search = await evaluate(`({ rows: document.querySelectorAll('#search-results .tx').length, summary: document.querySelector('.search-summary')?.innerText || '' })`);
  check('搜索有结果', search.rows > 0, JSON.stringify(search));

  // 10. 刷新后数据仍在（localStorage 持久化）
  const beforeReload = await evaluate(`window.__SUJI__.store.getState().entries.length`);
  await cdp.send('Page.reload');
  await sleep(1400);
  const afterReload = await evaluate(`window.__SUJI__?.store.getState().entries.length ?? -1`);
  check('刷新后数据持久化', afterReload === beforeReload, `${beforeReload} -> ${afterReload}`);

  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, errors, results }, null, 2));

  cdp.ws.close();
  chrome.kill();
  try {
    fs.closeSync(chromeLogFd);
  } catch {
    /* ignore */
  }
  try {
    await sleep(300);
    fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    /* ignore */
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (err) => {
  console.error('SMOKE 失败:', err.message);
  console.error(JSON.stringify({ errors, results }, null, 2));
  try {
    chrome.kill();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
