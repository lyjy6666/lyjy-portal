/**
 * 搜歌手 / 搜专辑的结果合并，以及一张专辑在各平台的曲目怎么拼成一张表。纯函数。
 */
import { artistKey, mergedKey, pickMatch, titleKey, type MergedItem } from './track';
import type { TrackRef } from './types';
import type { AlbumRef, ArtistRef, SourceId } from './types';

/** 一位歌手在各平台的坐标 */
export interface MergedArtist {
  key: string;
  name: string;
  alias?: string;
  cover?: string;
  songCount?: number;
  albumCount?: number;
  sources: Partial<Record<SourceId, ArtistRef>>;
  /** 各平台里排得越靠前分越高 */
  rank: number;
}

/** 一张专辑在各平台的坐标 */
export interface MergedAlbum {
  key: string;
  name: string;
  artist: string;
  cover?: string;
  trackCount?: number;
  publishDate?: string;
  sources: Partial<Record<SourceId, AlbumRef>>;
  rank: number;
}

/** 一条结果的封面：哪个平台有就用哪个 */
function coverOf(sources: Partial<Record<SourceId, { cover?: string }>>, order: SourceId[]): string | undefined {
  return order.map((source) => sources[source]).find((ref) => ref?.cover)?.cover;
}

function byRank<T extends { rank: number }>(items: Map<string, T>): T[] {
  return [...items.values()].sort((a, b) => b.rank - a.rank);
}

const rankOf = (index: number) => Math.max(0, 12 - index);

/** 歌手名一样（忽略大小写和标点）的算同一位，别名只用来补显示 */
export function mergeArtists(bySource: Partial<Record<SourceId, ArtistRef[]>>, order: SourceId[]): MergedArtist[] {
  const map = new Map<string, MergedArtist>();
  for (const source of order) {
    (bySource[source] ?? []).forEach((artist, index) => {
      const key = titleKey(artist.name);
      if (!key) return;
      let item = map.get(key);
      if (!item) {
        item = { key, name: artist.name, sources: {}, rank: 0 };
        map.set(key, item);
      }
      item.sources[source] ??= artist;
      item.rank += rankOf(index);
    });
  }
  for (const item of map.values()) {
    item.cover = coverOf(item.sources, order);
    // 数量取各平台里最大的；别名拼在一起
    const names = new Set<string>();
    for (const ref of Object.values(item.sources) as (ArtistRef | undefined)[]) {
      if (!ref) continue;
      if (ref.songCount && ref.songCount > (item.songCount ?? 0)) item.songCount = ref.songCount;
      if (ref.albumCount && ref.albumCount > (item.albumCount ?? 0)) item.albumCount = ref.albumCount;
      if (ref.alias) ref.alias.split(/\s*[/、,，;；]\s*/).forEach((name) => names.add(name.trim()));
    }
    names.delete(item.name);
    const alias = [...names].filter(Boolean).slice(0, 3).join(' / ');
    if (alias) item.alias = alias;
  }
  return byRank(map);
}

/** 专辑名和歌手都对得上的算同一张（同一个名字、不同歌手的专辑很常见，不能只看名字） */
export function mergeAlbums(bySource: Partial<Record<SourceId, AlbumRef[]>>, order: SourceId[]): MergedAlbum[] {
  const map = new Map<string, MergedAlbum>();
  for (const source of order) {
    (bySource[source] ?? []).forEach((album, index) => {
      const name = titleKey(album.name);
      if (!name) return;
      const key = `${name}|${artistKey(album.artist)}`;
      let item = map.get(key);
      if (!item) {
        item = { key, name: album.name, artist: album.artist, sources: {}, rank: 0 };
        map.set(key, item);
      }
      item.sources[source] ??= album;
      item.rank += rankOf(index);
      if (album.trackCount && album.trackCount > (item.trackCount ?? 0)) item.trackCount = album.trackCount;
      if (!item.publishDate && album.publishDate) item.publishDate = album.publishDate;
    });
  }
  for (const item of map.values()) item.cover = coverOf(item.sources, order);
  return byRank(map);
}

/**
 * 一张专辑的曲目：以 primary（曲目最全的那个平台）的顺序为准，
 * 其它平台上的同一首并到同一条里，这样每首歌后面都带着它在各平台的坐标。
 */
export function mergeAlbumTracks(bySource: Partial<Record<SourceId, TrackRef[]>>, primary: SourceId): MergedItem[] {
  const lead = bySource[primary] ?? [];
  const others = (Object.entries(bySource) as [SourceId, TrackRef[] | undefined][])
    .filter((entry): entry is [SourceId, TrackRef[]] => entry[0] !== primary && Boolean(entry[1]?.length));
  return lead.map((track, index) => {
    const item: MergedItem = {
      key: mergedKey(track.title, track.artist),
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
      cover: track.cover,
      sources: { [primary]: track },
      // 专辑里的顺序不能乱：越靠前分越高
      rank: lead.length - index,
    };
    for (const [source, tracks] of others) {
      const hit = pickMatch(tracks, track);
      if (!hit) continue;
      item.sources[source] = hit;
      if (!item.cover && hit.cover) item.cover = hit.cover;
    }
    return item;
  });
}
