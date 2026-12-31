/**
 * 服务器这边向上游发请求的小工具：超时、浏览器 UA、一小段内存缓存。
 * 只在接口（/api/music/*）里用，不要在页面代码里引用。
 */
import { randomUUID } from 'node:crypto';

/** 上游是面向浏览器和客户端的接口，带上普通的桌面 UA 最稳 */
export const UA_PC =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export class UpstreamError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export interface UpstreamInit {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  /** 要拿 302 的 Location 时用 manual */
  redirect?: 'follow' | 'manual';
}

export interface UpstreamResponse {
  status: number;
  text: string;
  location: string | null;
}

const DEFAULT_TIMEOUT = 8000;

export async function fetchRaw(url: string, init: UpstreamInit = {}, timeoutMs = DEFAULT_TIMEOUT): Promise<UpstreamResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: init.method ?? 'GET',
      headers: { 'User-Agent': UA_PC, ...init.headers },
      body: init.body,
      redirect: init.redirect ?? 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    return { status: res.status, text, location: res.headers.get('location') };
  } catch (error) {
    if (error instanceof UpstreamError) throw error;
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new UpstreamError(aborted ? '上游超时' : '上游连接失败');
  } finally {
    clearTimeout(timer);
  }
}

/** 拿正文；4xx/5xx 当作失败 */
export async function fetchText(url: string, init: UpstreamInit = {}, timeoutMs = DEFAULT_TIMEOUT): Promise<string> {
  const res = await fetchRaw(url, init, timeoutMs);
  if (res.status >= 400) throw new UpstreamError(`上游返回 ${res.status}`, res.status);
  return res.text;
}

/** 拿 JSON；不是 JSON 也当失败 */
export async function fetchJson<T = unknown>(url: string, init: UpstreamInit = {}, timeoutMs = DEFAULT_TIMEOUT): Promise<T> {
  const raw = await fetchText(url, init, timeoutMs);
  return parseJson<T>(raw);
}

/** 有的上游会在 JSON 前面塞一个 BOM，或者用单引号包一层 JSONP */
export function parseJson<T = unknown>(raw: string): T {
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, '')) as T;
  } catch {
    throw new UpstreamError('上游返回的不是 JSON');
  }
}

export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    search.set(key, String(value));
  }
  return search.toString();
}

export const randomId = (): string => randomUUID();

/* ---------------------------------------------------------------- 内存缓存 */

const mem = new Map<string, { value: unknown; expireAt: number }>();
const MAX_ENTRIES = 600;

function prune() {
  if (mem.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of mem) {
    if (entry.expireAt <= now) mem.delete(key);
  }
  // 还超就删最早放进去的
  while (mem.size > MAX_ENTRIES) {
    const oldest = mem.keys().next().value;
    if (oldest === undefined) break;
    mem.delete(oldest);
  }
}

export function memoGet<T>(key: string): T | undefined {
  const hit = mem.get(key);
  return hit && hit.expireAt > Date.now() ? (hit.value as T) : undefined;
}

export function memoSet(key: string, value: unknown, ttlMs: number) {
  mem.set(key, { value, expireAt: Date.now() + ttlMs });
  prune();
}

/** 同一个键在 ttl 内只真正取一次；失败不缓存 */
export async function memo<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = memoGet<T>(key);
  if (hit !== undefined) return hit;
  const value = await loader();
  memoSet(key, value, ttlMs);
  return value;
}

/** 最近取失败的东西记一小会儿，免得每来一个请求都去撞同一个上游 */
export function recentlyFailed(key: string): boolean {
  const hit = mem.get(`fail:${key}`);
  return Boolean(hit && hit.expireAt > Date.now());
}

export function markFailed(key: string, ttlMs: number) {
  memoSet(`fail:${key}`, true, ttlMs);
}

/** 给一步加上总时长：超了就当这一步没结果（返回 null），不抛错 */
export function within<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      () => { clearTimeout(timer); resolve(null); },
    );
  });
}

/* ---------------------------------------------------------------- 音频体检 */

/** 酷我 CDN 上实测抓到的三段固定语音提示录音的字节大小（登录过期 / 看广告免费听 / 第三段提醒） */
const PROMPT_SIZES = new Set([76766, 101273, 179328]);

/**
 * 文件大小和时长对不对得上。128k 的歌每秒约 16KB；
 * 比每秒 4KB 还小的，多半是半截试听或一段提示音，不是完整的歌。
 * 纯函数，方便测。
 */
export function sizeMatchesDuration(size: number, duration?: number): boolean {
  if (PROMPT_SIZES.has(size)) return false;
  // 实测提示音都在 180KB 以内，而正常歌曲最小也在 1.5MB 以上：45 秒以上的歌不可能小于 350KB
  if (duration && duration >= 45 && size < 350_000) return false;
  if (duration && duration > 0) {
    return size >= duration * 4000 && size <= duration * 60000 + 2_000_000;
  }
  // 不知道时长：按原有约定排除明显太小的，精确提示音大小已在上面黑名单拦掉
  return size >= 150_000;
}

/** 只拿响应头里的总字节数，不把整首歌下载下来：先试 HEAD，不行就用 Range: bytes=0-0 读 Content-Range 后立刻掐断 */
export async function probeAudioSize(url: string, timeoutMs = 3500): Promise<number | null> {
  const deadline = Date.now() + timeoutMs;
  const tryFetch = async (method: 'HEAD' | 'GET', headers: Record<string, string>): Promise<number | null> => {
    const left = deadline - Date.now();
    if (left <= 200) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), left);
    try {
      const res = await fetch(url, { method, headers: { 'User-Agent': UA_PC, ...headers }, signal: controller.signal });
      const cr = res.headers.get('content-range') || '';
      const rangeTotal = /\/(\d+)\s*$/.exec(cr)?.[1];
      const cl = Number(res.headers.get('content-length'));
      // 关流：Range 请求一般 1 字节，服务端若不理 Range 也不会把整首拖下来
      void res.body?.cancel().catch(() => {});
      if (rangeTotal) return Number(rangeTotal);
      if (res.status === 200 && Number.isFinite(cl) && cl > 0) return cl;
      if (method === 'HEAD' && (res.status === 404 || res.status === 410)) return -1;
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const head = await tryFetch('HEAD', {});
  if (head !== null) return head;
  return tryFetch('GET', { Range: 'bytes=0-0' });
}

/**
 * 量一下这个地址背后有没有一首完整的歌（主要防酷我的语音提示 MP3 与半截试听）。
 * 量得到大小就严格按大小判（连登录过期语音一起拦掉）；两头都量不到（如海外机房连国内 CDN 完全不通）才放行交浏览器试。
 */
export async function verifyAudio(url: string, duration?: number): Promise<boolean> {
  const size = await probeAudioSize(url, 3500);
  if (size === -1) return false; // 明确 404/410
  if (size === null) return true;
  return sizeMatchesDuration(size, duration);
}
