/**
 * QQ 音乐。搜索和歌词不用登录；播放地址的 vkey 匿名拿不到（要登录态），取地址这一步交给上层换平台。
 *
 * 搜索：u.y.qq.com/cgi-bin/musicu.fcg（music.adaptor.SearchAdaptor / do_search_v2）
 * 歌词：c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg（原文 + 翻译）
 */
import { fetchJson, queryString, UpstreamError } from '../http';
import { arr, num, rec, str } from '../json';
import type { LyricResult, ResolvedUrl, SourceAdapter, SearchResult, TrackRef } from '../types';

const HEADERS = { Referer: 'https://y.qq.com/' };

function itemOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const mid = str(row.mid);
  const title = str(row.title);
  if (!/^[A-Za-z0-9]+$/.test(mid) || !title) return null;
  const album = rec(row.album);
  const albumMid = str(album.mid);
  return {
    source: 'qq',
    id: mid,
    title,
    artist: arr(row.singer)
      .map((item) => str(rec(item).name))
      .filter(Boolean)
      .join('、'),
    album: str(album.title) || undefined,
    duration: num(row.interval),
    cover: albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : undefined,
  };
}

/** 有的歌即使写了 nobase64 也还是回 base64：没有时间标签的就按 base64 解一次 */
function maybeBase64(lyric: string): string {
  if (!lyric || lyric.includes('[')) return lyric;
  const decoded = Buffer.from(lyric, 'base64').toString('utf8');
  return decoded.includes('[') ? decoded : lyric;
}

export const qq: SourceAdapter = {
  id: 'qq',

  async search(keyword, page): Promise<SearchResult> {
    const body = JSON.stringify({
      comm: { ct: '24', cv: '0' },
      req: {
        module: 'music.adaptor.SearchAdaptor',
        method: 'do_search_v2',
        param: { query: keyword, search_type: 0, page_num: page, num_per_page: 20 },
      },
    });
    const data = rec(await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body,
    }));
    const req = rec(data.req);
    const song = rec(rec(req.data).body).item_song;
    const items = arr(rec(song).items)
      .map(itemOf)
      .filter((item): item is TrackRef => item !== null);
    return { items, total: num(rec(song).estimate_sum) ?? num(rec(rec(song).meta).sum) ?? null };
  },

  async getUrl(): Promise<ResolvedUrl> {
    throw new UpstreamError('QQ 的播放地址要登录才能拿');
  },

  async getLyric(track): Promise<LyricResult | null> {
    const url = `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?${queryString({ songmid: track.id, format: 'json', nobase64: 1, g_tk: 5381 })}`;
    const data = rec(await fetchJson(url, { headers: HEADERS }));
    const lrc = maybeBase64(str(data.lyric));
    if (!lrc) return null;
    const translation = maybeBase64(str(data.trans));
    return translation ? { lrc, translation } : { lrc };
  },
};
