// 500 天纪念日 · 海报生成
//
// 用 Edge 无头模式给 public/versions 下的旧存档各拍一张截图，再用 sharp 压成 WebP：
//   public/anniversary/posters/<id>.webp      1280 宽，正文用
//   public/anniversary/posters/<id>@640.webp   640 宽，缩略图用
// 线上门户截图（public/portal-shots/*.png）不需要浏览器，只转格式，输出到 public/anniversary/portal。
//
// 用法（先启动本地开发服务器）：
//   node scripts/shoot-anniversary.mjs
//   node scripts/shoot-anniversary.mjs --base http://localhost:3100 --only v8.4,v8.10-nav
import { execFile } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};
const BASE = arg('--base', 'http://localhost:3100');
const ONLY = new Set((arg('--only', '') || '').split(',').filter(Boolean));

const WIDTH = 1280;
const HEIGHT = 800;
const versionsDir = path.join(root, 'public/versions');
const shotsDir = path.join(root, 'public/portal-shots');
const postersDir = path.join(root, 'public/anniversary/posters');
const portalDir = path.join(root, 'public/anniversary/portal');
// 可运行目录名和存档 id 不一致的只有这一个：海报统一按存档 id 命名
const POSTER_ID = { 'v1.29-home': 'v1.29-home-new' };
// 截图过程文件全部放在系统临时目录，不进仓库
const tmp = path.join(os.tmpdir(), 'lyjy-anniversary-shots');
const profile = path.join(tmp, 'edge-profile');
const raw = path.join(tmp, 'raw');

// sharp 是 next 的可选依赖，pnpm 不会把它提升到顶层，只能从 next 的真实路径去解析
const require = createRequire(realpathSync(path.join(root, 'node_modules/next/package.json')));
const sharp = require('sharp');

async function toWebp(src, outBase) {
  await sharp(src).resize({ width: WIDTH }).webp({ quality: 80, effort: 5 }).toFile(`${outBase}.webp`);
  await sharp(src).resize({ width: 640 }).webp({ quality: 72, effort: 5 }).toFile(`${outBase}@640.webp`);
}

async function shoot(id) {
  const png = path.join(raw, `${id}.png`);
  await rm(png, { force: true });
  await run(
    EDGE,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      `--user-data-dir=${profile}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      // 旧页面有 3 秒左右的粒子开场动画，虚拟时间跑够才会露出真正的内容；
      // 虚拟时间不带动 CSS 动画的时钟，所以出图前还要让合成器把动画阶段跑完（否则 v5.30 只拍到一片星云）。
      // 注意：v5.30-home 一加载就盖着一张「网站即将下线」公告，命令行方式点不掉；
      // 现在那张海报是点掉公告后用真实时间单独拍的，别用本脚本重拍它（--only 跳过它）
      '--virtual-time-budget=10000',
      '--run-all-compositor-stages-before-draw',
      `--screenshot=${png}`,
      `${BASE}/versions/${id}/index.html`,
    ],
    { timeout: 90000, windowsHide: true },
  );
  if (!existsSync(png)) throw new Error(`${id}: Edge 没有生成截图`);
  return png;
}

const kb = (n) => `${Math.round(n / 1024)}KB`;

async function main() {
  if (!existsSync(EDGE)) throw new Error(`找不到 Edge：${EDGE}`);
  await mkdir(raw, { recursive: true });
  await mkdir(postersDir, { recursive: true });
  await mkdir(portalDir, { recursive: true });

  const ids = (await readdir(versionsDir))
    .filter((id) => existsSync(path.join(versionsDir, id, 'index.html')))
    .filter((id) => ONLY.size === 0 || ONLY.has(id));

  for (const id of ids) {
    const png = await shoot(id);
    const out = POSTER_ID[id] ?? id;
    const outBase = path.join(postersDir, out);
    await toWebp(png, outBase);
    const [full, small] = await Promise.all([stat(`${outBase}.webp`), stat(`${outBase}@640.webp`)]);
    console.log(`[OK] posters/${id}.webp ${kb(full.size)}  @640 ${kb(small.size)}`);
  }

  if (ONLY.size === 0) {
    const shots = (await readdir(shotsDir)).filter((name) => name.endsWith('.png'));
    for (const name of shots) {
      const outBase = path.join(portalDir, name.replace(/\.png$/, ''));
      await toWebp(path.join(shotsDir, name), outBase);
      const full = await stat(`${outBase}.webp`);
      console.log(`[OK] portal/${path.basename(outBase)}.webp ${kb(full.size)}`);
    }
  }

  await rm(tmp, { recursive: true, force: true });
}

main().catch((error) => {
  console.error('[FAIL]', error instanceof Error ? error.message : error);
  process.exit(1);
});
