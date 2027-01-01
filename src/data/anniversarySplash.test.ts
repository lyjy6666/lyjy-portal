import { describe, expect, it } from 'vitest';
import { ANNIVERSARY_OPEN_AT } from './anniversaryDates';
import {
  ANNIVERSARY_PATH,
  SPLASH_LATER_KEY,
  SPLASH_NEVER_KEY,
  isAnniversaryPath,
  isSplashWindow,
  memoryAfterLeave,
  readFlag,
  shouldShowSplash,
  writeFlag,
} from './anniversarySplash';

const OPEN = new Date(ANNIVERSARY_OPEN_AT).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** 纪念日当天的 23:59（北京时间），再过一分钟就是第二天 */
const LAST_MINUTE = Date.parse('2026-12-18T15:59:00Z');
/** 第二天的零点（北京时间） */
const NEXT_MIDNIGHT = Date.parse('2026-12-18T16:00:00Z');

/** 没有任何倾向的访客：在首页，什么都没点过 */
const visitor = { path: '/', never: false, later: false };

describe('500 天邀请弹窗', () => {
  it('开放时刻定在纪念日当天', () => {
    expect(isSplashWindow(OPEN)).toBe(true);
  });

  it('正式环境：开放之前不弹，开放之后弹', () => {
    expect(shouldShowSplash({ ...visitor, now: OPEN - MINUTE })).toBe(false);
    expect(shouldShowSplash({ ...visitor, now: OPEN })).toBe(true);
  });

  it('从开放时刻一直弹到 12 月 24 日结束，圣诞节让位给圣诞树', () => {
    const christmas = Date.parse('2026-12-24T16:00:00Z'); // 25 号零点（北京时间）
    expect(shouldShowSplash({ ...visitor, now: OPEN + 3 * 24 * HOUR })).toBe(true); // 21 号
    expect(isSplashWindow(christmas - MINUTE)).toBe(true); // 24 号 23:59
    expect(isSplashWindow(christmas)).toBe(false); // 25 号零点
    expect(shouldShowSplash({ ...visitor, now: christmas })).toBe(false);
    expect(shouldShowSplash({ ...visitor, now: christmas }, true)).toBe(false);
    expect(shouldShowSplash({ ...visitor, now: OPEN + 5 * 24 * HOUR })).toBe(true); // 23 号
  });

  it('点过「不再弹出」就永远不弹，模拟模式也一样', () => {
    expect(shouldShowSplash({ ...visitor, now: OPEN, never: true })).toBe(false);
    expect(shouldShowSplash({ ...visitor, now: OPEN, never: true }, true)).toBe(false);
  });

  it('「稍后再说」只管这一次浏览：正式环境不再弹，模拟模式照弹', () => {
    expect(shouldShowSplash({ ...visitor, now: OPEN, later: true })).toBe(false);
    expect(shouldShowSplash({ ...visitor, now: OPEN, later: true }, true)).toBe(true);
  });

  it('人已经在纪念日页面里就不弹，模拟模式也一样', () => {
    for (const path of [ANNIVERSARY_PATH, '/anniversary/', '/anniversary/machine', '/anniversary/capsule']) {
      expect(shouldShowSplash({ ...visitor, path, now: OPEN })).toBe(false);
      expect(shouldShowSplash({ ...visitor, path, now: OPEN }, true)).toBe(false);
    }
  });

  it('只有纪念日自己的路径才算「在里面」', () => {
    expect(isAnniversaryPath('/anniversary')).toBe(true);
    expect(isAnniversaryPath('/anniversary/machine')).toBe(true);
    expect(isAnniversaryPath('/')).toBe(false);
    expect(isAnniversaryPath('/anniversary-photos')).toBe(false);
  });

  it('模拟模式：不看时段和「稍后再说」，每次进页面都弹', () => {
    expect(shouldShowSplash({ ...visitor, now: OPEN - 30 * HOUR }, true)).toBe(true);
    expect(shouldShowSplash({ ...visitor, now: 0 }, true)).toBe(true);
  });

  it('模拟模式下，「稍后再说」不耽误下次再弹', () => {
    expect(shouldShowSplash({ ...visitor, now: 0, later: true }, true)).toBe(true);
  });

  it('两个开关的键名各记各的', () => {
    expect(SPLASH_NEVER_KEY).toBe('lyjy_500_20261218_never');
    expect(SPLASH_LATER_KEY).toBe('lyjy_500_20261218_later');
  });
});

describe('关窗之后记住什么', () => {
  const reasons = ['enter', 'later', 'close'] as const;

  it('正式环境：进到纪念日页面里，以后就不再邀请', () => {
    expect(memoryAfterLeave('enter', false)).toBe('never');
  });

  it('正式环境：「稍后再说」、点遮罩、按 Esc 都只管这一次', () => {
    expect(memoryAfterLeave('later', false)).toBe('later');
    expect(memoryAfterLeave('close', false)).toBe('later');
  });

  it('勾了「不再弹出」，不管怎么关、在哪种模式下，都是永远不再弹', () => {
    for (const reason of reasons) {
      expect(memoryAfterLeave(reason, true)).toBe('never');
      expect(memoryAfterLeave(reason, true, true)).toBe('never');
    }
  });

  it('模拟模式：没勾的话什么都不记，下次进页面照弹', () => {
    for (const reason of reasons) {
      expect(memoryAfterLeave(reason, false, true)).toBe('none');
    }
  });

  it('误触遮罩不会把邀请弄丢：那只算「稍后再说」', () => {
    expect(memoryAfterLeave('close', false)).not.toBe('never');
  });
});

describe('开关的读写', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
      map,
    };
  };

  it('写进去的读得回来，关掉就读不到', () => {
    const store = memory();
    writeFlag(store, SPLASH_NEVER_KEY, true);
    expect(readFlag(store, SPLASH_NEVER_KEY)).toBe(true);
    writeFlag(store, SPLASH_NEVER_KEY, false);
    expect(readFlag(store, SPLASH_NEVER_KEY)).toBe(false);
  });

  it('没有存储（隐私模式）时当作没开', () => {
    expect(readFlag(null, SPLASH_NEVER_KEY)).toBe(false);
    expect(readFlag(undefined, SPLASH_NEVER_KEY)).toBe(false);
    expect(() => writeFlag(null, SPLASH_NEVER_KEY, true)).not.toThrow();
  });

  it('存储自己报错时也不往外抛', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readFlag(broken, SPLASH_LATER_KEY)).toBe(false);
    expect(() => writeFlag(broken, SPLASH_LATER_KEY, true)).not.toThrow();
  });

  it('只有明确记成 1 才算开', () => {
    const store = memory();
    store.setItem(SPLASH_LATER_KEY, 'yes');
    expect(readFlag(store, SPLASH_LATER_KEY)).toBe(false);
  });
});
