// 500 天回顾视频录制脚本
// Edge 无头 + CDP 驱动页面里的 canvas 动画，MediaRecorder 实时录成 MP4 后分块取回本地。
// 用法（先启动 dev server）：node scripts/record-video500.mjs [输出路径]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9334;
const PAGE = process.env.VIDEO_PAGE ?? 'http://localhost:3100/_video500.html';
const OUT = process.argv[2] ?? 'D:/lyjy-portal/main/500天纪念日.mp4';
const CHUNK = 3 * 1024 * 1024;

const profile = mkdtempSync(path.join(tmpdir(), 'v500-'));
const edge = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--disable-gpu',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=1080,1920',
  '--force-device-scale-factor=1',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch { /* CDP 还没起来 */ }
    await sleep(250);
  }
  throw new Error(`CDP 未就绪: ${url}`);
}

let ws;
let seq = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

try {
  const targets = await getJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message));
    else p.resolve(msg.result);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: PAGE });
  await sleep(2000);

  console.log('开始录制（约 45 秒，实时）…');
  const t0 = Date.now();
  const r = await send('Runtime.evaluate', {
    expression: 'window.__record()',
    awaitPromise: true,
    returnByValue: true,
  });
  const val = r.result.value;
  if (!val || val.error) {
    console.error('录制失败:', val?.error, val?.missing ?? '');
    process.exitCode = 1;
  } else {
    console.log(`录制完成，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s，mime=${val.mime}，size=${(val.size / 1048576).toFixed(2)}MB`);
    const parts = [];
    for (let off = 0; off < val.size; off += CHUNK) {
      const c = await send('Runtime.evaluate', {
        expression: `window.__chunk(${off}, ${CHUNK})`,
        returnByValue: true,
      });
      parts.push(Buffer.from(c.result.value, 'base64'));
      process.stdout.write(`\r取回 ${Math.min(off + CHUNK, val.size)} / ${val.size}`);
    }
    process.stdout.write('\n');
    const buf = Buffer.concat(parts);
    const dir = path.dirname(OUT);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(OUT, buf);
    console.log(`已写出 ${OUT}（${(buf.length / 1048576).toFixed(2)}MB）`);
  }
} catch (e) {
  console.error('脚本异常:', e.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  edge.kill();
  await sleep(600);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}
