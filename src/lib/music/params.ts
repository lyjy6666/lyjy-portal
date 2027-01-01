/**
 * 把请求参数还原成一首歌，以及反过来拼成参数。纯函数。
 * 浏览器把歌曲坐标传给 /api/music/url 和 /api/music/lyric 时走这里，所以每一项都要校验。
 */
import { isSourceId, type Quality, type TrackRef } from './types';

export const QUALITIES: Quality[] = ['standard', 'high'];

const ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const TEXT_MAX = 120;
const URL_MAX = 600;

/** 歌词地址这类「服务器要替浏览器去取」的链接，只认这几个域名底下的 https */
const EXTRA_URL_HOSTS: Record<string, string[]> = {
  lyricUrl: ['migu.cn'],
  trcUrl: ['migu.cn'],
};
/** extra 里允许携带的键，其它一律丢掉 */
const EXTRA_PLAIN_KEYS = ['hash', 'albumId', 'albumAudioId', 'contentId', 'copyrightId', 'fee'];
const EXTRA_VALUE_RE = /^[A-Za-z0-9_.-]{1,80}$/;

export function isHttpUrl(value: string, hostSuffixes?: string[]): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && !hostSuffixes)) return false;
  if (url.username || url.password) return false;
  if (hostSuffixes && !hostSuffixes.some((suffix) => url.hostname.endsWith(suffix))) return false;
  return true;
}

function text(value: unknown, max = TEXT_MAX): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

export function trackToParams(track: TrackRef): URLSearchParams {
  const params = new URLSearchParams();
  params.set('source', track.source);
  params.set('id', track.id);
  params.set('title', track.title);
  params.set('artist', track.artist);
  if (track.album) params.set('album', track.album);
  if (track.duration) params.set('duration', String(Math.round(track.duration)));
  if (track.cover) params.set('cover', track.cover);
  if (track.extra && Object.keys(track.extra).length) params.set('extra', JSON.stringify(track.extra));
  return params;
}

/** 参数不合法就返回 null */
export function trackFromParams(read: (key: string) => string | null | undefined): TrackRef | null {
  const source = read('source');
  const id = read('id') ?? '';
  const title = text(read('title'));
  const artist = text(read('artist'));
  if (!isSourceId(source) || !ID_RE.test(id) || !title || !artist) return null;

  const extra: Record<string, string> = {};
  const rawExtra = read('extra');
  if (rawExtra && rawExtra.length <= 800) {
    try {
      const parsed: unknown = JSON.parse(rawExtra);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof value !== 'string') continue;
          if (EXTRA_URL_HOSTS[key]) {
            if (value.length <= URL_MAX && isHttpUrl(value, EXTRA_URL_HOSTS[key])) extra[key] = value;
          } else if (EXTRA_PLAIN_KEYS.includes(key) && EXTRA_VALUE_RE.test(value)) {
            extra[key] = value;
          }
        }
      }
    } catch {
      /* extra 不是 JSON：当没有带 */
    }
  }

  const duration = Number(read('duration'));
  const cover = text(read('cover'), URL_MAX);
  return {
    source,
    id,
    title,
    artist,
    album: text(read('album')) || undefined,
    duration: Number.isFinite(duration) && duration > 0 && duration < 36000 ? Math.round(duration) : undefined,
    cover: cover && isHttpUrl(cover) ? cover : undefined,
    extra: Object.keys(extra).length ? extra : undefined,
  };
}

export function qualityFromParams(value: unknown): Quality {
  return value === 'high' ? 'high' : 'standard';
}

/** 平台内的 id（歌、歌手、专辑的）：只认字母数字和 _ . - */
export function safeId(value: unknown): string {
  return typeof value === 'string' && ID_RE.test(value) ? value : '';
}

/** 歌手名、专辑名这类纯显示用的文字 */
export function cleanText(value: unknown, max = TEXT_MAX): string {
  return text(value, max);
}

/** 浏览器搜出来的关键词：去掉控制字符，最长 60 个字 */
export function cleanKeyword(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60) : '';
}

export function pageFromParams(value: unknown): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 50 ? page : 1;
}
