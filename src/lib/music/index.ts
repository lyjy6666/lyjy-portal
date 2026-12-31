/**
 * 免费音乐的音源总管：五个平台各管各的请求，这里负责串起来。
 *
 * 思路和你装的 MusicFree 插件一样：
 * - 搜索：五个平台都能匿名搜，「全部」就是五路并搜再按歌去重；
 * - 取地址：先问这首歌自己的平台，拿不到就到酷我、咪咕按歌名歌手找同一首；
 * - 歌词：同样先自己的平台，没有就换平台找。
 *
 * 只在接口（/api/music/*）里用。
 */
import { fetchJson, markFailed, memo, memoGet, memoSet, recentlyFailed, UpstreamError, verifyAudio, within } from './http';
import { arr, rec, str } from './json';
import { mergeAlbums, mergeAlbumTracks, mergeArtists, type MergedAlbum, type MergedArtist } from './browse';
import { artistKey, mergedKey, mergeResults, pickMatch, titleKey, titleLoose, trackKey, type MergedItem } from './track';
import { kugou } from './sources/kugou';
import { kuwo, kuwoLooseUrl } from './sources/kuwo';
import { migu } from './sources/migu';
import { netease } from './sources/netease';
import { qq } from './sources/qq';
import {
  SOURCE_LABELS,
  SOURCES,
  type AlbumRef,
  type ArtistRef,
  type LyricResult,
  type Quality,
  type ResolvedUrl,
  type SourceAdapter,
  type SourceId,
  type TrackRef,
} from './types';

export const ADAPTERS: Record<SourceId, SourceAdapter> = { kuwo, migu, netease, qq, kugou };

/** 本平台拿不到地址时，按这个顺序换平台找同一首 */
const FALLBACK_SOURCES: SourceId[] = ['kuwo', 'migu', 'netease'];
/** 歌词换平台时 QQ 也可以问：它的歌词不要登录 */
const LYRIC_SOURCES: SourceId[] = ['kuwo', 'migu', 'netease', 'qq'];

const SEARCH_TTL = 10 * 60 * 1000;
const LYRIC_TTL = 30 * 60 * 1000;
const LYRIC_MISS_TTL = 3 * 60 * 1000;
const URL_TTL = 5 * 60 * 1000;
/** 失败只记 10 秒：避免一阵网络抖动把一首歌罚站 45 秒，同时仍防自动连跳把上游刷爆 */
const FAIL_TTL = 10 * 1000;
const STEP_TIMEOUT = 9000;
/** 整次取地址的总预算：控制在 Netlify 函数默认超时（约 10s）以内，超时就干净报错让前端重试/换源 */
const RESOLVE_BUDGET_MS = 8500;

/** 这些平台的音频 CDN 都支持 https。站点是 https，浏览器不放 http 的音频，所以拿到 http 地址就换壳 */
const TLS_HOSTS = ['kuwo.cn', 'music.126.net', 'nf.migu.cn', 'qq.com', 'kugou.com', 'kgimg.com', 'kglink.cn'];

