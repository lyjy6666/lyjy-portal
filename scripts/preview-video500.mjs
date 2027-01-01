// 预览脚本：在指定时间点渲染单帧并导出 PNG，用于检查画面
// 用法：node scripts/preview-video500.mjs [t1,t2,...]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9335;
const PAGE = 'http://localhost:3100/_video500.html';
const OUTDIR = 'D:/lyjy-portal/main/_preview500';
const TIMES = (process.argv[2] ?? '1.5,5.5,9,13.5,17,21,25.5,30.8').split(',').map(Number);

const profile = mkdtempSync(path.join(tmpdir(), 'vp500-'));
const edge = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--window-size=1080,1920', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch { /* wait */ }
    await sleep(250);
  }
  throw new Error('CDP 未就绪');
}

let ws; let seq = 0; const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

try {
  const targets = await getJson(`http://127.0.0.1:${PORT}/json/list`);
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data); const p = pending.get(msg.id);
    if (!p) return; pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
  };
  await send('Page.enable');
  await send('Page.navigate', { url: PAGE });
  await sleep(1500);

  const load = await send('Runtime.evaluate', { expression: 'loadImages().then(() => Object.keys(IMAGES).filter(k => !img[k]))', awaitPromise: true, returnByValue: true });
  const missing = load.result.value;
  if (missing.length) console.log('图片缺失:', missing.join(', '));
  else console.log('图片全部加载成功');

  if (!existsSync(OUTDIR)) mkdirSync(OUTDIR, { recursive: true });
  for (const t of TIMES) {
    const r = await send('Runtime.evaluate', {
      expression: `(render(${t}), document.getElementById('c').toDataURL('image/jpeg', 0.82))`,
      returnByValue: true,
    });
    const b64 = r.result.value.split(',')[1];
    const f = `${OUTDIR}/t${String(t).replace('.', '_')}.jpg`;
    writeFileSync(f, Buffer.from(b64, 'base64'));
    console.log('已导出', f);
  }
} catch (e) {
  console.error('预览失败:', e.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  edge.kill(); await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}
