/**
 * 页面这边调本站接口（/api/music/*）的小工具。
 */
import { isHttpUrl, qualityFromParams, safeId, trackToParams } from '@/lib/music/params';
import { altSourcesFor } from '@/lib/music/altCoords';
import { isSourceId, SOURCE_LABELS, type LyricResult, type Quality, type SourceId, type TrackRef } from '@/lib/music/types';
import type { MergedItem } from '@/lib/music/track';
import { normalizeLibrary, type MusicLibrary } from './library';

export type SearchSource = 'all' | SourceId;

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('网络没连上，稍后再试');
  }
  let body: (T & { error?: string }) | null = null;
  try {
    body = (await res.json()) as T & { error?: string };
  } catch {
    body = null;
  }
  if (!res.ok || !body) throw new Error(body?.error || `服务器返回 ${res.status}`);
  if (body.error) throw new Error(body.error);
  return body;
}

export interface SearchResponse {
  items: MergedItem[] | TrackRef[];
  /** 「全部」里哪几个平台没答上来 */
  failed: SourceId[];
  /** 单平台搜索的总条数；「全部」不知道 */
  total: number | null;
  page: number;
  /** 还有没有下一页 */
  more: boolean;
}

export function searchMusic(keyword: string, source: SearchSource, page: number, signal?: AbortSignal): Promise<SearchResponse> {
  const params = new URLSearchParams({ keyword, page: String(page) });
  if (source !== 'all') params.set('source', source);
  return getJson<{ items: MergedItem[] | TrackRef[]; failed?: SourceId[]; total?: number | null; page?: number }>(
    `/api/music/search?${params.toString()}`,
    signal,
  ).then((data) => {
    const items = data.items ?? [];
    return {
      items,
      failed: data.failed ?? [],
      total: data.total ?? null,
      page: data.page ?? page,
      // 「全部」每次从每个平台各拿一页，凑不满一页就是没有更多了
      more: data.total != null ? page * 20 < data.total : items.length >= 40,
    };
  });
}

export async function fetchHotWords(): Promise<string[]> {
  const data = await getJson<{ words?: string[] }>('/api/music/search?hot=1');
  return Array.isArray(data.words) ? data.words.filter((word) => typeof word === 'string' && word.trim() !== '') : [];
}

export interface PlayUrl {
  url: string;
  servedBy: SourceId;
  quality: Quality;
}

export function fetchPlayUrl(track: TrackRef, quality: Quality, signal?: AbortSignal, fresh = false): Promise<PlayUrl> {
  const params = trackToParams(track);
  params.set('quality', quality);
  // 加个时间戳：避免 Netlify 等 CDN 把上一首/上一次失败的响应缓存住（路由服务端会忽略这个参数）
  params.set('_t', String(Date.now()));
  if (fresh) params.set('fresh', '1');
  const alts = altSourcesFor(track).map((t) => ({
    source: t.source,
    id: t.id,
    title: t.title,
    artist: t.artist,
    ...(t.album ? { album: t.album } : {}),
    ...(t.duration ? { duration: t.duration } : {}),
    ...(t.extra ? { extra: t.extra } : {}),
  }));
  if (alts.length) params.set('alts', JSON.stringify(alts));
  return getJson<{ url?: string; servedBy?: SourceId; quality?: Quality }>(`/api/music/url?${params.toString()}`, signal).then((data) => {
    if (!data.url) throw new Error('没取到播放地址');
    return { url: data.url, servedBy: data.servedBy ?? track.source, quality: qualityFromParams(data.quality) };
  });
}

export interface LyricResponse extends LyricResult {
  via: SourceId;
}

export async function fetchLyric(track: TrackRef): Promise<LyricResponse & { label: string }> {
  const params = trackToParams(track);
  const data = await getJson<{ lrc: string | null; translation?: string; via?: SourceId }>(`/api/music/lyric?${params.toString()}`);
  const via = data.via ?? track.source;
  return { lrc: data.lrc ?? '', translation: data.translation, via, label: SOURCE_LABELS[via] };
}

