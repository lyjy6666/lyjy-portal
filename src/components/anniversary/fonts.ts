import localFont from 'next/font/local';

/**
 * 纪念日页面用到的两款 Latin 字体（本地自托管，不依赖任何外部 CDN）。
 * 字体文件和产品下载页、工具箱共用同一批 woff2，只是各自起变量名。
 * 中文标题走 @fontsource-variable/noto-serif-sc（在 Shell.tsx 里引入），
 * 中文正文走系统字体，保证清晰。
 */

/** 数字与英文标题用的衬线体 */
export const fraunces = localFont({
  src: '../../features/toolbox/skins/fonts/fraunces.woff2',
  weight: '100 900',
  variable: '--an-fraunces',
  display: 'swap',
});

/** 日期、标签用的等宽体 */
export const plexMono = localFont({
  src: [
    { path: '../../features/toolbox/skins/fonts/plex-mono-400.woff2', weight: '400' },
    { path: '../../features/toolbox/skins/fonts/plex-mono-500.woff2', weight: '500' },
  ],
  variable: '--an-plex-mono',
  display: 'swap',
});

export const anniversaryFontVars = [fraunces.variable, plexMono.variable].join(' ');
