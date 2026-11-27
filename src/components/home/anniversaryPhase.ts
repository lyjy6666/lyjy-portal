export const ANNIVERSARY_DAY = '2026-12-18';

export type AnniversaryPhase = {
  /** 距纪念日的天数，负数表示已过去 */
  days: number;
  lead: string;
  value: string;
  tail: string;
  /** 页面文案，按阶段切换 */
  title: string;
  text: string;
};

/**
 * 相对 500 天（2026-12-18）的三阶段口径，首页胶囊与纪念日页共用。
 * 用上海时区按天比较，避免服务端 / 客户端时区差异导致 hydration 不一致。
 */
export function getAnniversaryPhase(): AnniversaryPhase | null {
  try {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
    const target = new Date(`${ANNIVERSARY_DAY}T00:00:00+08:00`).getTime();
    const current = new Date(`${today}T00:00:00+08:00`).getTime();
    const days = Math.round((target - current) / 86_400_000);

    if (days > 0) {
      return {
        days,
        lead: '距 500 天还有',
        value: String(days),
        tail: '天',
        title: '为什么你会找到这里。',
        text: '此处正在筹备 500 天纪念日，过几天再来吧。',
      };
    }
    if (days === 0) {
      return {
        days,
        lead: '500 天 ·',
        value: '今天',
        tail: '',
        title: '500 天，到了。',
        text: '就是今天。那颗埋了很久的胶囊，和这一路留下的存档，都在这里。',
      };
    }
    return {
      days,
      lead: '已陪伴',
      value: String(500 - days),
      tail: '天',
      title: '已经一起走过 500 天。',
      text: '纪念日正式开放，往下的星图、时光机和时间胶囊都可以慢慢看了。',
    };
  } catch {
    return null;
  }
}
