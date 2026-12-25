import { describe, expect, it } from 'vitest';
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  emptyLibrary,
  isFavorite,
  libraryKey,
  LIBRARY_KEY,
  loadLibrary,
  mergedToTrack,
  normalizeLibrary,
  removeFromPlaylist,
  rowHasTrack,
  rowsOf,
  saveLibrary,
  toggleFavorite,
  toTrack,
} from './library';
import type { MergedItem } from '@/lib/music/track';
import type { TrackRef } from '@/lib/music/types';

const sunny = (source: TrackRef['source'], id: string): TrackRef => ({ source, id, title: '晴天', artist: '周杰伦', duration: 269 });

const memoryStore = () => {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); }, map };
};

describe('toTrack / normalizeLibrary', () => {
  it('不合法的歌丢掉，合法的留着', () => {
    expect(toTrack(null)).toBeNull();
    expect(toTrack({ source: 'xxx', id: '1', title: 'a', artist: 'b' })).toBeNull();
    expect(toTrack({ source: 'kuwo', id: '../x', title: 'a', artist: 'b' })).toBeNull();
    expect(toTrack({ source: 'kuwo', id: '1', title: 'a' })).toBeNull();
    expect(toTrack({ source: 'kuwo', id: '1', title: 'a', artist: 'b', extra: { hash: 'abc', evil: 'x' } })).toEqual({
      source: 'kuwo', id: '1', title: 'a', artist: 'b', extra: { hash: 'abc' },
    });
  });

  it('存过的 JSON 坏了也能修成一份能用的库', () => {
    expect(normalizeLibrary(null)).toEqual(emptyLibrary());
    expect(normalizeLibrary('nope')).toEqual(emptyLibrary());
    const fixed = normalizeLibrary({
      version: 1,
      updatedAt: '2026-12-19T00:00:00.000Z',
      favorites: [sunny('kuwo', '1'), sunny('kuwo', '1'), { bad: true }, sunny('migu', '2')],
      playlists: [{ id: 'p1', name: '歌单'.repeat(40), tracks: [sunny('qq', '3')] }, { id: 1 }, null],
    });
    expect(fixed.favorites.map((t) => t.id)).toEqual(['1', '2']);
    expect(fixed.playlists).toHaveLength(1);
    expect(fixed.playlists[0].name).toHaveLength(24);
    expect(fixed.playlists[0].tracks[0].id).toBe('3');
    expect(fixed.playlists[0].createdAt).toBe('2026-12-19T00:00:00.000Z');
  });

  it('存了再读，原样回来；读不出来给空库', () => {
    const store = memoryStore();
    const lib = toggleFavorite(emptyLibrary(), sunny('kuwo', '1'));
    saveLibrary(lib, store);
    expect(loadLibrary(store).favorites[0].id).toBe('1');
    store.map.set('lyjy_music_library_v1', '{bad');
    expect(loadLibrary(store)).toEqual(emptyLibrary());
    expect(loadLibrary(undefined)).toEqual(emptyLibrary());
  });
});

describe('收藏', () => {
  it('加了再点一次是取消', () => {
    const once = toggleFavorite(emptyLibrary(), sunny('kuwo', '1'));
    expect(isFavorite(once, sunny('kuwo', '1'))).toBe(true);
    expect(isFavorite(once, sunny('migu', '1'))).toBe(false);
    expect(isFavorite(toggleFavorite(once, sunny('kuwo', '1')), sunny('kuwo', '1'))).toBe(false);
  });

  it('新收藏的排在最前面', () => {
    let lib = toggleFavorite(emptyLibrary(), sunny('kuwo', '1'));
    lib = toggleFavorite(lib, sunny('migu', '2'));
    expect(lib.favorites.map((t) => t.id)).toEqual(['2', '1']);
    // 第三次点的是「取消」
    expect(toggleFavorite(lib, sunny('kuwo', '1')).favorites.map((t) => t.id)).toEqual(['2']);
  });
});

