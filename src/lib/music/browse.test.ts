import { describe, expect, it } from 'vitest';
import { mergeAlbums, mergeAlbumTracks, mergeArtists } from './browse';
import type { AlbumRef, ArtistRef, SourceId, TrackRef } from './types';

const order: SourceId[] = ['netease', 'kuwo', 'migu', 'kugou'];

const artist = (source: SourceId, id: string, name: string, extra: Partial<ArtistRef> = {}): ArtistRef => ({ source, id, name, ...extra });
const album = (source: SourceId, id: string, name: string, artistName: string, extra: Partial<AlbumRef> = {}): AlbumRef => ({ source, id, name, artist: artistName, ...extra });
const track = (source: SourceId, id: string, title: string, artistName: string, duration?: number): TrackRef => ({ source, id, title, artist: artistName, duration });

describe('mergeArtists', () => {
  it('名字一样（忽略大小写和标点）的歌手合成一位，带着各平台的坐标', () => {
    const items = mergeArtists(
      {
        netease: [artist('netease', '1', 'Jay Chou', { alias: '周杰倫', songCount: 591, albumCount: 46 })],
        kugou: [artist('kugou', '3520', 'jay chou')],
      },
      order,
    );
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0].sources).sort()).toEqual(['kugou', 'netease']);
    // 两个平台都排在第一位：热度相加
    expect(items[0].rank).toBe(24);
    // 数量取大的，别名补到显示里
    expect(items[0].songCount).toBe(591);
    expect(items[0].albumCount).toBe(46);
    expect(items[0].alias).toBe('周杰倫');
  });

  it('名字不同的歌手分开；排得靠前的排前面；封面哪个平台有就用哪个', () => {
    const items = mergeArtists(
      {
        netease: [artist('netease', '1', '周杰伦', { cover: 'https://p1/a.jpg' }), artist('netease', '2', '周杰纶')],
        kuwo: [artist('kuwo', '336', '周杰伦', { cover: 'https://img/b.jpg' })],
      },
      order,
    );
    expect(items.map((item) => item.name)).toEqual(['周杰伦', '周杰纶']);
    expect(items[0].sources.kuwo?.id).toBe('336');
    expect(items[0].cover).toBe('https://p1/a.jpg');
    expect(items[1].cover).toBeUndefined();
  });

  it('没有名字的条目丢掉；一个平台同一个歌手给两条，只留第一条', () => {
    const items = mergeArtists({ kuwo: [artist('kuwo', '1', ''), artist('kuwo', '2', '林俊杰'), artist('kuwo', '9', '林俊杰')] }, order);
    expect(items).toHaveLength(1);
    expect(items[0].sources.kuwo?.id).toBe('2');
  });
});

describe('mergeAlbums', () => {
  it('专辑名和歌手都对得上才算是同一张', () => {
    const items = mergeAlbums(
      {
        kuwo: [album('kuwo', '1293', '叶惠美', '周杰伦', { trackCount: 11, publishDate: '2003-07-31' })],
        kugou: [album('kugou', '966846', '叶惠美', '周杰伦', { trackCount: 12 })],
        netease: [album('netease', '1', '叶惠美', '王珏子乔')],
      },
      order,
    );
    expect(items.map((item) => `${item.name}/${item.artist}`)).toEqual(['叶惠美/周杰伦', '叶惠美/王珏子乔']);
    expect(Object.keys(items[0].sources).sort()).toEqual(['kugou', 'kuwo']);
    // 曲目数取大的，发行日期哪个平台有就用哪个
    expect(items[0].trackCount).toBe(12);
    expect(items[0].publishDate).toBe('2003-07-31');
  });

  it('歌手没写的专辑（有的平台给空串）自成一条，不往别人身上并', () => {
    const items = mergeAlbums(
      { netease: [album('netease', '1', '范特西', '')], kugou: [album('kugou', '2', '范特西', '周杰伦')] },
      order,
    );
    expect(items).toHaveLength(2);
  });
});

describe('mergeAlbumTracks', () => {
  const kuwo = [track('kuwo', '1', '以父之名', '周杰伦', 342), track('kuwo', '2', '晴天', '周杰伦', 269), track('kuwo', '3', '梯田', '周杰伦', 213)];
  const netease = [track('netease', '9', '晴天', '周杰伦', 270, ), track('netease', '8', '以父之名', '周杰伦', 342)];

  it('顺序跟着曲目最全的那个平台；别的平台的同一首并进来', () => {
    const items = mergeAlbumTracks({ kuwo, netease }, 'kuwo');
    expect(items.map((item) => item.title)).toEqual(['以父之名', '晴天', '梯田']);
    expect(Object.keys(items[0].sources).sort()).toEqual(['kuwo', 'netease']);
    expect(items[1].sources.netease?.id).toBe('9');
    // 梯田网易那边没有：只有酷我
    expect(Object.keys(items[2].sources)).toEqual(['kuwo']);
  });

  it('专辑里的顺序不会因为合并而乱：越靠前分越高', () => {
    const items = mergeAlbumTracks({ kuwo }, 'kuwo');
    expect(items[0].rank).toBeGreaterThan(items[1].rank);
    expect(items[1].rank).toBeGreaterThan(items[2].rank);
  });

  it('别的平台多出来的歌（另一个版本多的曲目）不硬塞进来', () => {
    const extra = [...netease, track('netease', '7', '隐藏曲', '周杰伦')];
    const items = mergeAlbumTracks({ kuwo, netease: extra }, 'kuwo');
    expect(items).toHaveLength(3);
  });

  it('主平台没有封面时，用别的平台上同一首的封面', () => {
    const bare = [{ ...track('kuwo', '1', '以父之名', '周杰伦', 342) }];
    const withCover = [{ ...track('netease', '8', '以父之名', '周杰伦', 342), cover: 'https://p1/x.jpg' }];
    expect(mergeAlbumTracks({ kuwo: bare, netease: withCover }, 'kuwo')[0].cover).toBe('https://p1/x.jpg');
  });
});
