import { describe, expect, it } from 'vitest';
import { currentLineIndex, formatClock, lrcFromPairs, mergeTranslation, parseLrc, ymdFromMs } from './lrc';

const SAMPLE = [
  '[ti:晴天]',
  '[ar:周杰伦]',
  '[00:00.00]晴天 - 周杰伦',
  '[00:26.10]故事的小黄花',
  '[00:31.5]从出生那年就飘着',
  '[01:05][01:35]重复的一句',
  '没有时间的文字',
  '',
].join('\n');

describe('parseLrc', () => {
  it('只留带时间的行，元信息和无时间的文字都不算', () => {
    const lines = parseLrc(SAMPLE);
    expect(lines.map((line) => line.text)).toEqual(['晴天 - 周杰伦', '故事的小黄花', '从出生那年就飘着', '重复的一句', '重复的一句']);
  });

  it('一位、两位、三位小数都按毫秒算', () => {
    const lines = parseLrc(SAMPLE);
    expect(lines[0].time).toBe(0);
    expect(lines[1].time).toBeCloseTo(26.1);
    expect(lines[2].time).toBeCloseTo(31.5);
  });

  it('一行多个时间标签拆成多句', () => {
    const lines = parseLrc(SAMPLE);
    expect(lines[3].time).toBe(65);
    expect(lines[4].time).toBe(95);
  });

  it('乱序的行会按时间排好', () => {
    const lines = parseLrc('[00:20]后\n[00:05]前\n[00:10]中');
    expect(lines.map((line) => line.text)).toEqual(['前', '中', '后']);
  });

  it('空值给空数组', () => {
    expect(parseLrc('')).toEqual([]);
    expect(parseLrc(null)).toEqual([]);
    expect(parseLrc(undefined)).toEqual([]);
  });
});

describe('mergeTranslation', () => {
  it('时间对得上的句子放进 sub', () => {
    const lines = parseLrc('[00:01.00]hello\n[00:05.00]world');
    const merged = mergeTranslation(lines, '[00:01.10]你好\n[00:05.00]世界');
    expect(merged.map((line) => line.sub)).toEqual(['你好', '世界']);
  });

  it('差太多就不硬配', () => {
    const lines = parseLrc('[00:01.00]hello');
    const merged = mergeTranslation(lines, '[00:02.00]你好');
    expect(merged[0].sub).toBeUndefined();
  });

  it('没有翻译就原样返回', () => {
    const lines = parseLrc('[00:01.00]hello');
    expect(mergeTranslation(lines, '')).toBe(lines);
    expect(mergeTranslation(lines, undefined)).toBe(lines);
  });
});

describe('lrcFromPairs', () => {
  it('拼出来还能解析回去', () => {
    const lrc = lrcFromPairs([{ time: 0, text: '晴天' }, { time: 26.1, text: '故事的小黄花' }]);
    const lines = parseLrc(lrc);
    expect(lines.map((line) => line.text)).toEqual(['晴天', '故事的小黄花']);
    expect(lines[1].time).toBeCloseTo(26.1);
  });

  it('时间是 NaN 或负数的丢掉', () => {
    expect(lrcFromPairs([{ time: Number.NaN, text: 'x' }, { time: -1, text: 'y' }, { time: 3, text: 'z' }])).toBe('[00:03.00]z');
  });
});

describe('currentLineIndex / formatClock', () => {
  const lines = parseLrc('[00:01]一\n[00:05]二\n[00:09]三');

  it('放到哪一句了', () => {
    expect(currentLineIndex(lines, 0)).toBe(-1);
    expect(currentLineIndex(lines, 1)).toBe(0);
    expect(currentLineIndex(lines, 4.99)).toBe(0);
    expect(currentLineIndex(lines, 9)).toBe(2);
    expect(currentLineIndex([], 3)).toBe(-1);
  });

  it('时间显示', () => {
    expect(formatClock(269)).toBe('4:29');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(-3)).toBe('0:00');
  });

  it('毫秒时间戳换日期：平台给的是北京时间，就按北京时间算', () => {
    // 北京时间 7 月 1 日 20:00（UTC 是中午）
    expect(ymdFromMs(Date.parse('2026-07-01T12:00:00.000Z'))).toBe('2026-07-01');
    // 北京时间 7 月 2 日早上 6 点，UTC 还是 7 月 1 日：要算 7 月 2 日
    expect(ymdFromMs(Date.parse('2026-07-01T22:00:00.000Z'))).toBe('2026-07-02');
    expect(ymdFromMs(undefined)).toBeUndefined();
    expect(ymdFromMs(0)).toBeUndefined();
    expect(ymdFromMs(Number.NaN)).toBeUndefined();
  });
});
