/**
 * 全屏（手机上用）：浏览器规定全屏必须由用户点一下才能进，所以页面一进来先问一句，点了「全屏打开」那一下才真正全屏。
 * iPhone 的 Safari 不让网页全屏（只让视频全屏），这种浏览器里 supported() 是 false，就不问了。
 */

/** 上次点「暂不用」的时间。一个星期之内不再问 */
export const FULLSCREEN_LATER_KEY = 'lyjy_music_fs_later';
const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

type FullscreenDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };

export function fullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement;
  return Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
}

export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/** 进全屏。navigationUI: 'hide' 是请浏览器把自己的地址栏和按钮收起来 */
export async function enterFullscreen(): Promise<boolean> {
  const root = document.documentElement as FullscreenElement;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else root.webkitRequestFullscreen?.();
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  try {
    if (doc.exitFullscreen && doc.fullscreenElement) await doc.exitFullscreen();
    else doc.webkitExitFullscreen?.();
  } catch {
    /* 浏览器不让退（一般不会）：用户按返回键也能退 */
  }
}

export function onFullscreenChange(callback: () => void): () => void {
  document.addEventListener('fullscreenchange', callback);
  document.addEventListener('webkitfullscreenchange', callback);
  return () => {
    document.removeEventListener('fullscreenchange', callback);
    document.removeEventListener('webkitfullscreenchange', callback);
  };
}

function readLater(): number {
  try {
    return Number(window.localStorage.getItem(FULLSCREEN_LATER_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/** 现在该不该问「要不要全屏」 */
export function shouldAskFullscreen(): boolean {
  if (!fullscreenSupported() || isFullscreen()) return false;
  return Date.now() - readLater() >= ASK_AGAIN_MS;
}

/** 用户点了「暂不用」：记下来，一个星期之内不再问 */
export function rememberFullscreenLater(): void {
  try {
    window.localStorage.setItem(FULLSCREEN_LATER_KEY, String(Date.now()));
  } catch {
    /* 存不下就算了：下次进来再问一次 */
  }
}
