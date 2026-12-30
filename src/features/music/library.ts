/**
 * 免费音乐的收藏和歌单。
 *
 * 本机存一份（没登录一份、每个登录账号各一份）；登录之后和云端对齐（见 useCloudLibrary）。
 * 数据结构两边完全一样：有版本号、一首歌只用「平台 + id」当键、每次改动都更新 updatedAt。
 */
import { trackFromParams } from '@/lib/music/params';
import { rememberSources } from '@/lib/music/altCoords';
import { preferredSource, trackKey, type MergedItem } from '@/lib/music/track';
import { SOURCES, type SourceId, type TrackRef } from '@/lib/music/types';

export const LIBRARY_KEY = 'lyjy_music_library_v1';
const MAX_TRACKS = 1000;
const MAX_PLAYLISTS = 50;
export const PLAYLIST_NAME_MAX = 24;

export interface Playlist {
  id: string;
  name: string;
  tracks: TrackRef[];
  createdAt: string;
  updatedAt: string;
}

export interface MusicLibrary {
  version: 1;
  favorites: TrackRef[];
  playlists: Playlist[];
  updatedAt: string;
}

type Store = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

// 看的是 window 而不是 localStorage：服务器渲染和测试环境里都没有 window，不去碰它
const browserStore = (): Store | undefined => (typeof window === 'undefined' ? undefined : window.localStorage);

/** 没登录时用 LIBRARY_KEY；登录后每个账号自己一份，换账号登录不会把上一个账号的收藏带过去 */
export function libraryKey(userId?: number): string {
  return userId ? `${LIBRARY_KEY}:u${userId}` : LIBRARY_KEY;
}

export function emptyLibrary(): MusicLibrary {
  return { version: 1, favorites: [], playlists: [], updatedAt: '' };
}

/** 存过的、接口给来的、别的设备同步来的，都先过这一道：不合法的歌直接丢 */
export function toTrack(value: unknown): TrackRef | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const extra = row.extra && typeof row.extra === 'object' ? JSON.stringify(row.extra) : undefined;
  return trackFromParams((key) => {
    const field = row[key];
    return typeof field === 'string' || typeof field === 'number' ? String(field) : key === 'extra' ? extra : null;
  });
}

