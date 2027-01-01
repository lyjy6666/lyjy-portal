/**
 * 歌曲的「认人」和搜索结果的合并。纯函数。
 *
 * 两件事要用到它：
 * 1. 五个平台一起搜时，同一首歌会把结果去重合成一条；
 * 2. 本平台拿不到播放地址时，到别的平台按歌名和歌手找同一首歌。
 */
import { SOURCES, type SourceId, type TrackRef } from './types';

// 标点、空白和常见的装饰符号；不写 \p{P}，免得跟编译目标较劲
const NOISE_RE = /[\s!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~·、。，！？：；“”‘’（）【】《》…—~]+/g;
/** 歌名括号里的东西：（Live）(伴奏)【DJ版】…… */
const BRACKET_RE = /\s*[（(【\[].*?[)）\]】]/g;

const squeeze = (value: string) => value.normalize('NFKC').toLowerCase().replace(NOISE_RE, '');

/** 合并结果里一条的键：歌名 + 第一位歌手 */
export function mergedKey(title: string, artist: string): string {
  return `${titleKey(title)}|${artistKey(artist)}`;
}

/** 合并搜索结果用的歌名：括号里的内容算数，（Live）和原版是两条 */
export function titleKey(title: string): string {
  return squeeze(title);
}

/** 换平台找歌用的歌名：括号里的内容不算，别的平台不一定带同样的括号 */
export function titleLoose(title: string): string {
  return squeeze(title.replace(BRACKET_RE, ' '));
}

/** 歌手只认第一位：别人的平台可能只写主唱 */
export function artistKey(artist: string): string {
  const first = artist.split(/\s*[/、,，;；]| feat\.? | ft\.? /i)[0] ?? artist;
  return squeeze(first);
}

/** 收藏和歌单里一首歌的键 */
export function trackKey(track: Pick<TrackRef, 'source' | 'id'>): string {
  return `${track.source}:${track.id}`;
}

interface Want {
  title: string;
  artist: string;
  duration?: number;
}

/**
 * want 和 candidate 是不是同一首歌。歌名（忽略括号）和第一位歌手都得对上，时长只是加分减分。
 * 翻唱、DJ 版的歌手对不上，直接不算。
 */
export function isSameSong(want: Want, candidate: Want): boolean {
  if (!titleLoose(want.title) || titleLoose(want.title) !== titleLoose(candidate.title)) return false;
  const a = artistKey(want.artist);
  const b = artistKey(candidate.artist);
  if (!a || !b) return false;
  const artistOk = a === b || a.includes(b) || b.includes(a);
  if (!artistOk) return false;
  const wa = want.duration;
  const cb = candidate.duration;
  if (wa && cb && Math.abs(wa - cb) > 20) return false;
  return true;
}

/** 从一批结果里挑最像 want 的那首 */
export function pickMatch(tracks: TrackRef[], want: Want): TrackRef | null {
  let best: TrackRef | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const track of tracks) {
    if (!isSameSong(want, track)) continue;
    // 都像的话，时长最接近的优先；都没有时长就保持平台给的先后
    const diff = want.duration && track.duration ? Math.abs(want.duration - track.duration) : Number.POSITIVE_INFINITY;
    if (best && !(diff < bestDiff)) continue;
    best = track;
    bestDiff = diff;
  }
  return best;
}

/** 合并后的一条：同一首歌在各平台的坐标 */
export interface MergedItem {
  key: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  cover?: string;
  sources: Partial<Record<SourceId, TrackRef>>;
  /** 各平台里排得越靠前分越高 */
  rank: number;
}

/** 一条合并结果里默认从哪个平台放：按 SOURCES 的顺序找第一个有的 */
export function preferredSource(sources: Partial<Record<SourceId, TrackRef>>): SourceId | null {
  for (const source of SOURCES) {
    if (sources[source]) return source;
  }
  return null;
}

/**
 * 把各平台的搜索结果合成一张去重后的列表。
 * 歌名和第一位歌手都一样的算同一首，合成一条，后面带着它在各平台的坐标。
 */
export function mergeResults(bySource: Partial<Record<SourceId, TrackRef[]>>): MergedItem[] {
  const map = new Map<string, MergedItem>();
  for (const source of SOURCES) {
    const tracks = bySource[source] ?? [];
    tracks.forEach((track, index) => {
      const key = mergedKey(track.title, track.artist);
      let item = map.get(key);
      if (!item) {
        item = { key, title: track.title, artist: track.artist, sources: {}, rank: 0 };
        map.set(key, item);
      }
      item.sources[source] ??= track;
      item.rank += Math.max(0, 12 - index);
    });
  }
  for (const item of map.values()) {
    // 显示用的信息跟着「最先会从哪个平台放」走
    const first = preferredSource(item.sources);
    const lead = first ? item.sources[first] : undefined;
    if (lead) {
      item.title = lead.title;
      item.artist = lead.artist;
      item.album = lead.album;
      item.duration = lead.duration;
    }
    // 封面哪个平台有就用哪个
    const withCover = SOURCES.map((source) => item.sources[source]).find((track) => track?.cover);
    item.cover = withCover?.cover;
  }
  return [...map.values()].sort((a, b) => b.rank - a.rank);
}
