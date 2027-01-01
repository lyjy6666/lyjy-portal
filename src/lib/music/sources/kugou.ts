/**
 * 酷狗。搜索不用登录；取地址的老接口现在对匿名请求有风控（要 Cookie），歌词下载也回 400。
 * 所以这里只认真做搜索，地址和歌词都交给上层换平台。能顺手拿到的话当然最好。
 *
 * 搜索：mobiles.kugou.com/api/v3/search/song（同一个目录下的 singer / album 是搜歌手、搜专辑）
 *       专辑曲目：mobiles.kugou.com/api/v3/album/song
 * 地址：m.kugou.com/app/i/getSongInfo.php?cmd=playInfo（碰运气）
 */
import { fetchJson, queryString, UpstreamError } from '../http';
import { arr, idStr, num, rec, str } from '../json';
import type { AlbumRef, ArtistRef, LyricResult, ResolvedUrl, SourceAdapter, SearchResult, TrackRef } from '../types';

const HASH_RE = /^[0-9A-Fa-f]{32}$/;

function itemOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const hash = str(row.hash).toLowerCase();
  const title = str(row.songname) || str(row.songname_original);
  if (!HASH_RE.test(hash) || !title) return null;
  const extra: Record<string, string> = {};
  if (str(row.album_id)) extra.albumId = str(row.album_id);
  if (str(row.album_audio_id)) extra.albumAudioId = str(row.album_audio_id);
  return {
    source: 'kugou',
    id: hash,
    title,
    artist: str(row.singername),
    album: str(row.album_name) || undefined,
    duration: num(row.duration),
    extra: Object.keys(extra).length ? extra : undefined,
  };
}

export const kugou: SourceAdapter = {
  id: 'kugou',

  async search(keyword, page): Promise<SearchResult> {
    const url = `https://mobiles.kugou.com/api/v3/search/song?${queryString({ format: 'json', keyword, page, pagesize: 20 })}`;
    const data = rec(await fetchJson(url));
    const body = rec(data.data);
    const items = arr(body.info)
      .map(itemOf)
      .filter((item): item is TrackRef => item !== null);
    return { items, total: num(body.total) ?? null };
  },

  async searchArtists(keyword, page): Promise<ArtistRef[]> {
    const data = rec(await fetchJson(`https://mobiles.kugou.com/api/v3/search/singer?${queryString({ format: 'json', keyword, page, pagesize: 20 })}`));
    return arr(data.data)
      .map((raw): ArtistRef | null => {
        const row = rec(raw);
        const id = idStr(row.singerid);
        const name = str(row.singername);
        return id && name ? { source: 'kugou', id, name } : null;
      })
      .filter((item): item is ArtistRef => item !== null);
  },

  async searchAlbums(keyword, page): Promise<AlbumRef[]> {
    const data = rec(await fetchJson(`https://mobiles.kugou.com/api/v3/search/album?${queryString({ format: 'json', keyword, page, pagesize: 20 })}`));
    return arr(rec(data.data).info)
      .map((raw): AlbumRef | null => {
        const row = rec(raw);
        const id = idStr(row.albumid);
        const name = str(row.albumname);
        if (!id || !name) return null;
        // 封面地址里带一个 {size} 占位
        const cover = str(row.imgurl).replace('{size}', '240');
        return {
          source: 'kugou',
          id,
          name,
          artist: str(row.singername),
          cover: cover ? cover.replace(/^http:\/\//i, 'https://') : undefined,
          trackCount: num(row.songcount),
          publishDate: str(row.publishtime).slice(0, 10) || undefined,
        };
      })
      .filter((item): item is AlbumRef => item !== null);
  },

  async albumTracks(album): Promise<TrackRef[]> {
    const data = rec(await fetchJson(`https://mobiles.kugou.com/api/v3/album/song?${queryString({ format: 'json', albumid: album.id, page: 1, pagesize: 100 })}`));
    return arr(rec(data.data).info)
      .map((raw): TrackRef | null => {
        const row = rec(raw);
        // 这里的歌名和歌手是连在一起给的：「周杰伦 - 以父之名」
        const filename = str(row.filename);
        const split = filename.indexOf(' - ');
        const singer = split > 0 ? filename.slice(0, split) : '';
        const song = split > 0 ? filename.slice(split + 3) : filename;
        const track = itemOf({
          ...row,
          songname: str(row.songname) || song,
          singername: str(row.singername) || singer || album.artist,
          album_name: str(row.album_name) || album.name,
        });
        // 酷狗的歌在这里拿不到封面，用专辑自己的
        return track && !track.cover && album.cover ? { ...track, cover: album.cover } : track;
      })
      .filter((item): item is TrackRef => item !== null);
  },

  async getUrl(track): Promise<ResolvedUrl> {
    const url = `https://m.kugou.com/app/i/getSongInfo.php?${queryString({ cmd: 'playInfo', hash: track.id })}`;
    const data = rec(await fetchJson(url));
    const play = str(data.url);
    if (num(data.status) !== 1 || !/^https?:\/\//i.test(play)) throw new UpstreamError('酷狗要登录后才给地址');
    return { url: play, expiresAt: null, quality: 'standard', via: 'kugou:playInfo' };
  },

  async getLyric(): Promise<LyricResult | null> {
    return null;
  },
};