function dedupe(tracks: TrackRef[]): TrackRef[] {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    const key = trackKey(track);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function cleanList(list: unknown): TrackRef[] {
  if (!Array.isArray(list)) return [];
  return dedupe(list.map(toTrack).filter((track): track is TrackRef => track !== null)).slice(0, MAX_TRACKS);
}

/** 把存着的 JSON 修成一份能用的库：字段缺了补上，坏掉的歌丢掉 */
export function normalizeLibrary(data: unknown): MusicLibrary {
  if (!data || typeof data !== 'object') return emptyLibrary();
  const row = data as Record<string, unknown>;
  const now = typeof row.updatedAt === 'string' ? row.updatedAt : '';
  const playlists: Playlist[] = [];
  if (Array.isArray(row.playlists)) {
    for (const item of row.playlists.slice(0, MAX_PLAYLISTS)) {
      if (!item || typeof item !== 'object') continue;
      const list = item as Record<string, unknown>;
      if (typeof list.id !== 'string' || typeof list.name !== 'string') continue;
      playlists.push({
        id: list.id,
        name: list.name.slice(0, PLAYLIST_NAME_MAX),
        tracks: cleanList(list.tracks),
        createdAt: typeof list.createdAt === 'string' ? list.createdAt : now,
        updatedAt: typeof list.updatedAt === 'string' ? list.updatedAt : now,
      });
    }
  }
  return { version: 1, favorites: cleanList(row.favorites), playlists, updatedAt: now };
}

export function loadLibrary(store: Store | undefined = browserStore(), userId?: number): MusicLibrary {
  try {
    const own = userId ? store?.getItem(libraryKey(userId)) : null;
    // 这个账号第一次在这台设备上登录：把没登录时收藏的带进来
    const raw = own ?? store?.getItem(LIBRARY_KEY);
    return raw ? normalizeLibrary(JSON.parse(raw)) : emptyLibrary();
  } catch {
    return emptyLibrary();
  }
}

export function saveLibrary(library: MusicLibrary, store: Store | undefined = browserStore(), userId?: number): void {
  try {
    if (!userId) {
      store?.setItem(LIBRARY_KEY, JSON.stringify(library));
      return;
    }
    store?.setItem(libraryKey(userId), JSON.stringify(library));
    // 带进账号之后，没登录那份就清掉
    store?.removeItem?.(LIBRARY_KEY);
  } catch {
    /* 存不下（隐私模式或满了）：这次会话里还能用 */
  }
}

/** 把新的放到最前面；已经在里面的不动 */
export function upsert(list: TrackRef[], tracks: TrackRef[]): TrackRef[] {
  const known = new Set(list.map(trackKey));
  const fresh = dedupe(tracks).filter((track) => !known.has(trackKey(track)));
  return [...fresh, ...list].slice(0, MAX_TRACKS);
}

export function without(list: TrackRef[], key: string): TrackRef[] {
  return list.filter((track) => trackKey(track) !== key);
}

const touch = (library: MusicLibrary, favorites: TrackRef[], playlists: Playlist[] = library.playlists): MusicLibrary => ({
  version: 1,
  favorites,
  playlists,
  updatedAt: new Date().toISOString(),
});

export function isFavorite(library: MusicLibrary, track: TrackRef): boolean {
  return library.favorites.some((item) => trackKey(item) === trackKey(track));
}

export function toggleFavorite(library: MusicLibrary, track: TrackRef): MusicLibrary {
  const key = trackKey(track);
  const favorites = isFavorite(library, track) ? without(library.favorites, key) : upsert(library.favorites, [track]);
  return touch(library, favorites);
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 名字不能重复，也不能超过 50 个歌单 */
export function createPlaylist(library: MusicLibrary, rawName: string): MusicLibrary {
  const name = rawName.trim().slice(0, PLAYLIST_NAME_MAX);
  if (!name) throw new Error('歌单要有个名字');
  if (library.playlists.length >= MAX_PLAYLISTS) throw new Error(`歌单最多 ${MAX_PLAYLISTS} 个`);
  if (library.playlists.some((list) => list.name === name)) throw new Error('已经有同名歌单了');
  const now = new Date().toISOString();
  return touch(library, library.favorites, [...library.playlists, { id: makeId(), name, tracks: [], createdAt: now, updatedAt: now }]);
}

export function deletePlaylist(library: MusicLibrary, id: string): MusicLibrary {
  return touch(library, library.favorites, library.playlists.filter((list) => list.id !== id));
}

/** 加进歌单。已经在里面的不重复加，added 是实际加进去几首 */
export function addToPlaylist(library: MusicLibrary, id: string, tracks: TrackRef[]): { library: MusicLibrary; added: number } {
  let added = 0;
  const playlists = library.playlists.map((list) => {
    if (list.id !== id) return list;
    const next = upsert(list.tracks, tracks);
    added = next.length - list.tracks.length;
    return added ? { ...list, tracks: next, updatedAt: new Date().toISOString() } : list;
  });
  return { library: added ? touch(library, library.favorites, playlists) : library, added };
}

export function removeFromPlaylist(library: MusicLibrary, id: string, key: string): MusicLibrary {
  const playlists = library.playlists.map((list) => (list.id === id ? { ...list, tracks: without(list.tracks, key), updatedAt: new Date().toISOString() } : list));
  return touch(library, library.favorites, playlists);
}

/* ---------------------------------------------------------------- 搜索结果 → 能播的歌 */

/** 一条合并结果（同一首歌在各平台的坐标）里，默认要放的那一个 */
export function mergedToTrack(item: MergedItem, source?: SourceId): TrackRef | null {
  const want = source ?? preferredSource(item.sources);
  const track = want ? item.sources[want] : undefined;
  return track ? (toTrack(track) ?? null) : null;
}

export function mergedToTracks(items: MergedItem[]): TrackRef[] {
  return items.map((item) => mergedToTrack(item)).filter((track): track is TrackRef => track !== null);
}

/** 列表里的一行：点整行放 track，右边的小标签可以换平台放 */
export interface TrackRow {
  key: string;
  track: TrackRef;
  sources?: Partial<Record<SourceId, TrackRef>>;
}

/** 正在放的是不是这一行：行里任何一个平台的坐标算上了（换平台放的也算） */
export function rowHasTrack(row: TrackRow, key: string | null | undefined): boolean {
  if (!key) return false;
  if (row.key === key || trackKey(row.track) === key) return true;
  return Object.values(row.sources ?? {}).some((track) => trackKey(track) === key);
}

export function rowsOf(items: Array<MergedItem | TrackRef>): TrackRow[] {
  const rows: TrackRow[] = [];
  for (const item of items) {
    if ('sources' in item) {
      rememberSources(item.sources);
      const track = mergedToTrack(item);
      if (!track) continue;
      const sources: Partial<Record<SourceId, TrackRef>> = {};
      for (const source of SOURCES) {
        const one = item.sources[source];
        const clean = one ? toTrack(one) : null;
        if (clean) sources[source] = clean;
      }
      rows.push({ key: item.key || trackKey(track), track, sources });
    } else {
      const track = toTrack(item);
      if (track) rows.push({ key: trackKey(track), track });
    }
  }
  return rows;
}
