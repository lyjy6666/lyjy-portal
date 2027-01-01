import { describe, expect, it } from 'vitest';
import { mergeLibraries } from './merge';
import { emptyLibrary, type MusicLibrary, type Playlist } from './library';
import type { TrackRef } from '@/lib/music/types';

const track = (source: TrackRef['source'], id: string): TrackRef => ({ source, id, title: `歌 ${id}`, artist: '某人' });
const list = (id: string, name: string, ids: string[], updatedAt = '2026-01-01T00:00:00.000Z'): Playlist => ({
  id,
  name,
  tracks: ids.map((n) => track('kuwo', n)),
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
});
const lib = (favorites: TrackRef[], playlists: Playlist[], updatedAt = '2026-01-02T00:00:00.000Z'): MusicLibrary => ({ version: 1, favorites, playlists, updatedAt });

describe('mergeLibraries', () => {
  it('收藏取并集：顺序跟本机走，云端独有的接在后面；两边都知道自己缺了什么', () => {
    const local = lib([track('kuwo', 'a'), track('migu', 'b')], []);
    const cloud = lib([track('kuwo', 'a'), track('netease', 'c')], [], '2026-01-03T00:00:00.000Z');
    const { merged, changedA, changedB } = mergeLibraries(local, cloud);
    expect(merged.favorites.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(changedA).toBe(true);
    expect(changedB).toBe(true);
    // updatedAt 取晚的那个
    expect(merged.updatedAt).toBe('2026-01-03T00:00:00.000Z');
  });

  it('两份一模一样：什么都不用改', () => {
    const a = lib([track('kuwo', 'a')], [list('p1', '夜跑', ['a'])]);
    const { merged, changedA, changedB } = mergeLibraries(a, { ...a });
    expect(merged.favorites).toEqual(a.favorites);
    expect(changedA).toBe(false);
    expect(changedB).toBe(false);
  });

  it('一边是空的（新设备）：另一边的全部带过来', () => {
    const full = lib([track('kuwo', 'a')], [list('p1', '夜跑', ['a'])]);
    const fromCloud = mergeLibraries(emptyLibrary(), full);
    expect(fromCloud.merged.favorites.map((t) => t.id)).toEqual(['a']);
    expect(fromCloud.changedA).toBe(true);
    expect(fromCloud.changedB).toBe(false);
    const fromLocal = mergeLibraries(full, emptyLibrary());
    expect(fromLocal.changedA).toBe(false);
    expect(fromLocal.changedB).toBe(true);
  });

  it('同一个 id 的歌单：歌取并集，名字跟最近改过的那份', () => {
    const local = lib([], [list('p1', '夜跑', ['a'], '2026-01-01T00:00:00.000Z')]);
    const cloud = lib([], [list('p1', '夜跑 · 改过名', ['b'], '2026-02-01T00:00:00.000Z')]);
    const { merged, changedA, changedB } = mergeLibraries(local, cloud);
    expect(merged.playlists).toHaveLength(1);
    expect(merged.playlists[0].name).toBe('夜跑 · 改过名');
    expect(merged.playlists[0].tracks.map((t) => t.id)).toEqual(['a', 'b']);
    expect(changedA).toBe(true);
    expect(changedB).toBe(true);
  });

  it('id 不一样但名字一样的歌单（两台设备各建了一个）也算同一张', () => {
    const local = lib([], [list('p1', 'Night Run', ['a'])]);
    const cloud = lib([], [list('p2', 'night run', ['b'])]);
    const { merged } = mergeLibraries(local, cloud);
    expect(merged.playlists).toHaveLength(1);
    expect(merged.playlists[0].tracks.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('只有一边有的歌单原样留着，另一边标记为要补', () => {
    const local = lib([], [list('p1', '本机的', ['a'])]);
    const cloud = lib([], [list('p9', '云端的', ['z'])]);
    const { merged, changedA, changedB } = mergeLibraries(local, cloud);
    expect(merged.playlists.map((p) => p.name)).toEqual(['本机的', '云端的']);
    expect(changedA).toBe(true);
    expect(changedB).toBe(true);
  });
});
