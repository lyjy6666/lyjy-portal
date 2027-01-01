import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const RESPONSE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

// Netlify 流式函数单次响应上限 20 MB。整片的开放式 Range 拆成浏览器可续取的小段。
const MAX_MEDIA_BYTES = 19_000_000;
const RANGE_BYTES = 4 * 1024 * 1024;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 25_000;

function mediaUrl(value: string, base?: URL): URL {
  const url = new URL(value, base);
  const host = url.hostname.replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      /^(localhost$|0\.|127\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(host) ||
      /\.(localhost|local|internal)$/i.test(host) ||
      /^\[(::(1?\]|ffff:)|f[cd]|fe[89ab])/i.test(host)) {
    throw new Error('invalid media URL');
  }
  return url;
}

function upstreamRange(range: string | null): string | undefined {
  if (!range) return;
  const open = /^bytes=(\d+)-$/i.exec(range);
  if (open) {
    const start = Number(open[1]);
    const end = start + RANGE_BYTES - 1;
    if (Number.isSafeInteger(end)) return `bytes=${start}-${end}`;
  }
  if (/^bytes=(\d+-\d+|-\d+)$/i.test(range)) return range;
}

function rewritePlaylist(text: string, base: URL) {
  const proxied = (uri: string) => {
    // 保留内联数据等无需 HTTP 请求的 URI。
    if (/^[a-z][a-z\d+.-]*:/i.test(uri) && !/^https?:/i.test(uri)) return uri;
    return '/api/movie/stream?url=' + encodeURIComponent(mediaUrl(uri, base).href);
  };
  return text.split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith('#')) return proxied(value);
    if (!value.startsWith('#EXT-X-')) return line;
    // 包含 KEY、MAP、音轨、字幕和 I 帧清单等标签。
    return line.replace(/([:,]\s*URI=)"([^"]+)"/g, (_, prefix, uri) => `${prefix}"${proxied(uri)}"`);
  }).join('\n');
}

function mediaHeaders(headers: Headers, type: string, status: number) {
  const outgoing = new Headers(RESPONSE_HEADERS);
  outgoing.set('Content-Type', /^(audio|video)\//.test(type) || type === 'text/vtt' ? type : 'application/octet-stream');
  const encoding = headers.get('content-encoding');
  for (const name of ['content-range', 'accept-ranges', 'content-length']) {
    // Node fetch 可能已解压响应，压缩后的长度不能再用于输出。
    if (name === 'content-length' && encoding && encoding !== 'identity') continue;
    const value = headers.get(name);
    if (value) outgoing.set(name, value);
  }
  if (status === 206) outgoing.set('Accept-Ranges', 'bytes');
  return outgoing;
}

async function fetchMedia(url: URL, range: string | undefined, signal: AbortSignal) {
  // 手动跟随跳转，清单中的相对路径必须以最终响应的地址为基准。
  for (let redirects = 0; redirects <= 4; redirects++) {
    const response = await fetch(url.href, {
      headers: {
        'User-Agent': UA,
        Referer: url.origin + '/',
        Accept: '*/*',
        'Accept-Encoding': 'identity',
        // Safari 可能用几个字节探测清单。改写清单需要读取全文，不能转发切片后的文本。
        ...(range && !/\.m3u8$/i.test(url.pathname) && { Range: range }),
      },
      cache: 'no-store',
      redirect: 'manual',
      signal,
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { url, response };
    void response.body?.cancel().catch(() => {});
    const location = response.headers.get('location');
    if (!location) throw new Error('missing redirect');
    url = mediaUrl(location, url);
  }
  throw new Error('too many redirects');
}

type Reader = ReadableStreamDefaultReader<Uint8Array>;

async function readFirst(reader: Reader, signal: AbortSignal, sniff: boolean) {
  let first = (await reader.read()).value;
  signal.throwIfAborted();
  // 只在首块可能是被切开的清单标记、HTML 标签或 BOM 时，才等下一个块。
  while (sniff && first && first.length < 16) {
    const prefix = new TextDecoder().decode(first, { stream: true }).trimStart().toUpperCase();
    if (prefix && !['#EXTM3U', '<HTML', '<!DOCTYPE', '<SCRIPT'].some(tag => tag.startsWith(prefix) && tag !== prefix)) break;
    const { value } = await reader.read();
    signal.throwIfAborted();
    if (!value) break;
    first = Buffer.concat([first, value]);
  }
  return first;
}

async function readText(reader: Reader, first: Uint8Array, signal: AbortSignal) {
  const decoder = new TextDecoder();
  let size = 0;
  let result = '';
  let chunk: Uint8Array | undefined = first;
  while (chunk) {
    size += chunk.byteLength;
    if (size > MAX_TEXT_BYTES) throw new Error('playlist too large');
    result += decoder.decode(chunk, { stream: true });
    chunk = (await reader.read()).value;
    signal.throwIfAborted();
  }
  return (result + decoder.decode()).trim();
}

function mediaStream(reader: Reader, first: Uint8Array, signal: AbortSignal, release: () => void) {
  let received = first.byteLength;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(first);
    },
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        signal.throwIfAborted();
        if (done) {
          release();
          controller.close();
          return;
        }
        received += value.byteLength;
        if (received > MAX_MEDIA_BYTES) throw new Error('media too large');
        controller.enqueue(value);
      } catch (error) {
        release();
        controller.error(error);
      }
    },
    cancel: release,
  });
}

