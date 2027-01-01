const DEFAULT_COLLECTOR = 'http://ffzy5.tv/api.php/provide/vod/';
export const NO_STORE = { 'Cache-Control': 'no-store' };

// Netlify 的各个实例只复用自己的短期缓存。限制条数和单条大小，避免搜索词持续占用内存。
const cache = new Map<string, { body: string; expires: number }>();
const CACHE_TTL = 5 * 60_000;
const MAX_ENTRIES = 32;
const MAX_CACHED_CHARS = 512 * 1024;
const MAX_BODY_BYTES = 4 * 1024 * 1024;

function targetFor(params: URLSearchParams, probe: boolean) {
  const url = new URL(params.get('collector') || DEFAULT_COLLECTOR);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      /^(localhost|127\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url.hostname)) {
    return null;
  }
  url.hash = '';
  if (probe) {
    // 与页面的分类请求一致。部分站点不支持 ac=class。
    url.searchParams.set('ac', 'list');
  } else {
    for (const [key, value] of params) {
      if (key !== 'collector') url.searchParams.set(key, value);
    }
  }
  return url;
}

// 按实际读取的字节数限制解压后的正文，兼容没有 Content-Length 的分块传输。
async function readBody(response: Response, signal: AbortSignal) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  // 框架包装的响应流可能没有继承 fetch 的取消信号。
  const cancel = () => { void reader.cancel().catch(() => {}); };
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

function validBody(text: string, params: URLSearchParams): boolean {
  try {
    const data = JSON.parse(text);
    if (!data || data.error || (data.code != null && !['1', '200'].includes(String(data.code)))) return false;
    const action = params.get('ac');
    // 分类和跨站搜索都使用 ac=list，搜索结果无需包含分类。
    if (action === 'list' && !['wd', 'ids', 't', 'pg'].some(key => params.has(key))) {
      return Array.isArray(data.class);
    }
    return Array.isArray(data.list) || (!action && Array.isArray(data.class));
  } catch {
    return false;
  }
}

type Result =
  | { ok: true; body: string; status: number }
  | { ok: false; error: string; status: number; probeStatus: number };

function failure(error: string, status: number, probeStatus: number): Result {
  return { ok: false, error, status, probeStatus };
}

export async function collect(request: Request, probe = false): Promise<Result> {
  let target: URL | null;
  try {
    target = targetFor(new URL(request.url).searchParams, probe);
  } catch {
    target = null;
  }
  if (!target) return failure('采集站地址不合法', 400, 400);

  const key = target.href;
  // 详情中可能包含短期有效的播放地址。重新打开影片时应当取回最新地址。
  const cacheable = !probe && !target.searchParams.has('ids');
  if (cacheable) {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return { ok: true, body: hit.body, status: 200 };
    if (hit) cache.delete(key);
  }

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), probe ? 10_000 : 15_000);
  try {
    const signal = AbortSignal.any([request.signal, timeout.signal]);
    const response = await fetch(key, {
      signal,
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        Accept: 'application/json',
      },
    });
    const { status } = response;
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return failure(`采集站返回 ${status}`, status >= 400 ? status : 502, status);
    }
    // 收到响应头不代表正文已经传完，计时器需要覆盖整个读取过程。
    const body = await readBody(response, signal);
    if (body === null) return failure('采集站返回数据过大，请切换采集站', 502, status);
    if (!validBody(body, target.searchParams)) {
      return failure('采集站返回数据异常，请切换采集站', 502, status);
    }
    if (cacheable && body.length <= MAX_CACHED_CHARS) {
      if (cache.size >= MAX_ENTRIES && !cache.has(key)) {
        const oldest = cache.keys().next();
        if (!oldest.done) cache.delete(oldest.value);
      }
      cache.set(key, { body, expires: Date.now() + CACHE_TTL });
    }
    return { ok: true, body, status };
  } catch {
    return timeout.signal.aborted
      ? failure('采集站请求超时', 504, 0)
      : failure('采集站请求失败', 502, 0);
  } finally {
    clearTimeout(timer);
  }
}
