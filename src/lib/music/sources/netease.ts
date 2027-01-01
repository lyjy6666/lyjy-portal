/**
 * 网易云音乐。搜索、歌词、免费歌的外链都不用登录。
 *
 * 搜索：music.163.com/api/cloudsearch/pc（type 1 歌 / 100 歌手 / 10 专辑）
 *       歌手热门歌曲 /api/v1/artist/<id>，专辑曲目 /api/v1/album/<id>
 * 地址：music.163.com/song/media/outer/url?id=<id>.mp3 的 302 —— 只对免费或非会员能听的歌有效；
 *       要会员的歌会 302 到 music.163.com/404，这种就交给上层换平台
 * 歌词：music.163.com/api/song/lyric（原文 + 翻译）
 */
import { fetchJson, fetchRaw, queryString, UpstreamError } from '../http';
import { ymdFromMs } from '../lrc';
import { arr, idStr, num, rec, str } from '../json';
import type { AlbumRef, ArtistRef, LyricResult, ResolvedUrl, SourceAdapter, SearchResult, TrackRef } from '../types';

const HEADERS = { Referer: 'https://music.163.com/' };

/** fee：0 免费或无版权，1 会员，4 付费专辑，8 非会员可听低音质 */
const FEE_FREE = new Set([0, 8]);

function itemOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const id = idStr(row.id);
  const title = str(row.name);
  if (!/^\d+$/.test(id) || !title) return null;
  return {
    source: 'netease',
    id,
    title,
    artist: arr(row.ar)
      .map((item) => str(rec(item).name))
      .filter(Boolean)
      .join('、'),
    album: str(rec(row.al).name) || undefined,
    duration: num(row.dt) ? Math.round(num(row.dt) as number / 1000) : undefined,
    cover: str(rec(row.al).picUrl) || undefined,
    // 网易自己能不能放，搜索的时候就知道：先记下来，省得每次都去撞 404
    extra: { fee: String(num(row.fee) ?? 0) },
  };
}

/** 别名这类字段，有时是纯字符串的数组，有时是 {name} 的数组 */
function namesOf(value: unknown): string {
  return arr(value)
    .map((item) => str(typeof item === 'string' ? item : rec(item).name))
    .filter(Boolean)
    .join(' / ');
}

const isListed = (ref: { id: string }): boolean => /^\d+$/.test(ref.id);

async function cloudSearch(keyword: string, type: number, page: number): Promise<Record<string, unknown>> {
  const url = `https://music.163.com/api/cloudsearch/pc?${queryString({ s: keyword, type, limit: 20, offset: (page - 1) * 20 })}`;
  return rec(rec(await fetchJson(url, { headers: HEADERS })).result);
}

const songsOf = (raw: unknown): TrackRef[] =>
  arr(raw)
    .map(itemOf)
    .filter((item): item is TrackRef => item !== null);

/** 外链地址里有一段 yyyyMMddHHmmss，是它的过期时间（北京时间） */
export function neteaseExpiry(location: string): number | null {
  const hit = /\.126\.net\/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\//.exec(location);
  if (!hit) return null;
  const [, year, month, day, hour, minute, second] = hit;
  const stamp = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+08:00`);
  return Number.isNaN(stamp) ? null : stamp;
}

export const netease: SourceAdapter = {
  id: 'netease',

  async search(keyword, page): Promise<SearchResult> {
    const result = await cloudSearch(keyword, 1, page);
    const items = songsOf(result.songs);
    return { items, total: num(result.songCount) ?? null };
  },

  async searchArtists(keyword, page): Promise<ArtistRef[]> {
    const result = await cloudSearch(keyword, 100, page);
    return arr(result.artists)
      .map((raw): ArtistRef | null => {
        const row = rec(raw);
        const id = idStr(row.id);
        const name = str(row.name);
        if (!/^\d+$/.test(id) || !name) return null;
        const alias = namesOf(row.alias);
        return {
          source: 'netease',
          id,
          name,
          alias: alias || undefined,
          cover: str(row.picUrl) || undefined,
          songCount: num(row.musicSize),
          albumCount: num(row.albumSize),
        };
      })
      .filter((item): item is ArtistRef => item !== null);
  },

  async searchAlbums(keyword, page): Promise<AlbumRef[]> {
    const result = await cloudSearch(keyword, 10, page);
    return arr(result.albums)
      .map((raw): AlbumRef | null => {
        const row = rec(raw);
        const id = idStr(row.id);
        const name = str(row.name);
        if (!/^\d+$/.test(id) || !name) return null;
        return {
          source: 'netease',
          id,
          name,
          artist: str(rec(row.artist).name) || namesOf(row.artists).split(/\s*\/\s*/)[0] || '',
          cover: str(row.picUrl) || undefined,
          trackCount: num(row.size),
          publishDate: ymdFromMs(num(row.publishTime)),
        };
      })
      .filter((item): item is AlbumRef => item !== null);
  },

  async artistTracks(artist): Promise<TrackRef[]> {
    if (!isListed(artist)) throw new UpstreamError('网易歌手 id 不对');
    return songsOf(rec(await fetchJson(`https://music.163.com/api/v1/artist/${artist.id}`, { headers: HEADERS })).hotSongs);
  },

  async albumTracks(album): Promise<TrackRef[]> {
    if (!isListed(album)) throw new UpstreamError('网易专辑 id 不对');
    return songsOf(rec(await fetchJson(`https://music.163.com/api/v1/album/${album.id}`, { headers: HEADERS })).songs);
  },

  async getUrl(track): Promise<ResolvedUrl> {
    if (track.extra?.fee && !FEE_FREE.has(Number(track.extra.fee))) {
      throw new UpstreamError('网易这首歌要会员');
    }
    const res = await fetchRaw(`https://music.163.com/song/media/outer/url?id=${encodeURIComponent(track.id)}.mp3`, { redirect: 'manual' });
    const location = res.location ?? '';
    if (res.status < 300 || res.status >= 400 || !/^https?:\/\/[^/]*\.music\.126\.net\//i.test(location)) {
      throw new UpstreamError('网易这首歌的外链不可用');
    }
    return { url: location, expiresAt: neteaseExpiry(location), quality: 'standard', via: 'netease:outer' };
  },

  async getLyric(track): Promise<LyricResult | null> {
    const url = `https://music.163.com/api/song/lyric?${queryString({ id: track.id, lv: 1, kv: 1, tv: -1 })}`;
    const data = rec(await fetchJson(url, { headers: HEADERS }));
    const lrc = str(rec(data.lrc).lyric);
    if (!lrc) return null;
    const translation = str(rec(data.tlyric).lyric);
    return translation ? { lrc, translation } : { lrc };
  },
};