function failure(status: number, message: string) {
  return new Response(message, { status, headers: RESPONSE_HEADERS });
}

export async function GET(request: NextRequest) {
  let target: URL;
  try {
    target = mediaUrl(request.nextUrl.searchParams.get('url') || '');
  } catch {
    return failure(400, 'invalid url');
  }

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const signal = AbortSignal.any([request.signal, timeout.signal]);
  let streaming = false;
  try {
    // 最多展开一层 HTML 播放页，跳转、读清单和读取媒体共用超时。
    for (let page = 0; page <= 1; page++) {
      const range = page === 0 ? upstreamRange(request.headers.get('range')) : undefined;
      let { url, response } = await fetchMedia(target, range, signal);
      // 无后缀清单可能在探测响应中才标明类型，不能把几个字节当媒体分片返回。
      if (range && response.status === 206 && /mpegurl|^text\/html/i.test(response.headers.get('content-type') || '')) {
        void response.body?.cancel().catch(() => {});
        ({ url, response } = await fetchMedia(url, undefined, signal));
        if (response.status === 206) {
          void response.body?.cancel().catch(() => {});
          return failure(502, 'incomplete playlist');
        }
      }
      const { status, headers, body } = response;
      const length = Number(headers.get('content-length'));
      if (!response.ok || !body || length > MAX_MEDIA_BYTES) {
        void body?.cancel().catch(() => {});
        if (status === 416) {
          const result = failure(416, 'range not satisfiable');
          const contentRange = headers.get('content-range');
          if (contentRange) result.headers.set('Content-Range', contentRange);
          return result;
        }
        return failure(502, 'media unavailable');
      }

      const reader = body.getReader();
      const release = () => {
        signal.removeEventListener('abort', release);
        void reader.cancel().catch(() => {});
        if (streaming) clearTimeout(timer);
      };
      signal.addEventListener('abort', release, { once: true });
      try {
        signal.throwIfAborted();
        const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase() || '';
        const binary = /^(audio|video)\//.test(type) || /\.(mp4|m4v|webm|ts|m4s|aac|key|bin)$/i.test(url.pathname);
        const first = await readFirst(reader, signal, status !== 206 && !binary);
        if (!first || first.byteLength > MAX_MEDIA_BYTES) return failure(502, 'invalid media');

        // 无后缀片源也可能是清单，首块可能只有 #EX 或 UTF-8 BOM 的第一个字节。
        const prefix = new TextDecoder().decode(first.subarray(0, 32)).trimStart();
        const isText = /mpegurl|^text\/html|json/.test(type) || (!binary && type === 'text/plain') ||
          /\.m3u8$/i.test(url.pathname) || /^(#EXTM3U|<html|<!doctype|<script)/i.test(prefix);
        if (status !== 206 && (page || isText)) {
          const text = await readText(reader, first, signal);
          if (/^#EXTM3U(\s|$)/.test(text)) {
            return new Response(rewritePlaylist(text, url), {
              headers: { ...RESPONSE_HEADERS, 'Content-Type': 'application/vnd.apple.mpegurl' },
            });
          }
          const match = text.match(/const\s+url\s*=\s*["']([^"']+\.m3u8[^"']*)["']/i)
            || text.match(/["']([^"']+\.m3u8[^"']*)["']/i);
          if (page || !match) return failure(502, 'invalid playlist');
          target = mediaUrl(match[1].replaceAll('\\/', '/').replaceAll('&amp;', '&'), url);
          continue;
        }

        const result = new Response(mediaStream(reader, first, signal, release), {
          status, headers: mediaHeaders(headers, type, status),
        });
        streaming = true;
        return result;
      } finally {
        if (!streaming) release();
      }
    }
    return failure(502, 'invalid playlist');
  } catch {
    if (timeout.signal.aborted) return failure(504, 'upstream timeout');
    if (request.signal.aborted) return failure(408, 'request cancelled');
    return failure(502, 'media unavailable');
  } finally {
    if (!streaming) clearTimeout(timer);
  }
}
