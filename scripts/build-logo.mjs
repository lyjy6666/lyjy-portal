// LYJY 网站图标「星轨」：手写的矢量图，一次生成整套文件
//
// 几颗星绕着中心转，拖出由粗到细、由亮到暗的长长轨迹（长时间曝光的星空）。
// 图形全部由下面的坐标算出来，没有用任何现成图标。想调颜色、粗细、弧线的长短，
// 只改 TRACKS / INK 再跑一遍：
//   node scripts/build-logo.mjs
//
// 输出：
//   public/brand/lyjy-icon.svg                    主图标（深色圆角底 + 五道星轨）
//   public/brand/lyjy-icon-small.svg              简化版：三道更粗的星轨，小尺寸用
//   public/brand/lyjy-icon-{512,192,128,64}.png   主图标的位图
//   public/brand/lyjy-icon-{32,16}.png            简化版的位图
//   public/brand/lyjy-mark.svg                    透明底的星轨，用在深色背景上
//   public/brand/lyjy-mark-light.svg              透明底的星轨，用在浅色背景上
//   public/brand/lyjy-logo.png                    各尺寸、深浅底的总览图
//   src/app/icon.svg                              浏览器标签页图标（现代浏览器）
//   src/app/favicon.ico                           16 / 32 / 48（老浏览器和收藏夹）
//   src/app/apple-icon.png                        180，加到手机桌面用的图标
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const BRAND = path.join(root, 'public/brand');
const APP = path.join(root, 'src/app');
mkdirSync(BRAND, { recursive: true });
mkdirSync(APP, { recursive: true });

// sharp 是 next 的依赖，pnpm 不会把它提升到顶层，只能从 next 的真实路径去解析
const require = createRequire(realpathSync(path.join(root, 'node_modules/next/package.json')));
const sharp = require('sharp');

const P = (n) => +n.toFixed(2);
/** 圆环上的点：deg 是数学角度（90° = 正上方） */
const pt = (cx, cy, r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
};
/** 圆弧：从 a0 到 a1（角度增大 = 屏幕上逆时针） */
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = pt(cx, cy, r, a0);
  const [x1, y1] = pt(cx, cy, r, a1);
  return `M${P(x0)} ${P(y0)}A${P(r)} ${P(r)} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 0 : 1} ${P(x1)} ${P(y1)}`;
};
const rng = (seed) => {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** 底上零散的小星星（固定的随机种子，每次生成的位置都一样） */
function starfield(seed, n) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = 6 + r() * 88;
    const y = 6 + r() * 88;
    const rad = 0.22 + r() * 0.5;
    const o = 0.25 + r() * 0.6;
    out += `<circle cx="${P(x)}" cy="${P(y)}" r="${P(rad)}" fill="#fff" opacity="${P(o)}"/>`;
    if (rad > 0.58) out += `<circle cx="${P(x)}" cy="${P(y)}" r="${P(rad * 3.4)}" fill="#fff" opacity="${P(o * 0.16)}"/>`;
  }
  return out;
}

/* ---------- 配色 ---------- */
/** 两种底色上的配色：gold 金、white 白、ice 冰蓝；core 是中心那颗星，head 是每道轨迹头上的星（null = 跟着轨迹的颜色） */
const INK = {
  dark: { gold: '#fcd34d', white: '#ffffff', ice: '#7dd3fc', core: '#fffbea', head: '#ffffff' },
  light: { gold: '#d9910d', white: '#1d2b5e', ice: '#4f8ef7', core: '#c8800a', head: null },
};

/* ---------- 星轨 ---------- */
// r 半径 / a0 那颗星所在的角度 / len 轨迹拖了多长（角度）/ c 颜色 / w 起始粗细
const TRACKS = {
  full: [
    { r: 13, a0: 150, len: 250, c: 'gold', w: 2 },
    { r: 19.5, a0: 300, len: 210, c: 'ice', w: 1.8 },
    { r: 26, a0: 40, len: 265, c: 'gold', w: 1.7 },
    { r: 32.5, a0: 205, len: 200, c: 'white', w: 1.55 },
    { r: 39, a0: 112, len: 275, c: 'gold', w: 1.4 },
  ],
  // 小尺寸：只剩三道更粗、更亮的轨迹
  small: [
    { r: 14, a0: 150, len: 250, c: 'gold', w: 5.4 },
    { r: 25.5, a0: 40, len: 215, c: 'white', w: 4.8 },
    { r: 37.5, a0: 215, len: 255, c: 'gold', w: 4.4 },
  ],
  // 16 像素：只剩里外两道粗线，不带星点（缩到那么小，星点只会糊成一团）
  tiny: [
    { r: 19, a0: 40, len: 215, c: 'white', w: 6.5 },
    { r: 34.5, a0: 215, len: 250, c: 'gold', w: 8 },
  ],
};

