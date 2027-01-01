// 临时验收脚本：用 Edge CDP 打开导航首页，悬停一个节点并点击「查看详情」，截图。
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const BASE = 'http://localhost:3100/';
const OUT = path.resolve(import.meta.dirname, '../../_shots');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = await mkdtemp(path.join(os.tmpdir(), 'lyjy-cdp-'));
const proc = spawn(
  EDGE,
  [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--window-size=1440,900', 'about:blank',
  ],
  { windowsHide: true, stdio: 'ignore' },
);

try {
  let page;
  for (let i = 0; i < 30 && !page; i++) {
    await sleep(300);
    try {
      const list = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json());
      page = list.find((t) => t.type === 'page');
    } catch { /* not up yet */ }
  }
  if (!page) throw new Error('CDP not ready');

  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });

  let id = 0;
  const pending = new Map();
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error)));
      else res(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path.join(OUT, name), Buffer.from(r.data, 'base64'));
    console.log('saved', name);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE });
  await sleep(5000);

  // 先跳过 500 天开场弹窗，否则遮罩会挡住圆环
  console.log('skip splash:', await evaluate(`
    (() => {
      const b = [...document.querySelectorAll('button')].find((el) => el.textContent.includes('这次先跳过'));
      if (b) { b.click(); return true; }
      return false;
    })()
  `));
  await sleep(900);

  console.log('nodes:', await evaluate(`document.querySelectorAll('.portal-node').length`));
  console.log('trigger before hover:', await evaluate(`document.querySelectorAll('.portal-detail-trigger').length`));

  // 用真实鼠标事件悬停「搜索页」（带 Pro 版），验证中心面板
  const point = await evaluate(`
    (() => {
      const r = document.querySelectorAll('.portal-node')[1].getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()
  `);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y, button: 'none' });
  await sleep(900);
  console.log('panel class:', await evaluate(`document.querySelector('.portal-center-panel').className`));
  console.log('trigger after hover:', await evaluate(`document.querySelectorAll('.portal-detail-trigger').length`));
  await shot('detail-hover.png');

  const clicked = await evaluate(`
    (() => {
      const b = document.querySelector('.portal-detail-trigger');
      if (!b) return 'no trigger';
      b.click();
      return 'clicked';
    })()
  `);
  console.log(clicked);
  await sleep(1000);
  console.log('sheet state:', await evaluate(`document.querySelector('[data-slot="sheet-content"]')?.getAttribute('data-state')`));
  console.log('sheet title:', await evaluate(`document.querySelector('[data-slot="sheet-title"]')?.textContent`));
  console.log('paragraphs:', await evaluate(`Array.from(document.querySelectorAll('.portal-detail-body section:first-child p')).map(p => p.textContent)`));
  await shot('detail-drawer.png');

  // 关闭：按 ESC
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(700);
  console.log('sheet after esc:', await evaluate(`document.querySelector('[data-slot="sheet-content"]')?.getAttribute('data-state') ?? 'none'`));
  await shot('detail-closed.png');

  ws.close();
} finally {
  proc.kill();
}
