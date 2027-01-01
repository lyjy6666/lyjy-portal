import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const proxy = (url: string) => '/api/movie/stream?url=' + encodeURIComponent(url);
const request = (url: string, range?: string) => new NextRequest('https://portal.test' + proxy(url), {
  headers: range ? { Range: range } : {},
});
const mock = () => {
  const fetcher = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
};
afterEach(() => vi.unstubAllGlobals());

describe('电影播放代理', () => {
  it('无后缀清单在探测时才声明格式，取消部分响应并重新读取全文', async () => {
    const headers = { 'content-type': 'application/vnd.apple.mpegurl' };
    const fetcher = mock().mockResolvedValueOnce(new Response('#E', { status: 206, headers }))
      .mockResolvedValueOnce(new Response('#EXTM3U\ntrack.ts', { headers }));
    const result = await GET(request('https://example.test/view/1', 'bytes=0-1'));
    expect(fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get('range'))).toEqual(['bytes=0-1', null]);
    expect(result.status).toBe(200);
    expect(await result.text()).toContain(proxy('https://example.test/view/track.ts'));
  });

  it('播放页、重定向后的清单和带 URI 的标签均相对于最终地址解析', async () => {
    const fetcher = mock()
      .mockResolvedValueOnce(new Response('<html>const url = "index.m3u8?q=1&b=2"</html>'))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://cdn.test/a/main.m3u8' } }))
      .mockResolvedValueOnce(new Response([
        '#EXTM3U',
        '#EXT-X-KEY:METHOD=AES-128,URI="../file.bin?x=1&y=2"',
        '#EXT-X-MAP:URI="init.mp4"',
        '#EXT-X-MEDIA:TYPE=AUDIO,URI="audio/index.m3u8",NAME="demo"',
        '#EXT-X-STREAM-INF:BANDWIDTH=4000',
        'sub/list.m3u8',
        '#EXTINF:2,',
        '/first.ts',
      ].join('\n')));
    const res = await GET(request('https://example.test/share/page'));
    expect(res.status).toBe(200);
    expect(String(fetcher.mock.calls[1][0])).toBe('https://example.test/share/index.m3u8?q=1&b=2');
    const output = await res.text();
    expect(output).toContain('URI="' + proxy('https://cdn.test/file.bin?x=1&y=2') + '"');
    expect(output).toContain('URI="' + proxy('https://cdn.test/a/init.mp4') + '"');
    expect(output).toContain('URI="' + proxy('https://cdn.test/a/audio/index.m3u8') + '",NAME="demo"');
    expect(output).toContain(proxy('https://cdn.test/a/sub/list.m3u8'));
    expect(output).toContain(proxy('https://cdn.test/first.ts'));
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('识别无扩展名且分块传输的清单', async () => {
    const stream = new ReadableStream({
      start(c) {
        for (const value of ['#EX', 'TM3U\nclip.ts']) c.enqueue(new TextEncoder().encode(value));
        c.close();
      },
    });
    mock().mockResolvedValue(new Response(stream));
    const res = await GET(request('https://example.test/playlist'));
    expect(await res.text()).toContain(proxy('https://example.test/clip.ts'));
  });

  it('透传分片范围和 206，避免把带签名的 MP4 当成清单', async () => {
    const fetcher = mock().mockResolvedValue(new Response(new Uint8Array([1, 2]), {
      status: 206, headers: { 'Content-Range': 'bytes 20-21/80', 'Content-Length': '2', 'Content-Type': 'video/mp4' },
    }));
    const res = await GET(request('https://example.test/demo.mp4?x=1', 'bytes=20-21'));
    const headers = new Headers(fetcher.mock.calls[0][1]?.headers);
    expect(headers.get('range')).toBe('bytes=20-21');
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 20-21/80');
    expect(res.headers.get('content-length')).toBe('2');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
  });

  it('对开放式视频 Range 分批读取，保留 416 的文件大小', async () => {
    const fetcher = mock().mockResolvedValue(new Response(null, {
      status: 416, headers: { 'Content-Range': 'bytes */180' },
    }));
    const res = await GET(request('https://example.test/demo.mp4', 'bytes=200-'));
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get('range')).toMatch(/^bytes=200-\d+$/);
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe('bytes */180');
  });

  it('分片边收边发，客户端取消读取时停止上游', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(c) { c.enqueue(new Uint8Array([1, 2, 3])); },
      cancel,
    });
    mock().mockResolvedValue(new Response(stream, { headers: { 'Content-Type': 'video/mp2t' } }));
    const res = await GET(request('https://example.test/seg.ts'));
    const reader = res.body!.getReader();
    expect((await reader.read()).value).toEqual(new Uint8Array([1, 2, 3]));
    await reader.cancel();
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
  }, 1500);

  it('拒绝把超大整片和伪装清单的错误页作为视频返回', async () => {
    mock().mockResolvedValueOnce(new Response('binary', {
      headers: { 'Content-Length': '99000000', 'Content-Type': 'video/mp4' },
    })).mockResolvedValueOnce(new Response('temporarily unavailable'));
    expect((await GET(request('https://example.test/film.mp4'))).status).toBe(502);
    expect((await GET(request('https://example.test/main.m3u8'))).status).toBe(502);
  });

  it('无后缀且声明 HLS 类型时保留内联 URI，使用最终目录解析分片', async () => {
    mock().mockResolvedValue(new Response([
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="data:application/octet-stream;base64,AA=="',
      'clip.ts',
    ].join('\n'), { headers: { 'Content-Type': 'application/x-mpegURL; charset=UTF-8' } }));
    const res = await GET(request('https://example.test/stream/live'));
    expect(res.headers.get('Content-Type')).toBe('application/vnd.apple.mpegurl');
    const text = await res.text();
    expect(text).toContain('URI="data:application/octet-stream;base64,AA=="');
    expect(text).toContain(proxy('https://example.test/stream/clip.ts'));
  });

  it('不把开头恰好是 # 的二进制数据当成清单，不伪造上游不支持的范围', async () => {
    const binary = new Uint8Array([35, 1, 2, 3]);
    mock().mockResolvedValue(new Response(binary));
    const res = await GET(request('https://example.test/clip.bin', 'bytes=0-2'));
    expect(res.status).toBe(200);
    expect(res.headers.has('Accept-Ranges')).toBe(false);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(binary);
  });

  it('收到响应头后若清单迟迟不结束，超时取消流并返回 504', async () => {
    vi.useFakeTimers();
    try {
      const cancel = vi.fn();
      const stream = new ReadableStream({
        start(c) { c.enqueue(new TextEncoder().encode('#EXTM3U\n')); },
        cancel,
      });
      mock().mockResolvedValue(new Response(stream));
      const pending = GET(request('https://example.test/main.m3u8'));
      await vi.advanceTimersByTimeAsync(30_000);
      expect((await pending).status).toBe(504);
      expect(cancel).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('请求终止时取消仍在等待第一块数据的上游读取', async () => {
    const abort = new AbortController();
    const cancel = vi.fn();
    const stream = new ReadableStream({ cancel });
    const req = new NextRequest('https://portal.test' + proxy('https://example.test/video'), {
      signal: abort.signal,
    });
    mock().mockResolvedValue(new Response(stream));
    const pending = GET(req);
    await vi.waitFor(() => expect(stream.locked).toBe(true));
    abort.abort();
    expect((await pending).status).toBe(408);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('清单文本超过上限后中止读取', async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('#EXTM3U\n'));
        c.enqueue(new Uint8Array(2 * 1024 * 1024));
      },
      cancel,
    });
    mock().mockResolvedValue(new Response(stream));
    expect((await GET(request('https://example.test/main.m3u8'))).status).toBe(502);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('浏览器以 Range 探测清单时仍能获得可改写的完整 HLS 内容', async () => {
    const fetcher = mock().mockResolvedValue(new Response('#EXTM3U\ntrack.ts'));
    const res = await GET(request('https://example.test/play.m3u8?ep=1', 'bytes=0-1'));
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).has('Range')).toBe(false);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(proxy('https://example.test/track.ts'));
  });

  it('保留被标记为纯文本的二进制分片', async () => {
    const bytes = new Uint8Array([0x47, 48, 49, 50]);
    mock().mockResolvedValue(new Response(bytes, { headers: { 'Content-Type': 'text/plain' } }));
    const res = await GET(request('https://example.test/tracks/1.ts'));
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });
});
