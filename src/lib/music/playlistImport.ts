/**
 * 免费音乐·外部歌单导入（服务端与纯函数部分）。
 *
 * 支持 5 个平台的公开歌单：网易云、QQ、酷狗、酷我、咪咕。
 * 输入可以是分享文案/链接/短链/纯数字歌单 ID；链接里抽不出歌单 ID 时也可走关键词搜歌单。
 * 单张歌单最多取 MAX_IMPORT_TRACKS（与 features/music/library.ts 的 1000 上限对齐）。
 *
 * 纯解析与字段映射函数放在上面，便于 vitest 直接测试；联网函数只在服务端路由里调用。
 */
import { createCipheriv, randomBytes } from 'node:crypto';
import { arr, firstStr, idStr, num, rec, str } from './json';
import { fetchJson, fetchRaw, queryString, UpstreamError } from './http';
import { isSourceId, SOURCE_LABELS, type SourceId, type TrackRef } from './types';

export const MAX_IMPORT_TRACKS = 1000;

export interface PlaylistSummary {
  platform: SourceId;
  /** 外部平台歌单 ID（QQ 的「我喜欢的音乐」用 profile:favorites 表示） */
  id: string;
  name: string;
  cover?: string;
  trackCount?: number;
  creator?: string;
  /** 是否「我喜欢的音乐」特殊歌单 */
  isLiked?: boolean;
}

export interface ParsedPlaylistInput {
  kind: 'id' | 'url' | 'short' | 'search';
  platform?: SourceId;
  id?: string;
  /** QQ 榜单（toplist）类型 */
  toplist?: boolean;
  keyword?: string;
  url?: string;
}

export interface PlaylistTracksResult {
  playlist: PlaylistSummary;
  tracks: TrackRef[];
  /** 标称总首数（未知则等于实际返回数） */
  totalCount: number;
  /** 标称首数超过 1000 首被截断时为 true */
  truncated: boolean;
}

/* ---------------------------------------------------------------- 纯函数：输入解析 */

