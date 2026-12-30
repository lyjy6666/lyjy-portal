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

/**
 * 文件大小和时长对不对得上。128k 的歌每秒约 16KB；
 * 比每秒 4KB 还小的，多半是半截试听或一段提示音，不是完整的歌。
 * 纯函数，方便测。
 */
export function sizeMatchesDuration(size: number, duration?: number): boolean {
  if (duration && duration > 0) {
    return size >= duration * 4000 && size <= duration * 60000 + 2_000_000;
  }
  // 不知道时长：只排除明显太小的
  return size >= 150_000;
}

/**
 * 量一下这个地址背后有没有一首完整的歌（主要防半截试听/提示音）。
 * 注意播放的是用户浏览器（在国内），不是这台服务器：服务器在海外机房 HEAD 国内 CDN 被拒或超时很常见，
 * 所以只有明确拿到 200 且文件过小才判假；403/405 或超时都当作可放，交给前端播放看门狗兜底。
 */
export async function verifyAudio(url: string, duration?: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA_PC }, signal: controller.signal });
    if (!res.ok) return res.status !== 404 && res.status !== 410;
    const size = Number(res.headers.get('content-length'));
    if (!Number.isFinite(size) || size <= 0) return true;
    return sizeMatchesDuration(size, duration);
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
  }
}
