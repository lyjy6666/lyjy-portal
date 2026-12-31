/**
 * 酷我。匿名可用，是全站最稳的一个音源，别的平台拿不到地址时也会退到这里。
 *
 * 搜索：www.kuwo.cn/search/searchMusicBykeyWord（网页版接口，带 Referer 就行；ft 换成 artist / album 就是搜歌手、专辑），
 *       退路是老的 search.kuwo.cn/r.s
 *       专辑曲目：search.kuwo.cn/r.s?stype=albuminfo（老接口，匿名能用）
 * 地址：mobi.kuwo.cn/mobi.s（安卓播放器的 convert_url_with_sign，128k/320k）
 *       → 第三方解析（music.nxinxz.com、mcp.nianxinxz.com）
 *       老的 antiserver.kuwo.cn 不用了：2026-12 实测它对任何歌都回同一个 181KB 的提示音
 * 歌词：www.kuwo.cn/openapi/v1/www/lyric/getlyric（按行给时间，要自己拼成 LRC）
 */
import { randomUUID } from 'node:crypto';
import { fetchJson, fetchRaw, queryString, UpstreamError, verifyAudio } from '../http';
import { arr, idStr, num, rec, str } from '../json';
import { lrcFromPairs } from '../lrc';
import type { AlbumRef, ArtistRef, LyricResult, Quality, ResolvedUrl, SourceAdapter, SearchResult, TrackRef } from '../types';

const SEARCH_PARAMS: Record<string, string | number> = {
  rn: 20,
  ft: 'music',
  client: 'kt',
  encoding: 'utf8',
  rformat: 'json',
  mobi: 1,
  vipver: 1,
  cluster: 0,
  strategy: 2012,
  correct: 1,
  spPrivilege: 0,
  newver: 2,
  p2p: 1,
  notrace: 0,
  searchapi: 2,
  vermerge: 1,
};

/** 只有搜歌才带这两个参数。搜歌手/专辑时带上它们，专辑名会变成空串（2026-12 实测） */
const SONG_ONLY_PARAMS = { issubtitle: 1, show_copyright_off: 1 };

function itemOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  // 搜索结果是大写键（SONGNAME），专辑曲目接口是小写键（name），两套都认
  const id = idStr(row.DC_TARGETID) || idStr(row.MUSICRID ?? row.musicrid).replace(/^MUSIC_/, '');
  const title = str(row.SONGNAME) || str(row.NAME) || str(row.name);
  if (!/^\d+$/.test(id) || !title) return null;
  const pic = str(row.web_albumpic_short);
  return {
    source: 'kuwo',
    id,
    title,
    artist: str(row.ARTIST) || str(row.artist),
    album: str(row.ALBUM) || str(row.album) || undefined,
    duration: num(row.DURATION ?? row.duration),
    cover: pic ? `https://img1.kuwo.cn/star/albumcover/${pic}` : undefined,
  };
}

async function searchWeb(keyword: string, page: number): Promise<SearchResult> {
  const url = `https://www.kuwo.cn/search/searchMusicBykeyWord?${queryString({ ...SEARCH_PARAMS, ...SONG_ONLY_PARAMS, all: keyword, pn: page - 1 })}`;
  const data = rec(await fetchJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } }));
  const items = arr(data.abslist)
    .map(itemOf)
    .filter((item): item is TrackRef => item !== null);
  if (!items.length) throw new UpstreamError('酷我没有返回结果');
  return { items, total: num(data.TOTAL) ?? null };
}

/** 同一个搜索接口换个 ft 就能搜歌手（artist）和专辑（album） */
async function searchKind(keyword: string, page: number, ft: 'artist' | 'album' | 'music', extra: Record<string, string | number> = {}): Promise<Record<string, unknown>> {
  const url = `https://www.kuwo.cn/search/searchMusicBykeyWord?${queryString({ ...SEARCH_PARAMS, all: keyword, pn: page - 1, ft, ...extra })}`;
  return rec(await fetchJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } }));
}

const isListed = (ref: { id: string }): boolean => /^\d+$/.test(ref.id);

async function searchRs(keyword: string, page: number): Promise<SearchResult> {
  const url = `https://search.kuwo.cn/r.s?${queryString({ all: keyword, ft: 'music', itemset: 'web', pn: page - 1, rn: 20, rformat: 'json', encoding: 'utf8', pcjson: 1 })}`;
  const data = rec(await fetchJson(url));
  const items = arr(data.abslist)
    .map(itemOf)
    .filter((item): item is TrackRef => item !== null);
  return { items, total: num(data.TOTAL) ?? null };
}