const URL_IN_TEXT_RE = /https?:\/\/[^\s"'<>（）()【】\[\]「」，。；、！？!]+/i;

/** 只给平台分享域名做短链跳转，避免 SSRF 去撞内网或任意外站 */
const ALLOWED_SHARE_HOSTS = [
  'music.163.com', '163cn.tv', 'music.126.net',
  'qq.com', 'qqmusic.qq.com', 'y.qq.com',
  'kugou.com', 'kugou.net',
  'kuwo.cn',
  'migu.cn',
];

export function isAllowedShareUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_SHARE_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function normalizeCover(url: string): string | undefined {
  if (!url) return undefined;
  const httpsUrl = url.startsWith('http://') ? `https://${url.slice(7)}` : url;
  try {
    const u = new URL(httpsUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    return httpsUrl;
  } catch {
    return undefined;
  }
}

function cleanCover(u: string): string | undefined {
  return normalizeCover(str(u));
}

function durationSec(raw: unknown, ms = false): number | undefined {
  const n = num(raw);
  if (!n || n <= 0) return undefined;
  const sec = ms ? Math.round(n / 1000) : Math.round(n);
  return sec > 0 && sec < 36000 ? sec : undefined;
}

/** 从分享文案或链接里提取歌单线索；解析不出具体 ID 时返回 kind='search' */
export function parsePlaylistInput(rawInput: string, hintPlatform?: SourceId | 'auto'): ParsedPlaylistInput {
  const input = rawInput.trim().slice(0, 500);
  const hint = hintPlatform && hintPlatform !== 'auto' ? hintPlatform : undefined;

  if (/^\d{1,20}$/.test(input)) {
    return hint ? { kind: 'id', platform: hint, id: input } : { kind: 'search', keyword: input };
  }

  const matchedUrl = (input.match(URL_IN_TEXT_RE)?.[0] || '').replace(/[.,;!?，。；！？]+$/, '');
  if (matchedUrl) {
    let u: URL;
    try { u = new URL(matchedUrl); } catch { return { kind: 'search', keyword: input.slice(0, 60) }; }
    const host = u.hostname.toLowerCase();
    const href = matchedUrl;

    // 明显是短链分享域名的，交给服务端展开后再解析
    if (host === '163cn.tv' || host === 'c6.y.qq.com' || (host.endsWith('.kugou.com') && u.pathname.includes('/share'))) {
      return { kind: 'short', url: href, platform: hint };
    }

    if (host.endsWith('music.163.com') || host === 'music.163.com') {
      const hash = u.hash.startsWith('#') ? u.hash.slice(1) : '';
      const hashQ = hash.includes('?') ? new URLSearchParams(hash.slice(hash.indexOf('?') + 1)) : new URLSearchParams();
      const hashId = hash.match(/\/playlist\/(\d+)/)?.[1] || '';
      const m = u.pathname.match(/\/playlist\/(\d+)/);
      const id = m?.[1] || hashId || ((u.pathname.includes('playlist') || hash.includes('playlist')) ? (u.searchParams.get('id') || hashQ.get('id') || '') : '');
      if (id) return { kind: 'url', platform: 'netease', id };
    }

    if (host.endsWith('qq.com')) {
      const m = u.pathname.match(/\/playlist\/(\d+)/);
      const top = u.pathname.match(/\/toplist\/(\d+)/);
      const qid = u.searchParams.get('disstid') || (u.pathname.includes('playlist') ? u.searchParams.get('id') || '' : '');
      if (top?.[1]) return { kind: 'url', platform: 'qq', id: top[1], toplist: true };
      const id = m?.[1] || qid;
      if (id) return { kind: 'url', platform: 'qq', id };
    }

    if (host.endsWith('kugou.com')) {
      const special = u.searchParams.get('specialid') || '';
      const m = u.pathname.match(/(?:songlist|single|special)\/(\d+)/);
      const id = special || m?.[1] || '';
      if (id) return { kind: 'url', platform: 'kugou', id };
    }

    if (host.endsWith('kuwo.cn')) {
      const m = u.pathname.match(/playlist_detail\/(\d+)/) || u.pathname.match(/playlist\/detail\/(\d+)/);
      const id = m?.[1] || u.searchParams.get('pid') || u.searchParams.get('playlistId') || '';
      if (id && (m || u.pathname.includes('playlist') || u.searchParams.has('pid'))) {
        return { kind: 'url', platform: 'kuwo', id };
      }
    }

    if (host.endsWith('migu.cn')) {
      const m = u.pathname.match(/playlist\/(\d+)/);
      const id = m?.[1] || (u.pathname.includes('playlist') ? u.searchParams.get('playlistId') || u.searchParams.get('id') || '' : '');
      if (id) return { kind: 'url', platform: 'migu', id };
    }

    // 是链接但没认出歌单格式：当关键词搜标题没意义，返回错误交给上层提示
    return { kind: 'search', keyword: '', platform: hint };
  }

  return { kind: 'search', keyword: input.slice(0, 60), platform: hint };
}

/* ---------------------------------------------------------------- 纯函数：曲目字段映射 */

function dedupeTracks(list: TrackRef[]): TrackRef[] {
  const seen = new Set<string>();
  const out: TrackRef[] = [];
  for (const t of list) {
    if (!t || !t.id || !t.title || !t.artist) continue;
    const key = `${t.source}:${t.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

export function neteaseTrackOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const id = idStr(row.id);
  const title = str(row.name);
  if (!/^\d+$/.test(id) || !title) return null;
  const arList = arr(row.ar).length ? arr(row.ar) : arr(row.artists);
  const artist = arList.map((a) => str(rec(a).name)).filter(Boolean).join('、') || '未知歌手';
  const al = rec(row.al).picUrl ? rec(row.al) : rec(row.album);
  return {
    source: 'netease',
    id,
    title,
    artist,
    album: str(al.name) || undefined,
    duration: durationSec(row.dt ?? row.duration, true),
    cover: cleanCover(str(al.picUrl)),
    extra: row.fee !== undefined ? { fee: String(num(row.fee) ?? 0) } : undefined,
  };
}

export function qqTrackOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const album = rec(row.album);
  const mid = str(row.songmid) || str(row.mid);
  const title = firstStr(row.songname, row.title);
  if (!mid || !title) return null;
  const singerList = arr(row.singer);
  const artist = singerList.length
    ? singerList.map((s) => str(rec(s).name)).filter(Boolean).join('、')
    : str(row.singerName) || '未知歌手';
  const albumMid = str(row.albummid) || str(album.mid);
  return {
    source: 'qq',
    id: mid,
    title,
    artist: artist || '未知歌手',
    album: firstStr(row.albumname, album.title) || undefined,
    duration: durationSec(row.interval ?? row.duration),
    cover: albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : cleanCover(str(row.cover)),
  };
}

export function kugouTrackOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const hash = str(row.hash).toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(hash)) return null;
  let title = str(row.songname) || str(row.songname_original);
  let artist = str(row.singername);
  if (!title) {
    const filename = str(row.filename);
    const sep = filename.indexOf(' - ');
    if (sep >= 0) {
      artist = artist || filename.slice(0, sep).trim();
      title = filename.slice(sep + 3).trim();
    } else {
      title = filename;
    }
  }
  if (!title) return null;
  const extra: Record<string, string> = {};
  if (idStr(row.album_id)) extra.albumId = idStr(row.album_id);
  if (idStr(row.album_audio_id)) extra.albumAudioId = idStr(row.album_audio_id);
  return {
    source: 'kugou',
    id: hash,
    title,
    artist: artist || '未知歌手',
    album: str(row.album_name) || undefined,
    duration: durationSec(row.duration),
    extra: Object.keys(extra).length ? extra : undefined,
  };
}

export function kuwoTrackOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const id = idStr(row.id) || idStr(row.rid);
  const title = firstStr(row.name, row.songname);
  if (!/^\d+$/.test(id) || !title) return null;
  const pic = str(row.pic);
  const cover = pic ? (pic.startsWith('http') ? pic : `https://img1.kuwo.cn/star/albumcover/${pic}`) : undefined;
  return {
    source: 'kuwo',
    id,
    title,
    artist: firstStr(row.artist, row.artist_name) || '未知歌手',
    album: str(row.album) || undefined,
    duration: durationSec(row.duration),
    cover: cleanCover(cover || ''),
  };
}

export function miguPlaylistTrackOf(raw: unknown): TrackRef | null {
  const row = rec(raw);
  const contentId = str(row.contentId) || idStr(row.contentId);
  const id = idStr(row.songId) || idStr(row.id) || contentId;
  const title = firstStr(row.songName, row.name);
  if (!id || !title) return null;
  const singers = arr(row.singerList).length ? arr(row.singerList) : arr(row.singers);
  const artist = singers.map((s) => str(rec(s).name)).filter(Boolean).join('、') || str(row.singer) || '未知歌手';
  const albumRaw = row.album;
  const album = typeof albumRaw === 'string' ? albumRaw : str(rec(albumRaw).name);
  const img1 = str(row.img1);
  const cover = str(row.musicListPicUrl) || (img1 ? (img1.startsWith('http') ? img1 : `https://d.musicapp.migu.cn${img1}`) : '');
  const extra: Record<string, string> = {
    contentId: contentId || id,
    copyrightId: str(row.copyrightId),
    lyricUrl: firstStr(row.lrcUrl, row.lyricUrl),
  };
  Object.keys(extra).forEach((k) => { if (!extra[k]) delete extra[k]; });
  return {
    source: 'migu',
    id,
    title,
    artist,
    album: album || undefined,
    duration: durationSec(row.duration),
    cover: cleanCover(cover),
    extra: Object.keys(extra).length ? extra : undefined,
  };
}

/* ---------------------------------------------------------------- 网易云 weapi 加密（纯本地） */

const WEAPI_NONCE = '0CoJUm6Qyw8W8jud';
const WEAPI_IV = Buffer.from('0102030405060708', 'utf8');
const WEAPI_MODULUS = BigInt(`0x${'00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7'}`);

function aesCbcBase64(text: string, key: string): string {
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(key, 'utf8'), WEAPI_IV);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

export function weapiForm(obj: Record<string, unknown>, csrfToken = ''): string {
  const text = JSON.stringify({ ...obj, csrf_token: csrfToken });
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let secret = '';
  for (const b of randomBytes(16)) secret += alphabet[b % alphabet.length];
  const params = aesCbcBase64(aesCbcBase64(text, WEAPI_NONCE), secret);
  const reversed = secret.split('').reverse().join('');
  const m = BigInt(`0x${Buffer.from(reversed, 'utf8').toString('hex')}`);
  const encSecKey = modPow(m, 0x10001n, WEAPI_MODULUS).toString(16).padStart(256, '0');
  return new URLSearchParams({ params, encSecKey }).toString();
}

export function csrfFromCookie(cookie: string): string {
  return (cookie.match(/(?:^|;\s*)__csrf=([^;]+)/)?.[1]) || '';
}

export async function weapiPost<T = Record<string, unknown>>(path: string, obj: Record<string, unknown>, cookie = ''): Promise<T> {
  const data = rec(await fetchJson(`https://music.163.com${path}`, {
    method: 'POST',
    headers: {
      Referer: 'https://music.163.com/',
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: weapiForm(obj, csrfFromCookie(cookie)),
  }));
  return data as T;
}

/* ---------------------------------------------------------------- 公开歌单：关键词搜索 */

/* ---------------------------------------------------------------- 公开歌单：曲目拉取（辅助） */

async function searchNeteaseLists(keyword: string): Promise<PlaylistSummary[]> {
  const url = `https://music.163.com/api/cloudsearch/pc?${queryString({ s: keyword, type: 1000, limit: 12, offset: 0 })}`;
  const res = rec(rec(await fetchJson(url, { headers: { Referer: 'https://music.163.com/' } })).result);
  const out: PlaylistSummary[] = [];
  for (const raw of arr(res.playlists)) {
    const r = rec(raw);
    const id = idStr(r.id);
    const name = str(r.name);
    if (!id || !name) continue;
    out.push({
      platform: 'netease',
      id,
      name,
      cover: cleanCover(str(r.coverImgUrl)),
      trackCount: num(r.trackCount),
      creator: str(rec(r.creator).nickname) || undefined,
    });
  }
  return out;
}

async function searchQqLists(keyword: string): Promise<PlaylistSummary[]> {
  const url = `http://c.y.qq.com/soso/fcgi-bin/client_music_search_songlist?${queryString({
    query: keyword, page_no: 0, num_per_page: 12, format: 'json', remoteplace: 'txt.yqq.playlist', flag_qc: 0,
  })}`;
  const res = rec(rec(await fetchJson(url, { headers: { Referer: 'https://y.qq.com/portal/search.html' } })).data);
  const out: PlaylistSummary[] = [];
  for (const raw of arr(res.list)) {
    const r = rec(raw);
    const id = idStr(r.dissid) || idStr(r.id);
    const name = str(r.dissname) || str(r.title);
    if (!id || !name) continue;
    out.push({
      platform: 'qq',
      id,
      name,
      cover: cleanCover(firstStr(r.imgurl, r.picurl, r.logo)),
      trackCount: num(r.songnum) ?? num(r.song_count) ?? num(r.song_num),
      creator: str(r.creatorname) || str(r.nickname) || undefined,
    });
  }
  return out;
}

async function searchKugouLists(keyword: string): Promise<PlaylistSummary[]> {
  const url = `https://mobiles.kugou.com/api/v3/search/special?${queryString({ format: 'json', keyword, page: 1, pagesize: 12 })}`;
  const data = rec(rec(await fetchJson(url)).data);
  const out: PlaylistSummary[] = [];
  for (const raw of arr(data.info)) {
    const r = rec(raw);
    const id = idStr(r.specialid);
    const name = str(r.specialname);
    if (!id || !name) continue;
    out.push({
      platform: 'kugou',
      id,
      name,
      cover: cleanCover(str(r.imgurl)),
      trackCount: num(r.songcount),
      creator: str(r.nickname) || undefined,
    });
  }
  return out;
}

async function searchKuwoLists(keyword: string): Promise<PlaylistSummary[]> {
  const url = `https://search.kuwo.cn/r.s?${queryString({
    all: keyword, ft: 'playlist', itemset: 'web', client: 'kt', pn: 0, rn: 12, rformat: 'json', encoding: 'utf8', pcjson: 1,
  })}`;
  const res = rec(await fetchJson(url));
  const out: PlaylistSummary[] = [];
  for (const raw of arr(res.abslist)) {
    const r = rec(raw);
    const id = idStr(r.DC_TARGETID) || idStr(r.playlistid);
    const name = str(r.name);
    if (!id || !name) continue;
    out.push({
      platform: 'kuwo',
      id,
      name,
      cover: cleanCover(firstStr(r.pic, r.hts_pic)),
      trackCount: num(r.songnum),
      creator: str(r.nickname) || undefined,
    });
  }
  return out;
}

async function searchMiguLists(keyword: string): Promise<PlaylistSummary[]> {
  const sw = JSON.stringify({ song: 0, album: 0, singer: 0, tagSong: 0, mvSong: 0, songlist: 1, bestShow: 0 });
  const url = `https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do?${queryString({
    ua: 'Android_migu', version: '5.0.1', text: keyword, pageNo: 1, pageSize: 12, searchSwitch: sw,
  })}`;
  const res = rec(rec(await fetchJson(url, { headers: { Referer: 'https://music.migu.cn/' } })).songListResultData);
  const out: PlaylistSummary[] = [];
  for (const raw of arr(res.result)) {
    const r = rec(raw);
    const id = idStr(r.id);
    const name = str(r.name);
    if (!id || !name) continue;
    out.push({
      platform: 'migu',
      id,
      name,
      cover: cleanCover(str(r.musicListPicUrl)),
      trackCount: num(r.musicNum),
    });
  }
  return out;
}

export async function searchPlaylists(keyword: string, platforms?: SourceId[]): Promise<{ items: PlaylistSummary[]; failed: SourceId[] }> {
  const kw = keyword.trim().slice(0, 60);
  if (!kw) return { items: [], failed: [] };
  const wanted = (platforms?.length ? platforms : (['kuwo', 'migu', 'netease', 'qq', 'kugou'] as SourceId[])).filter(isSourceId);
  const runners: Record<SourceId, (k: string) => Promise<PlaylistSummary[]>> = {
    netease: searchNeteaseLists, qq: searchQqLists, kugou: searchKugouLists, kuwo: searchKuwoLists, migu: searchMiguLists,
  };
  const settled = await Promise.allSettled(wanted.map((p) => runners[p](kw)));
  const items: PlaylistSummary[] = [];
  const failed: SourceId[] = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value.slice(0, 12));
    else failed.push(wanted[i]);
  });
  return { items, failed };
}

/* ---------------------------------------------------------------- 公开歌单：拉曲目 */

function finishResult(playlist: PlaylistSummary, tracks: TrackRef[], totalHint: number | undefined, cap: number): PlaylistTracksResult {
  const clean = dedupeTracks(tracks).slice(0, cap);
  const totalCount = totalHint && totalHint > 0 ? totalHint : clean.length;
  return { playlist: { ...playlist, trackCount: totalCount }, tracks: clean, totalCount, truncated: totalCount > clean.length };
}

async function fetchNeteaseTracks(id: string, cookie: string | undefined, cap: number): Promise<PlaylistTracksResult> {
  const data = await weapiPost<Record<string, unknown>>('/weapi/v6/playlist/detail', {
    id: String(id), offset: 0, total: true, limit: cap, n: cap, s: 8,
  }, cookie);
  if (num(data.code) !== 200) throw new UpstreamError('网易云歌单不存在或需要登录后查看');
  const pl = rec(data.playlist);
  const name = str(pl.name) || '网易云歌单';
  const trackIds = arr(pl.trackIds).map((t) => idStr(rec(t).id)).filter(Boolean);
  const initialTracks = arr(pl.tracks);
  let tracks: TrackRef[];
  // 匿名情况下 tracks 只给前 10 首，但 trackIds 是全的：按 ID 分批补详情并恢复原顺序
  if (trackIds.length > initialTracks.length) {
    const byId = new Map<string, TrackRef>();
    for (const t of initialTracks) {
      const mapped = neteaseTrackOf(t);
      if (mapped) byId.set(mapped.id, mapped);
    }
    const wantedIds = trackIds.slice(0, cap).filter((tid) => !byId.has(tid));
    for (let i = 0; i < wantedIds.length; i += 400) {
      const batch = wantedIds.slice(i, i + 400);
      const detail = await weapiPost<Record<string, unknown>>('/weapi/v3/song/detail', {
        c: JSON.stringify(batch.map((bid) => ({ id: Number(bid) || bid }))),
        ids: JSON.stringify(batch.map(Number)),
      }, cookie);
      for (const t of arr(detail.songs)) {
        const mapped = neteaseTrackOf(t);
        if (mapped) byId.set(mapped.id, mapped);
      }
    }
    tracks = [];
    for (const tid of trackIds.slice(0, cap)) {
      const hit = byId.get(tid);
      if (hit) tracks.push(hit);
    }
  } else {
    tracks = initialTracks.map(neteaseTrackOf).filter((t): t is TrackRef => t !== null);
  }
  return finishResult({
    platform: 'netease',
    id: String(id),
    name,
    cover: cleanCover(str(pl.coverImgUrl)),
    creator: str(rec(pl.creator).nickname) || undefined,
  }, tracks, num(pl.trackCount), cap);
}

async function fetchQqTracks(id: string, cookie: string | undefined, cap: number, toplist?: boolean): Promise<PlaylistTracksResult> {
  if (toplist) {
    const body = JSON.stringify({ comm: { ct: '24', cv: '0' }, req: { module: 'musicToplist.ToplistInfoServer', method: 'GetDetail', param: { topId: Number(id), offset: 0, num: cap } } });
    const res = rec(await fetchJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST', headers: { Referer: 'https://y.qq.com/', 'Content-Type': 'application/json' }, body,
    }));
    const data = rec(rec(rec(res.req).data).data);
    const rawSongs = arr(data.song);
    const tracks = rawSongs.map((raw): TrackRef | null => {
      const r = rec(raw);
      const sid = idStr(r.songId) || str(r.mid);
      if (!sid || !str(r.title)) return null;
      return qqTrackOf({ mid: str(r.mid) || sid, title: r.title, singer: [{ name: r.singerName }], albummid: r.albumMid, interval: r.interval });
    }).filter((t): t is TrackRef => t !== null);
    return finishResult({ platform: 'qq', id: String(id), name: str(data.title) || 'QQ 排行榜' }, tracks, num(data.totalNum), cap);
  }

  const params = queryString({
    type: 1, json: 1, utf8: 1, onlysong: 0, disstid: id, format: 'json', g_tk: 5381, loginUin: 0, hostUin: 0,
    inCharset: 'utf8', outCharset: 'utf-8', notice: 0, platform: 'yqq', needNewCode: 0,
  });
  const res = await fetchRaw(`https://i.y.qq.com/qzone-music/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?${params}`, {
    headers: { Referer: 'https://y.qq.com/', ...(cookie ? { Cookie: cookie } : {}) },
  });
  let text = res.text.replace(/^﻿/, '');
  const paren = text.match(/^[^(]*\(([\s\S]*)\)\s*$/);
  if (paren) text = paren[1];
  const json = rec(JSON.parse(text));
  const cd = rec(arr(json.cdlist)[0]);
  if (!cd.dissname && !Array.isArray(cd.songlist)) throw new UpstreamError('QQ 歌单不存在或未公开');
  const tracks = arr(cd.songlist).map(qqTrackOf).filter((t): t is TrackRef => t !== null);
  return finishResult({
    platform: 'qq', id: String(id), name: str(cd.dissname) || 'QQ 歌单', cover: cleanCover(str(cd.logo)), creator: str(cd.nickname) || undefined,
  }, tracks, num(cd.songnum) ?? tracks.length, cap);
}