/** 一道星轨：从头到尾越来越细、越来越淡，头上是一颗发光的星 */
function trail(t, tier, ink) {
  const full = tier === 'full';
  const tiny = tier === 'tiny';
  const n = full ? 26 : 10;
  let d = '';
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const w = t.w * (1 - (full ? 0.35 : tiny ? 0.12 : 0.3) * k);
    // 浅底上太淡的尾巴会看不见，所以淡得慢一些
    const o = full ? 0.95 * Math.pow(1 - k, ink.head ? 1.5 : 1.1) : 1 - 0.5 * k;
    d += `<path d="${arc(50, 50, t.r, t.a0 + t.len * k, t.a0 + (t.len * (i + 1)) / n)}" fill="none" stroke="${ink[t.c]}" stroke-width="${P(w)}" stroke-opacity="${P(o)}"/>`;
  }
  const [hx, hy] = pt(50, 50, t.r, t.a0);
  const head = ink.head ?? ink[t.c];
  const star = tiny
    ? ''
    : `<circle cx="${P(hx)}" cy="${P(hy)}" r="${P(t.w * (full ? 1.9 : 1.5))}" fill="${head}" filter="url(#b${full ? 2 : 1})" opacity="${full ? 0.85 : 0.7}"/>` +
      `<circle cx="${P(hx)}" cy="${P(hy)}" r="${P(t.w * (full ? 0.95 : 0.75))}" fill="${head}"/>`;
  return d + star;
}

/** 星轨图案（不含底） */
function trailsArt(tier, theme) {
  const ink = INK[theme];
  const r = { full: 2.3, small: 4.6, tiny: 4.5 }[tier];
  // 中心那颗星的光晕：16 像素那一版收小一点，免得糊住里面的弧线
  const glow = tier === 'tiny' ? 3.2 : 5.6;
  return (
    `<circle cx="50" cy="50" r="${P(r * glow)}" fill="url(#gG)" opacity="${theme === 'light' ? 0.4 : 0.8}"/>` +
    TRACKS[tier].map((t) => trail(t, tier, ink)).join('') +
    `<circle cx="50" cy="50" r="${r}" fill="${ink.core}"/>`
  );
}

