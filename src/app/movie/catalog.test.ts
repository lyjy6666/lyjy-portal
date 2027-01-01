import { describe, expect, it } from 'vitest';
import { episodeIndex, matchFilm, parseEpisodes, updateHistory } from './catalog';

describe('影片与剧集匹配', () => {
  it('忽略第一组分享页，保留媒体链接中的参数和美元符号', () => {
    const episodes = parseEpisodes({
      vod_play_from: 'share$$$m3u8',
      vod_play_url: '正片$https://example.test/share/1$$$正片$https://example.test/1.m3u8?a=x$y#坏条目$bad',
    });
    expect(episodes).toEqual([{ name: '正片', url: 'https://example.test/1.m3u8?a=x$y' }]);
  });

  it('同名重拍、续集和年份不明的多条结果不会被当作正片', () => {
    const source = { vod_name: '春 天', vod_year: '2026', vod_id: 1 };
    const sequel = { vod_name: '春天2', vod_id: 1 };
    const remake = { vod_name: '春天', vod_year: '2001', vod_id: 2 };
    const film = { vod_name: '春天 AI', vod_year: '2026', vod_id: 3 };
    expect(matchFilm(source, [sequel, remake])).toBeUndefined();
    expect(matchFilm(source, [sequel, remake, film])).toBe(film);
    expect(matchFilm({ ...source, vod_year: '' }, [remake, film])).toBeUndefined();
  });

  it('按集名而非数组位置续播，缺集时不跳到其他集', () => {
    const episodes = ['EP02', '01'].map(name => ({ name, url: name }));
    const target = { epIndex: 1, epName: '第2集', seconds: 42 };
    expect(episodeIndex(episodes, target)).toBe(0);
    expect(episodeIndex(episodes.slice(1), { ...target, single: true })).toBe(-1);
    expect(episodeIndex(episodes, { ...target, epName: '' })).toBe(1);
    expect(episodeIndex([{ name: 'HD', url: 'a' }], { ...target, epName: '正片', single: true })).toBe(0);
  });

  it('同一编号在不同站独立保存，旧历史只迁移片名一致的记录', () => {
    const a = { vodId: 5, name: '旧片', seconds: 42 };
    const b = { vodId: 5, name: '另一片', collectorUrl: 'https://b.test/' };
    const first = updateHistory([], a);
    const both = updateHistory(first, b);
    expect(both.map(x => x.seconds)).toEqual([0, 42]);
    const migrated = updateHistory(both, { vodId: 5, name: '旧片', collectorUrl: 'https://a.test/' });
    expect(migrated.map(x => x.seconds)).toEqual([42, 0]);
  });
});
