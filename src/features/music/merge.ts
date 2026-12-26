/**
 * 两份收藏和歌单（这台设备上的一份、云端的一份）合成一份。纯函数。
 *
 * 规则是取并集：哪一边有的歌都留下。歌单按 id 认，id 对不上但名字一样的也算同一张
 * （两台设备各建了一个「夜跑」的情况）；名字跟着最近改过的那一份。
 *
 * 并集意味着「一边删了、另一边还没同步」的那首歌会回来。所以平时不合并：
 * 只在刚登录拉下云端那份时、以及写回去撞上版本冲突时才合一次。
 */
import { titleKey, trackKey } from '@/lib/music/track';
import type { TrackRef } from '@/lib/music/types';
import type { MusicLibrary, Playlist } from './library';

export interface MergeResult {
  merged: MusicLibrary;
  /** 合并结果比 a 多了东西（a 这边要补上） */
  changedA: boolean;
  /** 合并结果比 b 多了东西（b 那边要补上） */
  changedB: boolean;
}

function unionTracks(a: TrackRef[], b: TrackRef[]): { tracks: TrackRef[]; changedA: boolean; changedB: boolean } {
  const keysA = new Set(a.map(trackKey));
  const keysB = new Set(b.map(trackKey));
  // 顺序跟 a 走，b 里独有的接在后面
  const onlyB = b.filter((track) => !keysA.has(trackKey(track)));
  return {
    tracks: [...a, ...onlyB],
    changedA: onlyB.length > 0,
    changedB: a.some((track) => !keysB.has(trackKey(track))),
  };
}

const later = (x: string, y: string): string => (y > x ? y : x);
const earlier = (x: string, y: string): string => (x && y ? (x < y ? x : y) : x || y);

function mergePlaylists(a: Playlist[], b: Playlist[]): { playlists: Playlist[]; changedA: boolean; changedB: boolean } {
  const taken = new Set<number>();
  const out: Playlist[] = [];
  let changedA = false;
  let changedB = false;

  for (const list of a) {
    const index = b.findIndex((other, i) => !taken.has(i) && (other.id === list.id || titleKey(other.name) === titleKey(list.name)));
    // b 那边没有这张歌单：b 要补上
    if (index < 0) {
      out.push(list);
      changedB = true;
      continue;
    }
    taken.add(index);
    const other = b[index];
    const tracks = unionTracks(list.tracks, other.tracks);
    // 名字跟最近改过的那份；id、创建时间用 a 的（两边本来多半也一样）
    const name = other.updatedAt > list.updatedAt ? other.name : list.name;
    const merged: Playlist = {
      id: list.id,
      name,
      tracks: tracks.tracks,
      createdAt: earlier(list.createdAt, other.createdAt),
      updatedAt: later(list.updatedAt, other.updatedAt),
    };
    if (tracks.changedA || name !== list.name) changedA = true;
    if (tracks.changedB || name !== other.name || merged.id !== other.id) changedB = true;
    out.push(merged);
  }
  b.forEach((other, i) => {
    if (taken.has(i)) return;
    out.push(other);
    changedA = true;
  });
  return { playlists: out, changedA, changedB };
}

/** a 通常是这台设备上的那份，b 是云端的那份 */
export function mergeLibraries(a: MusicLibrary, b: MusicLibrary): MergeResult {
  const favorites = unionTracks(a.favorites, b.favorites);
  const playlists = mergePlaylists(a.playlists, b.playlists);
  return {
    merged: {
      version: 1,
      favorites: favorites.tracks,
      playlists: playlists.playlists,
      updatedAt: later(a.updatedAt, b.updatedAt),
    },
    changedA: favorites.changedA || playlists.changedA,
    changedB: favorites.changedB || playlists.changedB,
  };
}