/* ---------- 组装 ---------- */
const DEFS = {
  sky: `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111b38"/><stop offset="1" stop-color="#05070f"/></linearGradient>
    <radialGradient id="nebA" cx="0.8" cy="0.1" r="0.62"><stop offset="0" stop-color="#7c3aed" stop-opacity="0.26"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>
    <radialGradient id="nebB" cx="0.1" cy="0.92" r="0.62"><stop offset="0" stop-color="#0ea5e9" stop-opacity="0.16"/><stop offset="1" stop-color="#0ea5e9" stop-opacity="0"/></radialGradient>
    <radialGradient id="vig" cx="0.5" cy="0.5" r="0.74"><stop offset="0.62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.34"/></radialGradient>`,
  glow: `<radialGradient id="gG"><stop offset="0" stop-color="#fff7d6" stop-opacity="1"/><stop offset="0.32" stop-color="#fcd34d" stop-opacity="0.55"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
    <filter id="b1" x="-120%" y="-120%" width="340%" height="340%"><feGaussianBlur stdDeviation="1"/></filter>
    <filter id="b2" x="-120%" y="-120%" width="340%" height="340%"><feGaussianBlur stdDeviation="2"/></filter>`,
  clip: `<clipPath id="clip"><rect width="100" height="100" rx="22"/></clipPath>`,
};
const svg = (body, defs) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><defs>${defs.map((k) => DEFS[k]).join('')}</defs>${body}</svg>`;

/** 深色底上的星轨。rounded 为 false 时是整块方形：手机桌面图标由系统自己切圆角，不能留透明的角 */
function icon(tier, { rounded = true } = {}) {
  const bg = '<rect width="100" height="100" fill="url(#sky)"/><rect width="100" height="100" fill="url(#nebA)"/><rect width="100" height="100" fill="url(#nebB)"/>';
  const art = `${starfield(53, 30)}<rect width="100" height="100" fill="url(#vig)"/>${trailsArt(tier, 'dark')}`;
  const edge = `<rect x="0.5" y="0.5" width="99" height="99" rx="21.5" fill="none" stroke="#fff" stroke-opacity="0.09"/>`;
  return svg(
    rounded ? `<g clip-path="url(#clip)">${bg}${art}</g>${edge}` : `${bg}${art}`,
    rounded ? ['sky', 'glow', 'clip'] : ['sky', 'glow'],
  );
}
/** 透明底的星轨 */
const mark = (theme) => svg(trailsArt('full', theme), ['glow']);

/* ---------- 输出 ---------- */
const files = {
  [path.join(BRAND, 'lyjy-icon.svg')]: icon('full'),
  [path.join(BRAND, 'lyjy-icon-small.svg')]: icon('small'),
  [path.join(BRAND, 'lyjy-mark.svg')]: mark('dark'),
  [path.join(BRAND, 'lyjy-mark-light.svg')]: mark('light'),
  [path.join(APP, 'icon.svg')]: icon('small'),
};
for (const [file, body] of Object.entries(files)) writeFileSync(file, body);

/** 矢量图转位图：按两倍大小画出来再缩小，边缘更平滑 */
async function png(source, size) {
  const density = (72 * Math.max(size, 100) * 2) / 100;
  return sharp(Buffer.from(source), { density }).resize(size, size).png().toBuffer();
}
/** 把几张位图装进一个 .ico（Windows Vista 以后 ico 里可以直接放 png） */
function ico(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = 6 + frames.length * 16;
  const dir = frames.map(({ size, buf }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = entry[0];
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buf.length;
    return entry;
  });
  return Buffer.concat([header, ...dir, ...frames.map((f) => f.buf)]);
}

const [full, small, tiny, square] = [icon('full'), icon('small'), icon('tiny'), icon('full', { rounded: false })];
const PNGS = [[512, full], [192, full], [128, full], [64, full], [32, small], [16, tiny]];
await Promise.all([
  ...PNGS.map(async ([size, source]) =>
    writeFileSync(path.join(BRAND, `lyjy-icon-${size}.png`), await png(source, size)),
  ),
  writeFileSync(path.join(APP, 'apple-icon.png'), await png(square, 180)),
  writeFileSync(
    path.join(APP, 'favicon.ico'),
    ico([
      { size: 16, buf: await png(tiny, 16) },
      { size: 32, buf: await png(small, 32) },
      { size: 48, buf: await png(small, 48) },
    ]),
  ),
]);

/* ---------- 总览图：左边深底，右边浅底 ---------- */
const W = 1200, H = 640, DARK = '#070a11', LIGHT = '#f4f2ec';
const at = (buf, size, x, yBottom) => ({ input: buf, left: x, top: yBottom - size });
const row = [96, 64, 48, 32, 24, 16];
const rowX = [48, 160, 240, 304, 352, 392];
const rowPng = await Promise.all(row.map((size) => png(size > 64 ? full : size >= 24 ? small : tiny, size)));
const onLight = await Promise.all([64, 32, 16].map(async (size) => [size, await png(size >= 24 ? small : tiny, size)]));
await sharp({ create: { width: W, height: H, channels: 4, background: DARK } })
  .composite([
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="800" y="44" width="352" height="552" rx="32" fill="${LIGHT}"/></svg>`), left: 0, top: 0 },
    at(await png(full, 320), 320, 48, 400),
    at(await png(mark('dark'), 320), 320, 420, 400),
    ...rowPng.map((buf, i) => at(buf, row[i], rowX[i], 560)),
    at(await png(mark('light'), 200), 200, 826, 288),
    at(await png(full, 128), 128, 826, 560),
    ...onLight.map(([size, buf]) => at(buf, size, size === 64 ? 976 : size === 32 ? 1056 : 1104, 560)),
  ])
  .png()
  .toFile(path.join(BRAND, 'lyjy-logo.png'));

console.log(`ok  ${Object.keys(files).length + PNGS.length + 3} 个文件 → public/brand、src/app`);
