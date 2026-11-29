// 原生壳集成验收：在浏览器里注入假的 AndroidShell，验证导出落盘、自动备份、备份恢复三条链路
// 用法：node scripts/native-smoke.mjs --base http://127.0.0.1:4173/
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

const BASE = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://127.0.0.1:4173/';
const PORT = 9800 + Math.floor(Math.random() * 200);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'suji-native-'));
const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
const errors = [];
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--mute-audio',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--window-size=520,1100',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitEndpoint() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await sleep(150);
  }
  throw new Error('Chrome 调试端口未就绪');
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

const MOCK_SHELL = `
window.__NATIVE__ = { calls: [], backups: [] };
window.AndroidShell = {
  saveFile: function (name, mime, b64) {
    window.__NATIVE__.calls.push({ name: name, mime: mime, b64: b64 });
    return '下载/' + name;
  },
  writeAutoBackup: function (json) { window.__NATIVE__.backups.push(json); },
  readAutoBackup: function () { return window.__NATIVE_READ__ || null; },
  getVersionName: function () { return '1.0.1'; },
  isNative: function () { return true; }
};
`;

async function main() {
  await waitEndpoint();
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = await connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK_SHELL });
  await cdp.send('Page.navigate', { url: `${BASE}?demo=1&theme=light#/` });
  await sleep(1800);

  const evaluate = async (expression) => {
    const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(`页面脚本异常: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    return res.result?.value;
  };
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail });
    if (!ok) errors.push(`断言失败: ${name} ${detail}`);
  };
  const waitFor = async (expression, timeout = 6000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(120);
    }
    return false;
  };

  // 1. 原生环境被识别
  check('检测到原生壳并标记 is-native', (await evaluate(`document.documentElement.classList.contains('is-native')`)) === true);

  // 2. 自动备份：记一笔后 1.5s 内写入
  const beforeCount = await evaluate(`window.__SUJI__.store.getState().entries.length`);
  await evaluate(`window.__SUJI__.store.addEntry({ type: 'expense', amount: 12.5, categoryId: 'cat_food', accountId: 'acc_alipay', date: new Date().toISOString().slice(0,10), note: '原生冒烟' })`);
  const backedUp = await waitFor(`window.__NATIVE__.backups.length > 0`, 5000);
  const backupJson = await evaluate(`window.__NATIVE__.backups[window.__NATIVE__.backups.length - 1] || ''`);
  let backupState = null;
  try {
    backupState = JSON.parse(backupJson);
  } catch {
    backupState = null;
  }
  check('改动后自动写入本机备份', backedUp && !!backupState, `backups=${await evaluate(`window.__NATIVE__.backups.length`)}`);
  check('备份内容包含完整账目', backupState?.state?.entries?.length === beforeCount + 1, `备份条目=${backupState?.state?.entries?.length} 期望=${beforeCount + 1}`);

  // 3. 三个导出入口都走原生保存
  await evaluate(`window.__SUJI__.navigate('/settings')`);
  await sleep(500);
  for (const [action, ext, mimePart] of [
    ['export-json', '.json', 'application/json'],
    ['export-csv', '.csv', 'text/csv'],
    ['export-ics', '.ics', 'text/calendar'],
  ]) {
    await evaluate(`document.querySelector('[data-action="${action}"]').click()`);
    await sleep(700);
    const call = await evaluate(`window.__NATIVE__.calls[window.__NATIVE__.calls.length - 1] || null`);
    check(`导出 ${ext} 调用原生保存`, !!call && call.name.endsWith(ext) && call.mime.includes(mimePart.split('/')[0]), JSON.stringify(call && { name: call.name, mime: call.mime }));
    if (call?.b64) {
      const text = Buffer.from(call.b64, 'base64').toString('utf8');
      const okContent =
        ext === '.json' ? (() => { try { return JSON.parse(text).app === 'suji'; } catch { return false; } })() : ext === '.csv' ? text.includes('日期') && text.includes('金额') : text.includes('BEGIN:VCALENDAR') && text.includes('BEGIN:VEVENT');
      check(`导出 ${ext} 内容可解析`, okContent, text.slice(0, 40).replace(/\n/g, ' '));
    }
  }

  // 4. 卸载重装场景：本地存储被清空后从本机备份恢复
  const seedBackup = backupJson;
  await evaluate(`localStorage.clear(); sessionStorage.clear();`);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__NATIVE_READ__ = ${JSON.stringify(seedBackup)};`,
  });
  await cdp.send('Page.navigate', { url: `${BASE}#/` });
  await sleep(2000);
  const restored = await evaluate(`window.__SUJI__?.store.getState().entries.length ?? 0`);
  check('清空本地存储后可从本机备份恢复', restored > 0, `恢复条目=${restored}`);
  check('恢复后写回 localStorage', (await evaluate(`!!localStorage.getItem('suji.state.v1')`)) === true);

  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, errors, results }, null, 2));

  cdp.ws.close();
  chrome.kill();
  try {
    await sleep(300);
    fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    /* ignore */
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('NATIVE SMOKE 失败:', err.message);
  console.error(JSON.stringify({ errors, results }, null, 2));
  try {
    chrome.kill();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
