import localFont from 'next/font/local';

/**
 * 产品下载页用到的字体（本地自托管）。
 *
 * 不用 next/font/google：Google 偶尔返回无扩展名的 /l/font?kit=... URL，
 * Turbopack 构建会报 "next/font/google queries have exactly one entry"
 * （vercel/next.js#99114），随机失败。字体文件与工具箱共用同一批 woff2。
 *
 * 只加载这 3 个（工具箱那边有 8 个，不要为了下载页把整套拉过来）：
 *   Archivo  —— glass / dusk / aurora 主题的标题与正文
 *   Fraunces —— organic 主题的衬线标题
 *   Karla    —— organic 主题的正文
 *
 * 中文走系统 CJK 回退（加载中文字体要 5~15MB，不划算）。
 */
export const archivo = localFont({
  src: '../../features/toolbox/skins/fonts/archivo.woff2',
  weight: '100 900',
  variable: '--font-archivo',
  display: 'swap',
});

export const fraunces = localFont({
  src: '../../features/toolbox/skins/fonts/fraunces.woff2',
  weight: '100 900',
  variable: '--font-fraunces',
  display: 'swap',
});

export const karla = localFont({
  src: '../../features/toolbox/skins/fonts/karla.woff2',
  weight: '200 800',
  variable: '--font-karla',
  display: 'swap',
});

export const productFontVars = [archivo.variable, fraunces.variable, karla.variable].join(' ');
