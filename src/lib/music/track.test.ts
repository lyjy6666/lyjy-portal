import { describe, expect, it } from 'vitest';
import { artistKey, isSameSong, mergeResults, pickMatch, preferredSource, titleKey, titleLoose, trackKey } from './track';
import type { TrackRef } from './types';

const track = (source: TrackRef['source'], id: string, title: string, artist: string, extra: Partial<TrackRef> = {}): TrackRef => ({
  source,
  id,
  title,
  artist,
  ...extra,
});

describe('normalize', () => {
  it('歌名：标点和空白不算，（Live）这种括号在 key 里算、在 loose 里不算', () => {
    expect(titleKey('Hello, World!')).toBe(titleKey('hello world'));
    expect(titleKey('晴天 (Live)')).not.toBe(titleKey('晴天'));
    expect(titleLoose('晴天 (Live)')).toBe(titleLoose('晴天【现场版】'));
    expect(titleLoose('Ｆｕｌｌ　Ｗｉｄｔｈ')).toBe(titleLoose('full width'));
  });

  it('歌手只认第一位', () => {
    expect(artistKey('周杰伦/费玉清')).toBe(artistKey('周杰伦'));
    expect(artistKey('周杰伦 feat. 费玉清')).toBe(artistKey('周杰伦'));
    expect(artistKey('A、B')).toBe('a');
  });

  it('trackKey', () => {
    expect(trackKey(track('kuwo', '228908', 'x', 'y'))).toBe('kuwo:228908');
  });
});

describe('isSameSong', () => {
  const want = { title: '晴天', artist: '周杰伦', duration: 269 };

  it('歌名歌手一样就是同一首，时长差一点没关系', () => {
    expect(isSameSong(want, { title: '晴天', artist: '周杰伦', duration: 271 })).toBe(true);
    expect(isSameSong(want, { title: '晴天', artist: '周杰伦 / 杨瑞代', duration: 269 })).toBe(true);
  });

  it('别的歌手的翻唱不算', () => {
    expect(isSameSong(want, { title: '晴天', artist: '蓝心羽', duration: 176 })).toBe(false);
  });

  it('括号里的东西可以不一样，但时长差太多就不算', () => {
    expect(isSameSong(want, { title: '晴天 (Live)', artist: '周杰伦', duration: 269 })).toBe(true);
    expect(isSameSong(want, { title: '晴天 (Live)', artist: '周杰伦', duration: 200 })).toBe(false);
  });

  it('歌名不一样不算', () => {
    expect(isSameSong(want, { title: '晴天娃娃', artist: '周杰伦' })).toBe(false);
  });
});

describe('pickMatch', () => {
  it('在几个像的里面挑时长最接近的', () => {
    const list = [
      track('migu', '1', '晴天 (Live)', '周杰伦', { duration: 249 }),
      track('migu', '2', '晴天', '周杰伦', { duration: 268 }),
      track('migu', '3', '晴天', '蓝心羽', { duration: 176 }),
    ];
    expect(pickMatch(list, { title: '晴天', artist: '周杰伦', duration: 269 })?.id).toBe('2');
    expect(pickMatch(list, { title: '夜曲', artist: '周杰伦' })).toBeNull();
    expect(pickMatch([], { title: '夜曲', artist: '周杰伦' })).toBeNull();
  });
});

describe('mergeResults', () => {
  const kuwoList = [
    track('kuwo', '228908', '晴天', '周杰伦', { duration: 269, album: '叶惠美' }),
    track('kuwo', '51685512', '晴天 (KTV版伴奏)', '周杰伦'),
  ];
  const qqList = [
    track('qq', '0039MnYb0qxYhV', '晴天', '周杰伦', { duration: 269, cover: 'https://y.gtimg.cn/a.jpg' }),
    track('qq', 'x1', '晴天', '蓝心羽', { duration: 176 }),
  ];

  it('同一首歌合成一条，各平台的坐标都带着', () => {
    const items = mergeResults({ kuwo: kuwoList, qq: qqList });
    const sunny = items.find((item) => item.key === `${titleKey('晴天')}|${artistKey('周杰伦')}`);
    expect(sunny).toBeDefined();
    // 伴奏版括号里的字算数，是单独的一条
    expect(items.find((item) => item.key === `${titleKey('晴天 (KTV版伴奏)')}|${artistKey('周杰伦')}`)?.sources).toEqual({ kuwo: kuwoList[1] });
    expect(Object.keys(sunny?.sources ?? {}).sort()).toEqual(['kuwo', 'qq']);
    // 封面哪个平台有就用哪个；文字信息跟着最先会放的平台走
    expect(sunny?.cover).toBe('https://y.gtimg.cn/a.jpg');
    expect(sunny?.album).toBe('叶惠美');
    expect(sunny?.duration).toBe(269);
  });

  it('两个平台都排第一的，比只有一个平台排第五的靠前', () => {
    const items = mergeResults({
      kuwo: [track('kuwo', 'a', '甲', '某人'), track('kuwo', 'b', '乙', '某人')],
      qq: [track('qq', 'c', '甲', '某人')],
      migu: [track('migu', 'd', '丙', '某人'), track('migu', 'e', '丁', '某人'), track('migu', 'f', '乙', '某人')],
    });
    expect(items[0].title).toBe('甲');
    expect(items.map((item) => item.title)).toEqual(['甲', '乙', '丙', '丁']);
  });

  it('没有结果也给空数组', () => {
    expect(mergeResults({})).toEqual([]);
  });
});

describe('preferredSource', () => {
  it('按酷我 → 咪咕 → 网易 → QQ → 酷狗的顺序找', () => {
    expect(preferredSource({ qq: track('qq', '1', 'a', 'b'), migu: track('migu', '2', 'a', 'b') })).toBe('migu');
    expect(preferredSource({})).toBeNull();
  });
});