export function failedLabel(failed: SourceId[]): string {
  return failed.map((source) => SOURCE_LABELS[source]).join('、');
}

/* ---------------------------------------------------------------- 搜歌手 / 搜专辑 */

export type BrowseKind = 'artist' | 'album';

/** 一位歌手 / 一张专辑在各个平台上的坐标。页面上只用到 id：点进去取曲目时要原样带回去 */
export type EntitySources = Partial<Record<SourceId, { id: string }>>;

export interface ArtistItem {
  key: string;
  name: string;
  alias?: string;
  cover?: string;
  songCount?: number;
  albumCount?: number;
  sources: EntitySources;
  rank: number;
}

export interface AlbumItem {
  key: string;
  name: string;
  artist: string;
  cover?: string;
  trackCount?: number;
  publishDate?: string;
  sources: EntitySources;
  rank: number;
}

export type BrowseItem = ArtistItem | AlbumItem;

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** 各平台的坐标：平台名要是认识的，id 只认字母数字 */
function cleanSources(raw: unknown): EntitySources {
  const out: EntitySources = {};
  if (!isObject(raw)) return out;
  for (const [source, ref] of Object.entries(raw)) {
    if (!isSourceId(source) || !isObject(ref)) continue;
    const id = safeId(ref.id);
    if (id) out[source] = { id };
  }
  return out;
}

const cleanCover = (value: unknown): string | undefined => (typeof value === 'string' && isHttpUrl(value) ? value : undefined);
const cleanCount = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined);
const cleanText = (value: unknown, max = 80): string => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

function cleanArtist(raw: unknown): ArtistItem | null {
  if (!isObject(raw)) return null;
  const name = cleanText(raw.name);
  const sources = cleanSources(raw.sources);
  if (!name || !Object.keys(sources).length) return null;
  return {
    key: cleanText(raw.key, 160) || name,
    name,
    alias: cleanText(raw.alias, 60) || undefined,
    cover: cleanCover(raw.cover),
    songCount: cleanCount(raw.songCount),
    albumCount: cleanCount(raw.albumCount),
    sources,
    rank: cleanCount(raw.rank) ?? 0,
  };
}

function cleanAlbum(raw: unknown): AlbumItem | null {
  if (!isObject(raw)) return null;
  const name = cleanText(raw.name);
  const artist = cleanText(raw.artist);
  const sources = cleanSources(raw.sources);
  if (!name || !artist || !Object.keys(sources).length) return null;
  const publishDate = cleanText(raw.publishDate, 20);
  return {
    key: cleanText(raw.key, 160) || `${name}|${artist}`,
    name,
    artist,
    cover: cleanCover(raw.cover),
    trackCount: cleanCount(raw.trackCount),
    publishDate: publishDate || undefined,
    sources,
    rank: cleanCount(raw.rank) ?? 0,
  };
}

export interface BrowseResponse {
  items: BrowseItem[];
  failed: SourceId[];
  page: number;
  /** 还有没有下一页（接口不说总数：每个平台一页 20 条，凑得多半还有） */
  more: boolean;
}

/** 搜歌手 / 搜专辑：网易、酷我、咪咕、酷狗四路并搜，按名字去重 */
export function searchBrowse(kind: BrowseKind, keyword: string, page: number, signal?: AbortSignal): Promise<BrowseResponse> {
  const params = new URLSearchParams({ kind, keyword, page: String(page) });
  return getJson<{ items?: unknown; failed?: SourceId[]; page?: number }>(`/api/music/browse?${params.toString()}`, signal).then((data) => {
    const raw = Array.isArray(data.items) ? data.items : [];
    const items = raw
      .map((item) => (kind === 'album' ? cleanAlbum(item) : cleanArtist(item)))
      .filter((item): item is BrowseItem => item !== null);
    return { items, failed: data.failed ?? [], page: data.page ?? page, more: items.length >= 20 };
  });
}