async function fetchKugouTracks(id: string, cap: number): Promise<PlaylistTracksResult> {
  const tracks: TrackRef[] = [];
  let total = 0;
  let name = '';
  const pageSize = 100;
  for (let page = 1; page <= 15 && tracks.length < cap; page++) {
    const url = `https://mobiles.kugou.com/api/v5/special/song?${queryString({ format: 'json', specialid: id, page, pagesize: pageSize })}`;
    const data = rec(rec(await fetchJson(url)).data);
    const info = arr(data.info);
    total = num(data.total) || total;
    if (!name && str(info[0] ? rec(info[0]).specialname : '')) name = str(rec(info[0]).specialname);
    if (!info.length) break;
    for (const item of info) {
      const t = kugouTrackOf(item);
      if (t) tracks.push(t);
    }
    if (tracks.length >= total || info.length < pageSize) break;
  }
  if (!tracks.length) throw new UpstreamError('酷狗歌单为空或不存在');
  return finishResult({ platform: 'kugou', id: String(id), name: name || `酷狗歌单 ${id}` }, tracks, total || tracks.length, cap);
}

async function fetchKuwoTracks(id: string, cap: number): Promise<PlaylistTracksResult> {
  const tracks: TrackRef[] = [];
  let total = 0;
  let name = '';
  let cover = '';
  let creator = '';
  const pageSize = 50;
  for (let pn = 0; pn < 30 && tracks.length < cap; pn++) {
    const url = `http://nplserver.kuwo.cn/pl.svc?${queryString({
      op: 'getlistinfo', pid: id, pn, rn: pageSize, encode: 'utf8', keyset: 'pl2012', identity: 'kuwo', pcmp4: 1, vipver: 1, newver: 1,
    })}`;
    const data = rec(await fetchJson(url, { headers: { Referer: 'http://www.kuwo.cn/' } }));
    const list = arr(data.musiclist);
    total = num(data.total) || total;
    if (!name) {
      name = str(data.title);
      cover = str(data.pic);
      creator = str(data.uname);
    }
    if (!list.length) break;
    for (const item of list) {
      const t = kuwoTrackOf(item);
      if (t) tracks.push(t);
    }
    if (tracks.length >= total || list.length < pageSize) break;
  }
  if (!tracks.length) throw new UpstreamError('酷我歌单为空或不存在');
  return finishResult({ platform: 'kuwo', id: String(id), name: name || `酷我歌单 ${id}`, cover: cleanCover(cover), creator }, tracks, total || tracks.length, cap);
}