export function playableUrl(url: string): string {
  if (!/^http:\/\//i.test(url)) return url;
  try {
    const { hostname } = new URL(url);
    return TLS_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
      ? url.replace(/^http:\/\//i, 'https://')
      : url;
  } catch {
    return url;
  }
}

/* ---------------------------------------------------------------- 搜索 */

export async function searchSource(source: SourceId, keyword: string, page: number): Promise<{ items: TrackRef[]; total: number | null }> {
  return memo(`search:${source}:${page}:${keyword.trim().toLowerCase()}`, SEARCH_TTL, () =>
    within(ADAPTERS[source].search(keyword, page), STEP_TIMEOUT).then((result) => {
      if (!result) throw new UpstreamError(`${SOURCE_LABELS[source]}搜索超时`);
      return { items: result.items, total: result.total };
    }),
  );
}

export interface AggregatedSearch {
  items: MergedItem[];
  /** 哪几个平台这次没答上来 */
  failed: SourceId[];
}

export async function searchAll(keyword: string, page: number): Promise<AggregatedSearch> {
  const settled = await Promise.all(
    SOURCES.map(async (source) => {
      try {
        return { source, result: await searchSource(source, keyword, page) };
      } catch {
        return { source, result: null };
      }
    }),
  );
  const bySource: Partial<Record<SourceId, TrackRef[]>> = {};
  const failed: SourceId[] = [];
  for (const entry of settled) {
    if (entry.result) bySource[entry.source] = entry.result.items;
    else failed.push(entry.source);
  }
  if (!settled.some((entry) => entry.result)) throw new UpstreamError('所有平台都没答上来');
  return { items: mergeResults(bySource), failed };
}

/* ---------------------------------------------------------------- 播放地址 */

function finish(resolved: ResolvedUrl): ResolvedUrl {
  return { ...resolved, url: playableUrl(resolved.url) };
}

/** 酷我那一层自己量过文件大小；别的平台在这里量，省得放出来是半截试听或提示音 */
async function getUrlFrom(source: SourceId, track: TrackRef, quality: Quality): Promise<ResolvedUrl> {
  const resolved = finish(await ADAPTERS[source].getUrl(track, quality));
  if (source !== 'kuwo' && !(await verifyAudio(resolved.url, track.duration))) {
    throw new UpstreamError(`${SOURCE_LABELS[source]}给的不是完整音频`);
  }
  return resolved;
}

/**
 * 换平台兜底找同一首时，比合并搜索再放宽一点：
 * 不同平台同一首歌（尤其 Live 现场版）时长常差 20 秒以上，严格卡 20 秒会把能播的候选全筛掉。
 * 要求歌名（去括号）与主唱名对得上，时长差在 90 秒内，且优先时长最接近的一条。
 */
function pickLooseFallbackMatch(tracks: TrackRef[], want: TrackRef): TrackRef | null {
  const exact = pickMatch(tracks, want);
  if (exact) return exact;
  const titleKeyLoose = titleLoose(want.title);
  const artist = artistKey(want.artist);
  if (!titleKeyLoose || !artist) return null;
  let best: TrackRef | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const t of tracks) {
    if (titleLoose(t.title) !== titleKeyLoose) continue;
    const ta = artistKey(t.artist);
    if (!(ta === artist || ta.includes(artist) || artist.includes(ta))) continue;
    const diff = want.duration && t.duration ? Math.abs(want.duration - t.duration) : 30;
    if (diff > 90) continue;
    if (diff < bestDiff) { best = t; bestDiff = diff; }
  }
  return best;
}

/** 到 source 按歌名歌手找同一首，再向它要地址。找不到或要不到就抛错 */
async function resolveVia(source: SourceId, track: TrackRef, quality: Quality): Promise<ResolvedUrl> {
  const keyword = `${track.title} ${track.artist}`.trim();
  const { items } = await searchSource(source, keyword, 1);
  const match = pickLooseFallbackMatch(items, track);
  if (!match) throw new UpstreamError(`${SOURCE_LABELS[source]}上没找到同一首`);
  const resolved = await getUrlFrom(source, match, quality);
  return { ...resolved, via: `fallback→${resolved.via}`, servedBy: source };
}

function withBudget<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new UpstreamError('这首歌取播放地址响应超时，点重试或换一首试试')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * 并行竞速取地址（不再一条路死等十几秒再换下一条）：
 * 1. 这首歌自带的平台坐标 + 搜索结果里已知的其它平台坐标（alts）同时直接试，零搜索耗时；
 * 2. 延时 300ms 起，把酷我 / 咪咕 / 网易的关键词换源也放进来一起竞速，谁先给完整音频用谁；
 * 3. 总预算 8.5 秒，超时就干净报错，绝不让请求挂着转圈几十秒。
 */
async function resolveUncached(track: TrackRef, quality: Quality, alts: TrackRef[] = []): Promise<ResolvedUrl> {
  const startedAt = Date.now();
  const direct: TrackRef[] = [];
  const seenDirect = new Set<string>();
  for (const c of [track, ...alts]) {
    const k = trackKey(c);
    if (seenDirect.has(k)) continue;
    seenDirect.add(k);
    direct.push(c);
  }

  const branches: Promise<ResolvedUrl>[] = direct.map((c) =>
    getUrlFrom(c.source, c, quality).then((resolved) => ({
      ...resolved,
      servedBy: resolved.servedBy ?? c.source,
      via: trackKey(c) === trackKey(track) ? resolved.via : `alt→${resolved.via}`,
    })),
  );

  // 高品优先酷我 320k；其它平台搜同一首作为兜底，稍微错开一点时间少打上游
  const fallbackOrder: SourceId[] = quality === 'high' ? ['kuwo', 'migu', 'netease'] : FALLBACK_SOURCES;
  fallbackOrder.forEach((source, idx) => {
    const delayMs = 300 + idx * 250;
    branches.push(new Promise<void>((r) => setTimeout(r, delayMs)).then(() => resolveVia(source, track, quality)));
  });

  try {
    return await withBudget(Promise.any(branches), RESOLVE_BUDGET_MS);
  } catch {
    // 严格验音全被拒（Netlify 海外服务器探测国内 CDN 常被区域策略误伤成提示音大小）时，
    // 用剩余预算做一次宽松兜底：直接给浏览器酷我解析地址；真是提示音会被前端按真实时长在出声前掐停。
    const left = RESOLVE_BUDGET_MS - (Date.now() - startedAt);
    if (left > 1200) {
      try {
        return await withBudget(resolveViaLoose(track, quality), left);
      } catch { /* 落到下面统一报错 */ }
    }
    throw new UpstreamError('这首歌的几个音源暂时都没拿到地址，请点重试或换一首');
  }
}

/** 宽松兜底：跳过服务器端验音，直接要酷我（或换到酷我搜同一首）的一条地址 */
async function resolveViaLoose(track: TrackRef, quality: Quality): Promise<ResolvedUrl> {
  let target = track;
  if (track.source !== 'kuwo') {
    const keyword = `${track.title} ${track.artist}`.trim();
    const { items } = await searchSource('kuwo', keyword, 1);
    const match = pickLooseFallbackMatch(items, track);
    if (!match) throw new UpstreamError('酷我上没找到同一首');
    target = match;
  }
  const resolved = await kuwoLooseUrl(target, quality);
  return { ...resolved, via: `${track.source === 'kuwo' ? '' : 'fallback→'}loose→${resolved.via}`, servedBy: 'kuwo' };
}

export async function resolveTrack(
  track: TrackRef,
  quality: Quality,
  opts: { alts?: TrackRef[]; force?: boolean } = {},
): Promise<ResolvedUrl> {
  const key = `${trackKey(track)}:${quality}`;
  if (!opts.force) {
    if (recentlyFailed(`url:${key}`)) throw new UpstreamError('这首歌刚才没拿到地址，等几秒或点重试再试');
    const cached = memoGet<ResolvedUrl>(`url:${key}`);
    if (cached) return cached;
  }
  try {
    const resolved = await resolveUncached(track, quality, opts.alts ?? []);
    // 地址带过期时间的就存到过期前半分钟；不带的按 5 分钟算
    const ttl = resolved.expiresAt
      ? Math.min(URL_TTL, Math.max(60 * 1000, resolved.expiresAt - Date.now() - 30 * 1000))
      : URL_TTL;
    memoSet(`url:${key}`, resolved, ttl);
    return resolved;
  } catch (error) {
    markFailed(`url:${key}`, FAIL_TTL);
    throw error;
  }
}

/* ---------------------------------------------------------------- 歌词 */

export interface LyricWithSource extends LyricResult {
  /** 歌词实际来自哪个平台 */
  via: SourceId;
}

async function lyricUncached(track: TrackRef): Promise<LyricWithSource | null> {
  try {
    const own = await ADAPTERS[track.source].getLyric(track);
    if (own) return { ...own, via: track.source };
  } catch {
    /* 自己的平台没给歌词：换平台问 */
  }
  const keyword = `${track.title} ${track.artist}`.trim();
  for (const source of LYRIC_SOURCES) {
    if (source === track.source) continue;
    try {
      const { items } = await searchSource(source, keyword, 1);
      const match = pickMatch(items, track);
      if (!match) continue;
      const found = await ADAPTERS[source].getLyric(match);
      if (found) return { ...found, via: source };
    } catch {
      /* 这个平台也没有，换下一个 */
    }
  }
  return null;
}

export async function lyricOf(track: TrackRef): Promise<LyricWithSource | null> {
  const key = `lyric:${trackKey(track)}`;
  const cached = memoGet<LyricWithSource | null>(key);
  if (cached !== undefined) return cached;
  const lyric = await lyricUncached(track);
  memoSet(key, lyric, lyric ? LYRIC_TTL : LYRIC_MISS_TTL);
  return lyric;
}

/* ---------------------------------------------------------------- 歌手 / 专辑 */

/** 会搜歌手、专辑的平台。QQ 的接口结构不一样，这次没接 */
const BROWSE_SOURCES: SourceId[] = ['netease', 'kuwo', 'migu', 'kugou'];
const BROWSE_TTL = 10 * 60 * 1000;
const DETAIL_TTL = 10 * 60 * 1000;

/** 一个平台的一步：带上缓存和超时，超时算这个平台没答上来 */
function browseStep<R>(key: string, loader: () => Promise<R[]>): Promise<R[]> {
  return memo(key, BROWSE_TTL, async () => {
    const rows = await within(loader(), STEP_TIMEOUT);
    if (!rows) throw new UpstreamError('搜索超时');
    return rows;
  });
}

async function gather<R>(
  kind: 'artists' | 'albums',
  keyword: string,
  page: number,
  pick: (adapter: SourceAdapter) => ((keyword: string, page: number) => Promise<R[]>) | null,
): Promise<{ bySource: Partial<Record<SourceId, R[]>>; failed: SourceId[] }> {
  const settled = await Promise.all(
    BROWSE_SOURCES.map(async (source) => {
      const run = pick(ADAPTERS[source]);
      if (!run) return { source, rows: null };
      try {
        return { source, rows: await browseStep(`${kind}:${source}:${page}:${keyword.trim().toLowerCase()}`, () => run(keyword, page)) };
      } catch {
        return { source, rows: null };
      }
    }),
  );
  const bySource: Partial<Record<SourceId, R[]>> = {};
  const failed: SourceId[] = [];
  for (const entry of settled) {
    if (entry.rows) bySource[entry.source] = entry.rows;
    else failed.push(entry.source);
  }
  if (!settled.some((entry) => entry.rows)) throw new UpstreamError('所有平台都没答上来');
  return { bySource, failed };
}

export interface AggregatedArtists {
  items: MergedArtist[];
  failed: SourceId[];
}

export interface AggregatedAlbums {
  items: MergedAlbum[];
  failed: SourceId[];
}

export async function searchArtistsAll(keyword: string, page = 1): Promise<AggregatedArtists> {
  const { bySource, failed } = await gather<ArtistRef>('artists', keyword, page, (adapter) => adapter.searchArtists?.bind(adapter) ?? null);
  return { items: mergeArtists(bySource, BROWSE_SOURCES), failed };
}

export async function searchAlbumsAll(keyword: string, page = 1): Promise<AggregatedAlbums> {
  const { bySource, failed } = await gather<AlbumRef>('albums', keyword, page, (adapter) => adapter.searchAlbums?.bind(adapter) ?? null);
  return { items: mergeAlbums(bySource, BROWSE_SOURCES), failed };
}

/** 这首歌是不是这位歌手唱的（看第一位歌手；别名也算） */
function isArtistTrack(track: TrackRef, artist: MergedArtist): boolean {
  const key = artistKey(track.artist);
  if (!key) return false;
  const names = [artist.name, ...(artist.alias ? artist.alias.split(/\s*[/、,，;；]\s*/) : [])].map(artistKey).filter(Boolean);
  return names.some((name) => key === name || (name.length >= 3 && key.includes(name)));
}

/**
 * 一个平台给的歌单整理一下：同一个平台的重复版本只留第一条（有的平台同一首歌给七八个版本，
 * 不去重的话它们会把热度加起来，排到真正的大热歌前面）；别人主唱、这位歌手只是合唱的放到后面。
 */
function tidyArtistTracks(tracks: TrackRef[], artist: MergedArtist): TrackRef[] {
  const seen = new Set<string>();
  const lead: TrackRef[] = [];
  const guest: TrackRef[] = [];
  for (const track of tracks) {
    const key = mergedKey(track.title, track.artist);
    if (seen.has(key)) continue;
    seen.add(key);
    (artistKey(track.artist) && isArtistTrack(track, artist) ? lead : guest).push(track);
  }
  return [...lead, ...guest];
}

function refsOf<T extends { source: SourceId; id: string }>(sources: Partial<Record<SourceId, T>>): T[] {
  return Object.values(sources).filter((ref): ref is T => Boolean(ref));
}

/**
 * 这个歌手的热门歌曲。
 * 平台有专门的接口就用它；没有的（或者给得太少的）就搜这个歌手的名字，再按歌手筛。
 */
async function artistSongsUncached(artist: MergedArtist): Promise<MergedItem[]> {
  const found = await Promise.all(
    refsOf(artist.sources).map(async (ref) => {
      const adapter = ADAPTERS[ref.source];
      try {
        let tracks = adapter.artistTracks ? await within(adapter.artistTracks(ref), STEP_TIMEOUT) : null;
        if (!tracks || tracks.length < 3) {
          const { items } = await searchSource(ref.source, artist.name, 1);
          tracks = items.filter((track) => isArtistTrack(track, artist));
        }
        return tracks.length ? { source: ref.source, tracks: tidyArtistTracks(tracks, artist) } : null;
      } catch {
        return null;
      }
    }),
  );
  const bySource: Partial<Record<SourceId, TrackRef[]>> = {};
  for (const entry of found) if (entry) bySource[entry.source] = entry.tracks;
  return mergeResults(bySource).slice(0, 50);
}

function detailKey(kind: 'artist' | 'album', name: string, artist: string, sources: Partial<Record<SourceId, { id: string }>>): string {
  const refs = Object.entries(sources)
    .map(([source, ref]) => (ref ? `${source}:${ref.id}` : ''))
    .filter(Boolean)
    .sort()
    .join('|');
  return `${kind}:${name}|${artist}|${refs}`;
}

export function artistSongs(artist: MergedArtist): Promise<MergedItem[]> {
  return memo(detailKey('artist', artist.name, '', artist.sources), DETAIL_TTL, () => artistSongsUncached(artist));
}

export interface AlbumSongs {
  items: MergedItem[];
  /** 平台没给整张专辑的曲目时，是按专辑名搜歌凑出来的，可能不全 */
  partial: boolean;
}

async function albumSongsUncached(album: MergedAlbum): Promise<AlbumSongs> {
  const lists = await Promise.all(
    refsOf(album.sources).map(async (ref) => {
      const adapter = ADAPTERS[ref.source];
      if (!adapter.albumTracks) return null;
      try {
        const tracks = await within(adapter.albumTracks(ref), STEP_TIMEOUT);
        return tracks?.length ? { source: ref.source, tracks } : null;
      } catch {
        return null;
      }
    }),
  );
  const exact = lists.filter((entry): entry is { source: SourceId; tracks: TrackRef[] } => entry !== null);
  if (exact.length) {
    // 曲目最全的那个平台定顺序，别的平台把同一首并进来
    const primary = exact.reduce((a, b) => (b.tracks.length > a.tracks.length ? b : a));
    const bySource: Partial<Record<SourceId, TrackRef[]>> = {};
    for (const entry of exact) bySource[entry.source] = entry.tracks;
    return { items: mergeAlbumTracks(bySource, primary.source), partial: false };
  }

  // 没有平台给整张专辑（比如只有咪咕有）：按「专辑名 歌手」搜，筛出这张专辑里的歌
  const search = await within(searchAll(`${album.name} ${album.artist}`.trim(), 1), STEP_TIMEOUT * 2);
  if (!search) return { items: [], partial: true };
  const want = titleKey(album.name);
  const who = artistKey(album.artist);
  const bySource: Partial<Record<SourceId, TrackRef[]>> = {};
  for (const item of search.items) {
    if (titleKey(item.album ?? '') !== want || artistKey(item.artist) !== who) continue;
    for (const [source, track] of Object.entries(item.sources) as [SourceId, TrackRef | undefined][]) {
      if (!track) continue;
      (bySource[source] ??= []).push(track);
    }
  }
  return { items: mergeResults(bySource), partial: true };
}

export function albumSongs(album: MergedAlbum): Promise<AlbumSongs> {
  return memo(detailKey('album', album.name, album.artist, album.sources), DETAIL_TTL, () => albumSongsUncached(album));
}

/* ---------------------------------------------------------------- 热搜词 / 体检 */

const HOT_FALLBACK = ['晴天', '起风了', '周杰伦', '平凡之路', '稻香', '夜曲', '小情歌', '海阔天空', '后来', '童话'];

/** 热搜词用 QQ 的；拿不到就用一份固定的 */
export async function hotWords(): Promise<string[]> {
  return memo('hot', 30 * 60 * 1000, async () => {
    try {
      const data = rec(await fetchJson('https://c.y.qq.com/splcloud/fcgi-bin/gethotkey.fcg?format=json', { headers: { Referer: 'https://y.qq.com/' } }, 6000));
      const words = arr(rec(data.data).hotkey)
        .map((item) => str(rec(item).k))
        .filter((word) => word && !/https?:|活动|下载|客户端/i.test(word))
        .slice(0, 12);
      if (words.length >= 4) return words;
    } catch {
      /* 用备用的 */
    }
    return HOT_FALLBACK;
  });
}

export interface SourceHealth {
  id: SourceId;
  label: string;
  searchMs: number | null;
  urlMs: number | null;
  note: string;
}

/**
 * 部署到 Netlify 之后打开 /api/music/health 看一眼：
 * 服务器在海外，哪些平台从那边连得上，这里一试就知道。
 */
export async function healthCheck(): Promise<{ checkedAt: string; sources: SourceHealth[] }> {
  const sources = await Promise.all(
    SOURCES.map(async (id): Promise<SourceHealth> => {
      const label = SOURCE_LABELS[id];
      const started = Date.now();
      const search = await within(searchSource(id, '晴天', 1), STEP_TIMEOUT);
      const searchMs = Date.now() - started;
      if (!search) return { id, label, searchMs: null, urlMs: null, note: '搜索连不上或超时' };
      if (!search.items.length) return { id, label, searchMs, urlMs: null, note: '搜索通了，但没有结果' };
      const t0 = Date.now();
      const url = await within(resolveTrack(search.items[0], 'standard'), STEP_TIMEOUT * 2);
      const urlMs = Date.now() - t0;
      if (!url) return { id, label, searchMs, urlMs: null, note: `搜索通了（${search.items.length} 条）；取地址失败` };
      return { id, label, searchMs, urlMs, note: url.via.startsWith('fallback') ? `搜索通了；地址是换平台拿到的（${url.via}）` : `搜索、取地址都通（${url.via}）` };
    }),
  );
  return { checkedAt: new Date().toISOString(), sources };
}
