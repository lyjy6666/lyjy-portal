import { NextRequest } from 'next/server';

/**
 * 视频流代理：浏览器直连第三方片源 CDN 常遇到防盗链(Referer)、跨域限速、连接复用差。
 * 由服务端带上正确请求头转发，可显著改善首帧时间。
 *
 * 安全：只允许公网 http(s)，禁止内网地址；只转发媒体资源（m3u8 / ts / mp4 等）。
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const NO_STORE = { 'Cache-Control': 'public, max-age=120' };

function isPrivateHost(host: string): boolean {
  return /^(localhost|127\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(host)
    || host === '::1' || host.endsWith('.local') || host.endsWith('.internal');
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('url');
  if (!raw) return new Response('missing url', { status: 400 });

  let target: URL;
  try {
    target = new URL(raw);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new Error('protocol');
    if (isPrivateHost(target.hostname)) throw new Error('private');
  } catch {
    return new Response('invalid url', { status: 400 });
  }

  // 只代理媒体资源：m3u8 清单、ts 分片、常见直链格式
  const path = target.pathname.toLowerCase();
  if (!/\.(m3u8|ts|m4s|mp4|webm|ogg|m4v|mov)(\?|$)/i.test(path)
      && !/m3u8|provide\/vod/i.test(path)) {
    return new Response('unsupported media type', { status: 400 });
  }

  // Referer 用片源站首页：多数防盗链只检查是否同源
  const referer = `${target.protocol}//${target.host}/`;

  try {
    const res = await fetch(target.toString(), {
      headers: {
        'User-Agent': UA,
        'Referer': referer,
        'Accept': '*/*',
        'Accept-Encoding': 'gzip, deflate',
      },
      cache: 'no-store',
      redirect: 'follow',
    });
    if (!res.ok) return new Response(`upstream ${res.status}`, { status: 502 });

    // m3u8 里的相对路径保持相对即可（hls.js 会基于清单 URL 解析），
    // 但绝对 URL 的片段需要改写为走代理，否则分片仍直连（防盗链依旧）
    const contentType = res.headers.get('content-type') || '';
    const body = await res.arrayBuffer();

    if (contentType.includes('mpegurl') || path.endsWith('.m3u8') || raw.includes('m3u8')) {
      let text = new TextDecoder().decode(body);
      const proxy = (u: string) => `/api/movie/stream?url=${encodeURIComponent(u)}`;
      // 把每一行资源地址都改写为代理地址：
      //  - 绝对 URL 直接用
      //  - 相对路径基于原始 m3u8 目录拼成绝对，避免 hls.js 基于代理路径解析出错
      text = text.split(/\r?\n/).map((line) => {
        const t = line.trim();
        if (!t || t.startsWith('#')) return line;
        try {
          const abs = new URL(t, target.toString()).toString();
          return proxy(abs);
        } catch {
          return line;
        }
      }).join('\n');
      return new Response(text, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Access-Control-Allow-Origin': '*',
          ...NO_STORE,
        },
      });
    }

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': contentType || 'video/mp2t',
        'Access-Control-Allow-Origin': '*',
        'Accept-Ranges': 'bytes',
        ...NO_STORE,
      },
    });
  } catch (e: any) {
    return new Response(e?.message || 'proxy failed', { status: 502 });
  }
}