/** 酷我地址路径里夹着一段 16 进制的过期时间戳（秒） */
export function kuwoExpiry(url: string): number | null {
  const hit = /\/([0-9a-f]{8})\/(?:resource|nf)\//.exec(url);
  return hit ? parseInt(hit[1], 16) * 1000 : null;
}

const done = (url: string, quality: Quality, via: string): ResolvedUrl => ({
  url,
  expiresAt: kuwoExpiry(url),
  quality,
  via: `kuwo:${via}`,
});

async function mobiUrl(rid: string, quality: Quality): Promise<ResolvedUrl> {
  const br = quality === 'high' ? '320kmp3' : '128kmp3';
  const url = `http://mobi.kuwo.cn/mobi.s?${queryString({
    f: 'web',
    user: String(Math.floor(Math.random() * 4294967295)),
    android_id: randomUUID().replace(/-/g, '').slice(0, 16),
    source: 'kwplayer_ar_5.1.0.0_B_jiakong_vh.apk',
    type: 'convert_url_with_sign',
    from: 'PC',
    rid,
    br,
    format: 'mp3',
  })}`;
  const data = rec(await fetchJson(url, { headers: { 'User-Agent': 'okhttp/4.10.0', Referer: 'http://www.kuwo.cn/' } }));
  const play = str(rec(data.data).url);
  if (num(data.code) !== 200 || !play) throw new UpstreamError('酷我 mobi 没给地址');
  return done(play, quality, 'mobi');
}

/** 第三方解析：直接 302 到酷我自己的 CDN（能拿到 320k） */
async function nxinxzUrl(rid: string, quality: Quality): Promise<ResolvedUrl> {
  const url = `https://music.nxinxz.com/kw.php?${queryString({ id: rid, level: quality === 'high' ? '320k' : '128k', type: 'mp3' })}`;
  const res = await fetchRaw(url, { headers: { Referer: 'https://music.nxinxz.com/' }, redirect: 'manual' });
  const location = res.location ?? '';
  if (res.status < 300 || res.status >= 400 || !/^https?:\/\/[^/]*kuwo\.cn\//i.test(location)) {
    throw new UpstreamError('nxinxz 没给地址');
  }
  return done(location, quality, 'nxinxz');
}

