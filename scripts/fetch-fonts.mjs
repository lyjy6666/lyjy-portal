// 一次性工具：从 Google Fonts 拉取工具箱所需字体的 latin 子集 woff2，落到本地。
// 目的：next/font/google 在构建时请求 Google，Google 偶尔返回无扩展名的
// /l/font?kit=... URL，会触发 Turbopack 的 "queries have exactly one entry"
// 错误（vercel/next.js#99114）。自托管后构建不再依赖 Google。
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36';

const OUT_DIR = path.resolve('src/features/toolbox/skins/fonts');

const fonts = [
  { api: 'Archivo:wght@400;500;600;700', slug: 'archivo' },
  { api: 'Archivo+Black', slug: 'archivo-black' },
  { api: 'Fraunces:wght@400;600;700', slug: 'fraunces' },
  { api: 'Karla:wght@400;500;700', slug: 'karla' },
  { api: 'IBM+Plex+Mono:wght@400;500;600', slug: 'plex-mono' },
  { api: 'IBM+Plex+Sans:wght@400;500;600', slug: 'plex-sans' },
  { api: 'Plus+Jakarta+Sans:wght@400;500;600;700;800', slug: 'jakarta' },
  { api: 'Inter:wght@400;500;600;700', slug: 'inter' },
];

await mkdir(OUT_DIR, { recursive: true });

for (const font of fonts) {
  const cssUrl = `https://fonts.googleapis.com/css2?family=${font.api}&display=swap`;
  const css = await fetch(cssUrl, { headers: { 'User-Agent': UA } }).then((r) => r.text());

  // CSS 形如 /* latin */ @font-face { ... font-weight: 400; ... src: url(...woff2) ... }
  const chunks = css.split(/\/\*\s*([\w-]+)\s*\*\//);
  const picked = new Map();
  for (let i = 1; i < chunks.length; i += 2) {
    const subset = chunks[i];
    const body = chunks[i + 1] ?? '';
    if (subset !== 'latin') continue;
    const url = body.match(/url\((https:\/\/[^)]+\.woff2)\)/)?.[1];
    const weight = body.match(/font-weight:\s*(\d+)/)?.[1];
    if (url && weight) picked.set(weight, url);
  }

  if (picked.size === 0) {
    console.error(`[FAIL] ${font.slug}: no latin woff2 found`);
    process.exitCode = 1;
    continue;
  }

  for (const [weight, url] of picked) {
    const buf = Buffer.from(await fetch(url).then((r) => r.arrayBuffer()));
    if (buf.subarray(0, 4).toString('ascii') !== 'wOF2') {
      console.error(`[FAIL] ${font.slug}-${weight}: not woff2 (${buf.length} bytes)`);
      process.exitCode = 1;
      continue;
    }
    const file = path.join(OUT_DIR, `${font.slug}-${weight}.woff2`);
    await writeFile(file, buf);
    console.log(`[OK] ${path.basename(file)}  ${buf.length} bytes`);
  }
}