async function fetchMiguTracks(id: string, cap: number): Promise<PlaylistTracksResult> {
  const tracks: TrackRef[] = [];
  let total = 0;
  const pageSize = 50;
  for (let pageNo = 1; pageNo <= 25 && tracks.length < cap; pageNo++) {
    const url = `https://app.c.nf.migu.cn/MIGUM3.0/resource/playlist/song/v2.0?${queryString({ pageNo, pageSize, playlistId: id })}`;
    const res = rec(await fetchJson(url, { headers: { Referer: 'https://music.migu.cn/' } }));
    const data = rec(res.data);
    const list = arr(data.songList);
    total = num(data.totalCount) || total;
    if (!list.length) break;
    for (const item of list) {
      const t = miguPlaylistTrackOf(item);
      if (t) tracks.push(t);
    }
    if (tracks.length >= total || list.length < pageSize) break;
  }
  if (!tracks.length) throw new UpstreamError('咪咕歌单为空或不存在');
  return finishResult({ platform: 'migu', id: String(id), name: `咪咕歌单 ${id}` }, tracks, total || tracks.length, cap);
}

/* ---------------------------------------------------------------- 短链展开（严格域名白名单） */

export async function expandShareUrl(url: string): Promise<string> {
  let current = url;
  for (let i = 0; i < 6; i++) {
    if (!isAllowedShareUrl(current)) throw new UpstreamError('不支持这个链接的域名');
    const res = await fetchRaw(current, { redirect: 'manual', headers: { Referer: 'https://music.163.com/' } });
    if (res.status >= 300 && res.status < 400 && res.location) {
      const next = new URL(res.location, current).toString();
      if (!isAllowedShareUrl(next)) return current;
      current = next;
      continue;
    }
    // 有些短链返回 HTML 再 JS 跳转，尝试在 HTML 里找目标歌单地址
    if (res.text && res.text.includes('http')) {
      const m = res.text.match(/https?:\/\/(?:y\.qq\.com|i\.y\.qq\.com|music\.163\.com|www\.kuwo\.cn|www\.kugou\.com)[^\s"'<>]+/i);
      if (m) return m[0].replace(/&amp;/g, '&');
    }
    return current;
  }
  return current;
}

export async function resolvePlaylistInput(input: string, hintPlatform?: SourceId | 'auto'): Promise<ParsedPlaylistInput> {
  let parsed = parsePlaylistInput(input, hintPlatform);
  if (parsed.kind === 'short' && parsed.url) {
    const expanded = await expandShareUrl(parsed.url);
    parsed = parsePlaylistInput(expanded, hintPlatform);
  }
  return parsed;
}

export async function fetchPublicPlaylistTracks(
  platform: SourceId,
  id: string,
  opts: { cookie?: string; cap?: number; toplist?: boolean; hintName?: string } = {},
): Promise<PlaylistTracksResult> {
  const cap = Math.min(Math.max(opts.cap ?? MAX_IMPORT_TRACKS, 1), MAX_IMPORT_TRACKS);
  let result: PlaylistTracksResult;
  if (platform === 'netease') result = await fetchNeteaseTracks(id, opts.cookie, cap);
  else if (platform === 'qq') result = await fetchQqTracks(id, opts.cookie, cap, opts.toplist);
  else if (platform === 'kugou') result = await fetchKugouTracks(id, cap);
  else if (platform === 'kuwo') result = await fetchKuwoTracks(id, cap);
  else if (platform === 'migu') result = await fetchMiguTracks(id, cap);
  else throw new UpstreamError('不支持的平台');
  if (opts.hintName && (!result.playlist.name || /^(咪咕|酷狗)歌单 \d+$/.test(result.playlist.name))) {
    result = { ...result, playlist: { ...result.playlist, name: opts.hintName } };
  }
  return result;
}

export const PLATFORM_LABELS = SOURCE_LABELS;