/** 第三方解析：回 JSON，只有 128k */
async function nianxinUrl(rid: string): Promise<ResolvedUrl> {
  const url = `https://mcp.nianxinxz.com/share/ceshi/kw.php?${queryString({ id: rid, level: '128kmp3' })}`;
  const data = rec(await fetchJson(url, { headers: { Referer: 'https://mcp.nianxinxz.com/' } }));
  const play = str(rec(data.data).url);
  if (num(data.code) !== 200 || !/^https?:\/\//i.test(play)) throw new UpstreamError('nianxin 没给地址');
  return done(play, 'standard', 'nianxin');
}

/** 三路并发对冲：mobi 在国内最快给它 350ms 先发优势；海外机房被卡时立刻并上两个解析器，谁先成功用谁 */
async function hedgedUrl(
  rid: string,
  quality: Quality,
  wrap: (promise: Promise<ResolvedUrl>) => Promise<ResolvedUrl>,
): Promise<ResolvedUrl> {
  const mobiP = wrap(mobiUrl(rid, quality));
  void mobiP.catch(() => {});
  const gotEarly = await Promise.race([
    mobiP.then((value) => ({ ok: true as const, value }), () => ({ ok: false as const })),
    new Promise<{ ok: false }>((resolve) => setTimeout(() => resolve({ ok: false }), 350)),
  ]);
  if (gotEarly.ok) return gotEarly.value;
  return Promise.any([mobiP, wrap(nxinxzUrl(rid, quality)), wrap(nianxinUrl(rid))]);
}

/**
 * 宽松取地址：不做服务器端大小验音，直接返回解析器给的地址。
 * 用于严格验音全被拒后的兜底（Netlify 海外机房探测国内 CDN 常被区域策略误伤）；
 * 若真是提示音/试听，会由浏览器端 loadedmetadata 按真实时长在出声前掐停并自动换歌。
 */
export async function kuwoLooseUrl(track: TrackRef, quality: Quality): Promise<ResolvedUrl> {
  try {
    return await hedgedUrl(encodeURIComponent(track.id), quality, (p) => p);
  } catch {
    throw new UpstreamError('酷我这条路没拿到地址');
  }
}

export const kuwo: SourceAdapter = {
  id: 'kuwo',

  async search(keyword, page) {
    try {
      return await searchWeb(keyword, page);
    } catch (error) {
      if (page !== 1) throw error;
      return searchRs(keyword, page);
    }
  },

  async searchArtists(keyword, page): Promise<ArtistRef[]> {
    const data = await searchKind(keyword, page, 'artist');
    return arr(data.abslist)
      .map((raw): ArtistRef | null => {
        const row = rec(raw);
        const id = idStr(row.ARTISTID);
        const name = str(row.ARTIST);
        if (!isListed({ id }) || !name) return null;
        const pic = str(row.PICPATH);
        return {
          source: 'kuwo',
          id,
          name,
          cover: pic ? `https://img1.kuwo.cn/star/starheads/${pic}` : undefined,
          songCount: num(row.SONGNUM),
          albumCount: num(row.ALBUMNUM),
        };
      })
      .filter((item): item is ArtistRef => item !== null);
  },

  async searchAlbums(keyword, page): Promise<AlbumRef[]> {
    const data = await searchKind(keyword, page, 'album');
    return arr(data.albumlist)
      .map((raw): AlbumRef | null => {
        const row = rec(raw);
        const id = idStr(row.albumid);
        const name = str(row.album) || str(row.name) || str(row.title);
        if (!isListed({ id }) || !name) return null;
        const pic = str(row.pic);
        return {
          source: 'kuwo',
          id,
          name,
          artist: str(row.artist),
          cover: pic ? `https://img1.kuwo.cn/star/albumcover/${pic}` : undefined,
          trackCount: num(row.musiccnt) ?? num(row.musicnum) ?? num(row.songnum),
          publishDate: str(row.pub).slice(0, 10) || undefined,
        };
      })
      .filter((item): item is AlbumRef => item !== null);
  },

  async artistTracks(artist): Promise<TrackRef[]> {
    // 酷我没有匿名的「歌手全部歌曲」接口：搜这个歌手的名字，再按歌手 id 筛
    if (!isListed(artist)) throw new UpstreamError('酷我歌手 id 不对');
    const data = await searchKind(artist.name, 1, 'music', { ...SONG_ONLY_PARAMS, rn: 50 });
    return arr(data.abslist)
      .filter((raw) => idStr(rec(raw).ARTISTID) === artist.id)
      .map(itemOf)
      .filter((item): item is TrackRef => item !== null);
  },

  async albumTracks(album): Promise<TrackRef[]> {
    if (!isListed(album)) throw new UpstreamError('酷我专辑 id 不对');
    const url = `https://search.kuwo.cn/r.s?${queryString({ stype: 'albuminfo', albumid: album.id, pn: 0, rn: 100, rformat: 'json', encoding: 'utf8', pcjson: 1 })}`;
    const data = rec(await fetchJson(url));
    return arr(data.musiclist)
      .map((raw) => {
        const track = itemOf(raw);
        // 专辑曲目接口不带封面，用专辑自己的
        return track && !track.cover && album.cover ? { ...track, cover: album.cover } : track;
      })
      .filter((item): item is TrackRef => item !== null);
  },

  async getUrl(track, quality) {
    const rid = encodeURIComponent(track.id);
    const checked = (promise: Promise<ResolvedUrl>) =>
      promise.then(async (resolved) => {
        // 文件大小要和时长对得上：对不上的多半是被塞了半截试听或提示音
        if (!(await verifyAudio(resolved.url, track.duration))) throw new UpstreamError('酷我给的不是完整音频');
        return resolved;
      });
    const hedgedP = hedgedUrl(rid, quality, checked);
    void hedgedP.catch(() => {});
    // 严格验音最多等 3.5 秒：海外机房被墙的 mobi 会挂满 8 秒，不能让它把整段总预算吃光，
    // 及时认输把剩下的时间留给上层做宽松兜底。
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        hedgedP,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new UpstreamError('酷我验音超时')), 3500);
        }),
      ]);
    } catch {
      throw new UpstreamError('酷我这条路没拿到完整地址');
    } finally {
      clearTimeout(timer);
    }
  },

  async getLyric(track) {
    const url = `https://www.kuwo.cn/openapi/v1/www/lyric/getlyric?${queryString({ musicId: track.id, httpsStatus: 1, reqId: randomUUID() })}`;
    const data = rec(await fetchJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } }));
    const pairs = arr(rec(data.data).lrclist)
      .map((row) => {
        const item = rec(row);
        return { time: num(item.time) ?? Number.NaN, text: str(item.lineLyric) };
      })
      .filter((pair) => Number.isFinite(pair.time) && pair.time >= 0 && pair.text !== '');
    if (pairs.length < 2) return null;
    return { lrc: lrcFromPairs(pairs) };
  },
};
