import { ANNIVERSARY_DAY, ANNIVERSARY_OPEN_AT, formatDate } from '@/data/anniversaryDates';

export { ANNIVERSARY_DAY };

export type AnniversaryPhase = {
  /** 距纪念日的天数，负数表示已过去 */
  days: number;
  lead: string;
  value: string;
  tail: string;
  /** 数字上方的引导语，按阶段切换 */
  title: string;
  text: string;
};

/**
 * 相对 500 天的三阶段口径，首页胶囊、当天弹窗与筹备页共用。
 * 按上海时区比较，避免服务端 / 客户端时区差异导致 hydration 不一致。
 * 日期只在 data/anniversaryDates.ts 定义一次；传入 now 就按那个时刻算（筹备页用的是服务器时间）。
 */
export function getAnniversaryPhase(now: number = Date.now()): AnniversaryPhase | null {
  try {
    const today = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
    const target = new Date(ANNIVERSARY_OPEN_AT).getTime();
    const current = new Date(`${today}T00:00:00+08:00`).getTime();
    const days = Math.round((target - current) / 86_400_000);

    if (days > 0) {
      return {
        days,
        lead: '距 500 天还有',
        value: String(days),
        tail: '天',
        title: '距离 500 天纪念日还有：',
        text: `${formatDate(ANNIVERSARY_DAY)} 20:00 开放。`,
      };
    }
    if (days === 0) {
      return {
        days,
        lead: '500 天 ·',
        value: '今天',
        tail: '',
        title: '500 天纪念日 · 今天：',
        text: '就是今天，20:00 开放。',
      };
    }
    return {
      days,
      lead: '已陪伴',
      value: String(500 - days),
      tail: '天',
      title: '500 天纪念日已过去：',
      text: '',
    };
  } catch {
    return null;
  }
}
