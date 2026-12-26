/**
 * 500 天纪念日 · 全站邀请弹窗的规则
 *
 * 什么时候弹、什么时候不再弹，只由这里决定；界面在 components/home/AnniversarySplash.tsx。
 */
import {
  ANNIVERSARY_DAY,
  ANNIVERSARY_OPEN_AT,
  SPLASH_END_DAY,
  shanghaiDate,
} from './anniversaryDates';

/** 纪念日的页面都在这个路径下：人已经在里面了，就不必再邀请 */
export const ANNIVERSARY_PATH = '/anniversary';

export type SplashFacts = {
  /** 此刻（毫秒）。正式环境传服务器的时间：访客改自己设备的时钟，不会提前看到 */
  now: number;
  /** 当前页面的路径 */
  path: string;
  /** 这位访客点过「不再弹出」 */
  never: boolean;
  /** 这一次浏览里点过「稍后再说」 */
  later: boolean;
};

/** 是不是纪念日自己的页面 */
export function isAnniversaryPath(path: string): boolean {
  return path === ANNIVERSARY_PATH || path.startsWith(`${ANNIVERSARY_PATH}/`);
}

/** 可以弹的时段：从纪念日的开放时刻起，一直到 SPLASH_END_DAY 当天结束 */
export function isSplashWindow(now: number): boolean {
  return (
    now >= new Date(ANNIVERSARY_OPEN_AT).getTime() &&
    shanghaiDate(now) <= SPLASH_END_DAY
  );
}

/**
 * 该不该弹。
 *
 * 模拟模式是给站主预演用的：不受时段和「稍后再说」的限制，每次进页面都弹，
 * 好反复看效果；但「不再弹出」和「人已经在纪念日页面里」这两条照样算数。
 */
export function shouldShowSplash(
  facts: SplashFacts,
  simulate = false,
): boolean {
  if (facts.never) return false;
  if (isAnniversaryPath(facts.path)) return false;
  // 圣诞节当天全站让位给圣诞树，预演模式也不再弹
  if (shanghaiDate(facts.now) > SPLASH_END_DAY) return false;
  if (simulate) return true;
  if (facts.later) return false;
  return isSplashWindow(facts.now);
}

/** 窗口是怎么关的 */
export type SplashLeave = 'enter' | 'later' | 'close';

/** 关窗之后要记住什么 */
export type SplashMemory = 'never' | 'later' | 'none';

/**
 * 关窗之后要记住什么：
 * - never：以后都不再弹。勾了「不再弹出」，或者已经进到纪念日页面里（进去了就不用再邀请）
 * - later：这一次浏览不再弹，下次再来还会问（「稍后再说」、点遮罩、按 Esc、点叉）
 * - none：什么都不记。模拟模式下站主要反复看，只有勾了「不再弹出」才真的停下来
 */
export function memoryAfterLeave(
  reason: SplashLeave,
  never: boolean,
  simulate = false,
): SplashMemory {
  if (never || (!simulate && reason === 'enter')) return 'never';
  return simulate ? 'none' : 'later';
}

/* ---------- 记住访客的选择 ---------- */

const stamp = ANNIVERSARY_DAY.replaceAll('-', '');
/** 「不再弹出」：一直记住。日期换了（下一年的纪念日），键名跟着换，自然重新开始 */
export const SPLASH_NEVER_KEY = `lyjy_500_${stamp}_never`;
/** 「稍后再说」：只管这一次浏览，关掉标签页就失效 */
export const SPLASH_LATER_KEY = `lyjy_500_${stamp}_later`;

type FlagReader = Pick<Storage, 'getItem'>;
type FlagWriter = Pick<Storage, 'setItem' | 'removeItem'>;

/** 读一个开关。存储不可用（隐私模式之类）时当作没开 */
export function readFlag(
  store: FlagReader | null | undefined,
  key: string,
): boolean {
  try {
    return store?.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** 写一个开关。存储不可用时就算了，不影响关窗 */
export function writeFlag(
  store: FlagWriter | null | undefined,
  key: string,
  on: boolean,
): void {
  try {
    if (on) store?.setItem(key, '1');
    else store?.removeItem(key);
  } catch {
    // 存不了也不该拦着用户关窗
  }
}