describe('歌单', () => {
  it('建歌单：名字不能空、不能重复', () => {
    const lib = createPlaylist(emptyLibrary(), '  夜跑  ');
    expect(lib.playlists[0].name).toBe('夜跑');
    expect(() => createPlaylist(lib, '夜跑')).toThrow('同名');
    expect(() => createPlaylist(lib, '   ')).toThrow('名字');
    expect(createPlaylist(lib, 'x'.repeat(80)).playlists[1].name).toHaveLength(24);
  });

  it('加歌不重复，返回加了几首和新库', () => {
    const lib = createPlaylist(emptyLibrary(), '夜跑');
    const first = addToPlaylist(lib, lib.playlists[0].id, [sunny('kuwo', '1'), sunny('kuwo', '1'), sunny('migu', '2')]);
    expect(first.added).toBe(2);
    expect(first.library.playlists[0].tracks).toHaveLength(2);
    const again = addToPlaylist(first.library, lib.playlists[0].id, [sunny('kuwo', '1')]);
    expect(again.added).toBe(0);
    expect(again.library).toBe(first.library);
  });

  it('移出一首、删掉歌单', () => {
    const lib = createPlaylist(emptyLibrary(), '夜跑');
    const withTracks = addToPlaylist(lib, lib.playlists[0].id, [sunny('kuwo', '1'), sunny('migu', '2')]).library;
    const removed = removeFromPlaylist(withTracks, lib.playlists[0].id, 'kuwo:1');
    expect(removed.playlists[0].tracks.map((t) => t.id)).toEqual(['2']);
    expect(deletePlaylist(removed, lib.playlists[0].id).playlists).toEqual([]);
  });
});

describe('搜索结果 → 能播的歌', () => {
  const merged: MergedItem = {
    key: '晴天|周杰伦',
    title: '晴天',
    artist: '周杰伦',
    duration: 269,
    rank: 30,
    sources: { migu: sunny('migu', '3790007'), qq: sunny('qq', '0039') },
  };

  it('默认从播放优先级最高的平台放，也可以指定平台', () => {
    expect(mergedToTrack(merged)?.source).toBe('migu');
    expect(mergedToTrack(merged, 'qq')?.id).toBe('0039');
    expect(mergedToTrack({ ...merged, sources: {} })).toBeNull();
  });

  it('合并结果和平铺结果都能变成列表的行', () => {
    const rows = rowsOf([merged, sunny('kuwo', '228908')]);
    expect(rows).toHaveLength(2);
    expect(rows[0].sources && Object.keys(rows[0].sources).sort()).toEqual(['migu', 'qq']);
    expect(rows[1].track.id).toBe('228908');
    expect(rows[1].sources).toBeUndefined();
  });

  it('正在放的是这一行里任何一个平台的坐标，这一行都算「正在播放」', () => {
    const [row, plain] = rowsOf([merged, sunny('kuwo', '228908')]);
    expect(rowHasTrack(row, 'migu:3790007')).toBe(true);
    expect(rowHasTrack(row, 'qq:0039')).toBe(true);
    expect(rowHasTrack(row, 'kuwo:1')).toBe(false);
    expect(rowHasTrack(row, null)).toBe(false);
    expect(rowHasTrack(plain, 'kuwo:228908')).toBe(true);
  });
});

describe('登录后每个账号自己存一份', () => {
  const storeWithRemove = () => {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => { map.set(key, value); },
      removeItem: (key: string) => { map.delete(key); },
      map,
    };
  };
  const libWith = (id: string) => {
    const base = emptyLibrary();
    return { ...base, favorites: [sunny('kuwo', id)], updatedAt: '2026-01-01T00:00:00.000Z' };
  };

  it('没登录用公共的那把钥匙，登录后每个账号一把', () => {
    expect(libraryKey()).toBe(LIBRARY_KEY);
    expect(libraryKey(7)).toBe(`${LIBRARY_KEY}:u7`);
  });

  it('存进账号里的，没登录那份看不到', () => {
    const store = storeWithRemove();
    saveLibrary(libWith('a'), store, 7);
    expect(loadLibrary(store, 7).favorites.map((t) => t.id)).toEqual(['a']);
    expect(loadLibrary(store).favorites).toEqual([]);
  });

  it('这个账号第一次在这台设备上登录：把没登录时收藏的带进来', () => {
    const store = storeWithRemove();
    saveLibrary(libWith('anon'), store);
    expect(loadLibrary(store, 7).favorites.map((t) => t.id)).toEqual(['anon']);
  });

  it('带进账号之后，没登录那份就清掉：换一个账号登录不会带上一个账号的收藏', () => {
    const store = storeWithRemove();
    saveLibrary(libWith('anon'), store);
    saveLibrary(loadLibrary(store, 7), store, 7);
    expect(store.map.has(LIBRARY_KEY)).toBe(false);
    expect(loadLibrary(store).favorites).toEqual([]);
    // 账号 7 自己的那份还在；账号 8 是空的
    expect(loadLibrary(store, 7).favorites.map((t) => t.id)).toEqual(['anon']);
    expect(loadLibrary(store, 8).favorites).toEqual([]);
  });

  it('老的那份存不下 removeItem 的也照样能用', () => {
    const store = memoryStore();
    saveLibrary(libWith('a'), store, 7);
    expect(store.map.get(libraryKey(7))).toContain('"a"');
  });
});
