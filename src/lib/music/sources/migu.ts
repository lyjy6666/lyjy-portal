/**
 * 咪咕。匿名可用。曲库大（周杰伦这类在别处要会员的歌，这里 128k 能直接放）。
 *
 * 搜索：pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do（歌词地址也一起给）
 * 地址：app.c.nf.migu.cn/MIGUM2.0/v2.1/content/listen-url（只有 PQ=128k 不要登录；HQ/SQ 要登录）
 * 歌词：搜索结果里的 lyricUrl（LRC）和 trcUrl（翻译）
 */
import { fetchJson, fetchText, queryString, UpstreamError } from '../http';
import { arr, firstStr, idStr, num, rec, str } from '../json';
import type { AlbumRef, ArtistRef, LyricResult, ResolvedUrl, SourceAdapter, SearchResult, TrackRef } from '../types';

const SEARCH_SWITCH = '{"song":1,"album":0,"singer":0,"tagSong":0,"mvSong":0,"songlist":0,"bestShow":0}';
/** 搜歌手和专辑用的是同一个接口，只是开关不一样（一次请求两样都给） */
const BROWSE_SWITCH = '{"song":0,"album":1,"singer":1,"tagSong":0,"mvSong":0,"songlist":0,"bestShow":0}';
const HEADERS = { Referer: 'https://music.migu.cn/' };
/** 咪咕没说过地址多久失效；按半小时算 */
const URL_TTL_MS = 30 * 60 * 1000;

const searchUrl = (keyword: string, page: number, searchSwitch: string): string =>
  `https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do?${queryString({
    ua: 'Android_migu',
    version: '5.0.1',
    text: keyword,
    pageNo: page,
    pageSize: 20,
    searchSwitch,
  })}`;

function itemOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const id = idStr(row.id);
  const title = str(row.name);
  if (!id || !title) return null;
  const singer = arr(row.singers)
    .map((item) => str(rec(item).name))
    .filter(Boolean)
    .join('、');
  const extra: Record<string, string> = {
    contentId: str(row.contentId) || id,
    copyrightId: str(row.copyrightId),
    lyricUrl: str(row.lyricUrl),
    trcUrl: firstStr(row.trcUrl, row.trcLyricUrl),
  };
  return {
    source: 'migu',
    id,
    title,
    artist: singer,
    album: str(rec(arr(row.albums)[0]).title) || undefined,
    cover: str(rec(arr(row.imgItems)[0]).img) || undefined,
    extra,
  };
}

export const migu: SourceAdapter = {
  id: 'migu',

  async search(keyword, page): Promise<SearchResult> {
    const url = searchUrl(keyword, page, SEARCH_SWITCH);
    const data = rec(await fetchJson(url, { headers: HEADERS }));
    const body = rec(data.songResultData);
    const items = arr(body.result)
      .map(itemOf)
      .filter((item): item is TrackRef => item !== null);
    return { items, total: num(body.total) ?? num(body.totalCount) ?? null };
  },

  async searchArtists(keyword, page): Promise<ArtistRef[]> {
    const body = rec(rec(await fetchJson(searchUrl(keyword, page, BROWSE_SWITCH), { headers: HEADERS })).singerResultData);
    return arr(body.result)
      .map((raw): ArtistRef | null => {
        const row = rec(raw);
        const id = idStr(row.id);
        const name = str(row.name);
        return id && name ? { source: 'migu', id, name } : null;
      })
      .filter((item): item is ArtistRef => item !== null);
  },

  async searchAlbums(keyword, page): Promise<AlbumRef[]> {
    const body = rec(rec(await fetchJson(searchUrl(keyword, page, BROWSE_SWITCH), { headers: HEADERS })).albumResultData);
    return arr(body.result)
      .map((raw): AlbumRef | null => {
        const row = rec(raw);
        const id = idStr(row.id);
        const name = str(row.name);
        if (!id || !name) return null;
        return {
          source: 'migu',
          id,
          name,
          artist: str(row.singer),
          cover: str(rec(arr(row.imgItems)[0]).img) || undefined,
          publishDate: str(row.publishDate) || undefined,
        };
      })
      .filter((item): item is AlbumRef => item !== null);
  },

  async getUrl(track): Promise<ResolvedUrl> {
    const contentId = track.extra?.contentId ?? track.id;
    const copyrightId = track.extra?.copyrightId ?? '';
    const url = `https://app.c.nf.migu.cn/MIGUM2.0/v2.1/content/listen-url?${queryString({
      netType: '01',
      resourceType: '2',
      contentId,
      copyrightId,
      toneFlag: 'PQ',
    })}`;
    const data = rec(await fetchJson(url, {
      headers: {
        channel: '0146832',
        version: '7.41.13',
        Referer: 'https://app.c.nf.migu.cn/',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      },
    }));
    const play = str(rec(data.data).url);
    if (str(data.code) !== '000000' || !play) throw new UpstreamError('咪咕没给地址（可能是要登录才能听）');
    return { url: play, expiresAt: Date.now() + URL_TTL_MS, quality: 'standard', via: 'migu:listen-url' };
  },

  async getLyric(track): Promise<LyricResult | null> {
    const lyricUrl = track.extra?.lyricUrl;
    if (!lyricUrl) return null;
    const lrc = await fetchText(lyricUrl);
    if (!lrc.trim()) return null;
    const trcUrl = track.extra?.trcUrl;
    let translation: string | undefined;
    if (trcUrl) {
      try {
        const trc = await fetchText(trcUrl);
        if (trc.trim()) translation = trc;
      } catch {
        /* 翻译拿不到不影响歌词 */
      }
    }
    return { lrc, translation };
  },
};
