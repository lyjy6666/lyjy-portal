import localFont from 'next/font/local';

/**
 * 工具箱用到的展示字体（本地自托管）。
 *
 * 为什么不用 next/font/google：Google 偶尔会返回无扩展名的
 * /l/font?kit=... URL，Turbopack 解析时会报
 * "next/font/google queries have exactly one entry"（vercel/next.js#99114），
 * 构建随机失败。把 woff2 放进仓库后，构建完全不依赖 Google。
 *
 * 说明：界面文案是中文，而这些是 Latin 字体，汉字会走系统 CJK 回退
 * （加载中文字体要 5~15MB，不划算）。所以中文的差异化靠**字重 / 字号 /
 * 字距 / 行高**体现；Latin 与数字（文件大小、百分比、时间戳）会真正吃到
 * 这里的字体 —— 转换工具里数字很密集，所以观感差异依然明显。
 *
 * 各字体只取 latin 子集；可变字体一个文件覆盖多档字重，IBM Plex Mono
 * 是静态字体、每档一个文件。文件来源 fonts.googleapis.com，均为 OFL 开源字体。
 */

export const archivo = localFont({
  src: './fonts/archivo.woff2',
  weight: '100 900',
  variable: '--font-archivo',
  display: 'swap',
});

export const archivoBlack = localFont({
  src: './fonts/archivo-black-400.woff2',
  weight: '400',
  variable: '--font-archivo-black',
  display: 'swap',
});

export const fraunces = localFont({
  src: './fonts/fraunces.woff2',
  weight: '100 900',
  variable: '--font-fraunces',
  display: 'swap',
});

export const karla = localFont({
  src: './fonts/karla.woff2',
  weight: '200 800',
  variable: '--font-karla',
  display: 'swap',
});

export const plexMono = localFont({
  src: [
    { path: './fonts/plex-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/plex-mono-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/plex-mono-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const plexSans = localFont({
  src: './fonts/plex-sans.woff2',
  weight: '100 700',
  variable: '--font-plex-sans',
  display: 'swap',
});

export const jakarta = localFont({
  src: './fonts/jakarta.woff2',
  weight: '200 800',
  variable: '--font-jakarta',
  display: 'swap',
});

export const inter = localFont({
  src: './fonts/inter.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
});

/** 把这些 class 挂到应用根节点，字体变量才会生效 */
export const fontClassNames = [
  archivo.variable,
  archivoBlack.variable,
  fraunces.variable,
  karla.variable,
  plexMono.variable,
  plexSans.variable,
  jakarta.variable,
  inter.variable,
].join(' ');
