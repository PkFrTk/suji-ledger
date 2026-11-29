// 零依赖 CDP 验收脚本：精确设置视口 + 全页截图 + 控制台错误捕获 + 冒烟流程
// 用法：node scripts/qa.mjs --url "http://127.0.0.1:4173/?demo=1&theme=light#/" --width 390 --height 844 --dpr 2 --out shots/home-light.png
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const URL_TARGET = arg('url', 'http://127.0.0.1:4173/?demo=1');
const WIDTH = Number(arg('width', 390));
const HEIGHT = Number(arg('height', 844));
const DPR = Number(arg('dpr', 2));
const OUT = arg('out', 'shots/screen.png');
const MOBILE = arg('mobile', '1') !== '0';
const HEADLESS_WIDTH = Number(arg('chrome-width', 520));
const HEADLESS_HEIGHT = Number(arg('chrome-height', 1100));
const WAIT = Number(arg('wait', 900));
const FULL = arg('full', '1') !== '0';
const PORT = 9222 + Math.floor(Math.random() * 300);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'suji-qa-'));

const chromePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome / Edge');
  process.exit(1);
}

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--mute-audio',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    `--window-size=${HEADLESS_WIDTH},${HEADLESS_HEIGHT}`,
    'about:blank',
  ],
  { stdio: 'ignore', detached: false },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForEndpoint(retries = 60) {
  for (let i = 0; i < retries; i += 1) {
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
    this.events = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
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
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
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

const errors = [];

async function main() {
  await waitForEndpoint();
  const newTarget = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await newTarget.json();
  const cdp = await connect(target.webSocketDebuggerUrl);

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: DPR,
    mobile: MOBILE,
    screenWidth: WIDTH,
    screenHeight: HEIGHT,
  });

  cdp.ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`EXCEPTION: ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      errors.push(`CONSOLE.${msg.params.type.toUpperCase()}: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(`LOG: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
    }
  });

  await cdp.send('Page.navigate', { url: URL_TARGET });
  await sleep(WAIT);

  // 等待应用完成渲染
  for (let i = 0; i < 40; i += 1) {
    const res = await cdp.send('Runtime.evaluate', {
      expression: `!!document.querySelector('.app-shell') && (document.querySelector('.page') ? true : false)`,
      returnByValue: true,
    });
    if (res.result?.value) break;
    await sleep(150);
  }
  await sleep(400);

  // 可选：先联网加载一次（让 Service Worker 完成缓存），再断网重载验证离线
  const offlineMode = arg('offline', '0') === '1';
  if (offlineMode) {
    await sleep(1200);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
      connectionType: 'none',
    });
    await cdp.send('Page.reload');
    await sleep(2200);
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
      connectionType: 'wifi',
    });
  }

  const metrics = await cdp.send('Runtime.evaluate', {
    expression: `(() => ({
      href: location.href,
      path: location.hash,
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      entries: window.__SUJI__?.store.getState().entries.length ?? -1,
      hasHero: !!document.querySelector('.hero'),
      pageClass: document.querySelector('.page')?.className || '',
      theme: document.documentElement.dataset.theme,
      title: document.title,
      bodyText: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 220)
    }))()`,
    returnByValue: true,
  });

  const scrollY = Number(arg('scroll', 0));
  if (scrollY > 0) {
    await cdp.send('Runtime.evaluate', { expression: `window.scrollTo(0, ${scrollY})` });
    await sleep(350);
  }

  const shotParams = { format: 'png', fromSurface: true };
  if (FULL) shotParams.captureBeyondViewport = true;
  const shot = await cdp.send('Page.captureScreenshot', shotParams);
  const outPath = path.resolve(OUT);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));

  const result = {
    out: outPath,
    metrics: metrics.result?.value,
    errors,
  };
  console.log(JSON.stringify(result, null, 2));

  cdp.close();
  chrome.kill();
  try {
    await sleep(300);
    fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    /* 临时目录清理失败不影响结果 */
  }
  process.exit(errors.length ? 2 : 0);
}

main().catch(async (err) => {
  console.error('QA 失败:', err.message);
  try {
    chrome.kill();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
