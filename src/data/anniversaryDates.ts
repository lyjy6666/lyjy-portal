/**
 * 500 天纪念日 · 日期
 *
 * 全站唯一的日期定义。首页倒计时、当天弹窗、纪念页、时间胶囊都从这里取，
 * 改日期只改这一个文件。
 */

/** 建站第一天 */
export const SITE_START = '2025-08-04';
/** 500 天纪念日（日期，用于展示） */
export const ANNIVERSARY_DAY = '2026-12-18';
/** 500 天纪念日开放时刻：2026-12-18 20:00（北京时间）。倒计时按这一刻走 */
export const ANNIVERSARY_OPEN_AT = '2026-12-18T20:00:00+08:00';
/** 全站邀请弹窗弹到哪一天为止（含当天）；圣诞节让位给圣诞树 */
export const SPLASH_END_DAY = '2026-12-24';
/** 多站合并为统一门户（V4.0） */
export const MERGE_DAY = '2026-06-29';
/** 时间胶囊开封日：建站两周年 */
export const CAPSULE_UNLOCK_DAY = '2027-08-04';

const TZ = '+08:00';
const DAY_MS = 86_400_000;
const START_MS = new Date(`${SITE_START}T00:00:00${TZ}`).getTime();

/** 距建站第几天的偏移（按东八区的日期算，不掺时刻）。支持 YYYY-MM，按当月 1 日算 */
export function dayOffset(date: string): number {
  const full = date.length === 7 ? `${date}-01` : date;
  return Math.round((new Date(`${full}T00:00:00${TZ}`).getTime() - START_MS) / DAY_MS);
}

/** 2025-08-04 → 2025.08.04；年份单独出现时原样返回 */
export function formatDate(date: string): string {
  return date.length <= 4 ? date : date.replaceAll('-', '.');
}

/** 某一刻在上海时区是哪一天：YYYY-MM-DD */
export function shanghaiDate(now: number = Date.now()): string {
  return new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
}

/**
 * 纪念日的开放时刻（12-18 20:00，北京时间）到了没有。
 * 只拿服务器的时间来算：访客把自己设备的时间往前拨，不会提前进得来。
 * 注意：这个函数只服务于倒计时口径；页面是否开放见 anniversary.ts 的 isAnniversaryOpen（只看显式开关）。
 */
export function hasAnniversaryStarted(now: number = Date.now()): boolean {
  return now >= new Date(ANNIVERSARY_OPEN_AT).getTime();
}

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 一到十九的中文数字，再大就直接用阿拉伯数字 */
export function cnNumber(n: number): string {
  if (n < 10) return CN_DIGITS[n] ?? String(n);
  if (n === 10) return '十';
  if (n < 20) return `十${CN_DIGITS[n - 10]}`;
  return String(n);
}
