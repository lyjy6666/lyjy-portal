/**
 * 免费音乐的两套皮肤。
 *
 * 天光：澄澈玻璃的浅色（和登录页、个人主页同一套）。
 * 曜石：曜石深黑做底，银月冷白做文字和唱片，电光紫罗兰只用来点「正在播放」的声波和强调。
 *
 * 选哪套记在浏览器的 localStorage 里。页面刚打开时由 page.tsx 里的一小段脚本先把它写到 <html> 上，
 * 样式跟着 <html data-music-skin> 走，所以不会先闪一下另一套。
 *
 * 没选过的人：电脑上默认天光，手机上默认曜石（屏幕小，浅色那套在手机上发灰、层次不清）。
 * 这条规则在下面的启动脚本和 defaultSkin() 里各写了一遍，两边必须一致。
 */
import { PHONE_RULE } from './phone';

export const SKINS = ['clear', 'obsidian'] as const;

export type MusicSkin = (typeof SKINS)[number];

export const SKIN_LABELS: Record<MusicSkin, string> = {
  clear: '天光',
  obsidian: '曜石',
};

export const SKIN_STORAGE_KEY = 'lyjy_music_skin';

export function isMusicSkin(value: unknown): value is MusicSkin {
  return typeof value === 'string' && (SKINS as readonly string[]).includes(value);
}

/** 没选过皮肤的人用哪套 */
export function defaultSkin(): MusicSkin {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'clear';
  return window.matchMedia(PHONE_RULE).matches ? 'obsidian' : 'clear';
}

/** 页面刚打开时先跑：把该用的皮肤写到 <html> 上（选过就用选的，没选过按是不是手机定），并同步浏览器的滚动条配色 */
export const SKIN_BOOT = `try{var s=localStorage.getItem(${JSON.stringify(SKIN_STORAGE_KEY)});var o=s?s==='obsidian':window.matchMedia(${JSON.stringify(PHONE_RULE)}).matches;document.documentElement.dataset.musicSkin=o?'obsidian':'clear';document.documentElement.style.colorScheme=o?'dark':'light'}catch(e){}`;

/** 页面里切皮肤之后要做的三件事：记住、写到 <html> 上、同步滚动条配色 */
export function applySkin(skin: MusicSkin): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.musicSkin = skin;
  document.documentElement.style.colorScheme = skin === 'obsidian' ? 'dark' : 'light';
  try {
    window.localStorage.setItem(SKIN_STORAGE_KEY, skin);
  } catch {
    /* 存不下：<html> 上已经写了，这次会话里还是对的 */
  }
}

export function readSkin(): MusicSkin {
  try {
    const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(SKIN_STORAGE_KEY);
    return isMusicSkin(stored) ? stored : defaultSkin();
  } catch {
    return 'clear';
  }
}