/** 一位歌手的热门歌曲 / 一张专辑的曲目。partial 是「平台没给整张专辑，这些是搜歌凑出来的」 */
export async function fetchDetail(kind: BrowseKind, item: BrowseItem): Promise<{ items: MergedItem[]; partial: boolean }> {
  const refs = Object.entries(item.sources)
    .map(([source, ref]) => `${source}:${ref.id}`)
    .join(',');
  const params = new URLSearchParams({ kind, name: item.name, refs });
  if (kind === 'album' && 'artist' in item) params.set('artist', item.artist);
  const data = await getJson<{ items?: unknown; partial?: boolean }>(`/api/music/detail?${params.toString()}`);
  return { items: Array.isArray(data.items) ? (data.items as MergedItem[]) : [], partial: Boolean(data.partial) };
}

/* ---------------------------------------------------------------- AI 最匹配 */

export interface PickResponse {
  /** 按匹配度从高到低，第一条是最匹配的 */
  best: MergedItem[];
  why: string;
  /** 哪个模型答的（agnes-3.0-flash）；模型没答上来、按规则挑的时候是 local */
  model: string;
}

/** 五个平台的结果太杂时，Agnes 从里面挑出用户真正想找的那首。挑不出来 best 是空的 */
export function fetchPick(keyword: string, signal?: AbortSignal): Promise<PickResponse> {
  const params = new URLSearchParams({ keyword });
  return getJson<{ best?: unknown; why?: unknown; model?: unknown }>(`/api/music/pick?${params.toString()}`, signal).then((data) => ({
    best: Array.isArray(data.best) ? (data.best as MergedItem[]) : [],
    why: typeof data.why === 'string' ? data.why.slice(0, 80) : '',
    model: typeof data.model === 'string' ? data.model : '',
  }));
}

/* ---------------------------------------------------------------- 云端的收藏和歌单 */

/** 云端接口的失败，带着状态码；409 的时候 body 里有服务器上现在那份 */
export class CloudError extends Error {
  constructor(message: string, readonly status: number, readonly body: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'CloudError';
  }
}

/** 别的设备改过云端那份：library / version 是服务器上现在的 */
export class CloudConflict extends Error {
  constructor(readonly library: MusicLibrary | null, readonly version: number) {
    super('云端那份被别的设备改过了');
    this.name = 'CloudConflict';
  }
}

async function cloudJson(url: string, token: string, init: { method?: 'GET' | 'PUT'; body?: string } = {}): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? 'GET',
      body: init.body,
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('网络没连上，稍后再试');
  }
  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }
  if (!res.ok || !body) throw new CloudError(typeof body?.error === 'string' ? body.error : `服务器返回 ${res.status}`, res.status, body);
  return body;
}

export interface CloudLibrary {
  /** 服务器上那份；从没存过的是 null */
  library: MusicLibrary | null;
  /** 服务器上那份的版本号，写回去的时候要带上；没存过是 0 */
  version: number;
}

export async function fetchCloudLibrary(token: string): Promise<CloudLibrary> {
  const data = await cloudJson('/api/music/library', token);
  const version = Number(data.version) || 0;
  return { library: isObject(data.library) ? normalizeLibrary(data.library) : null, version };
}

export async function pushCloudLibrary(token: string, library: MusicLibrary, baseVersion: number): Promise<number> {
  try {
    const data = await cloudJson('/api/music/library', token, { method: 'PUT', body: JSON.stringify({ library, baseVersion }) });
    return Number(data.version) || baseVersion + 1;
  } catch (error) {
    if (error instanceof CloudError && error.status === 409) {
      throw new CloudConflict(isObject(error.body?.library) ? normalizeLibrary(error.body.library) : null, Number(error.body?.version) || 0);
    }
    throw error;
  }
}
