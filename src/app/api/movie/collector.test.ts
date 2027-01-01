import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as catalog } from './route';
import { GET as ping } from './ping/route';

const upstream = vi.fn<typeof fetch>();

function request(collector: string, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ collector, ...extra });
  return new NextRequest(`https://portal.example/api/movie?${params}`);
}

beforeEach(() => {
  vi.stubGlobal('fetch', upstream);
});

afterEach(() => {
  upstream.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('影片采集和线路测速', () => {
  it('分类缺失时重试不命中坏缓存，搜索仍允许只返回影片', async () => {
    const endpoint = 'https://categories.example/api';
    const req = request(endpoint, { ac: 'list' });
    upstream.mockResolvedValueOnce(Response.json({ list: [] }))
      .mockResolvedValueOnce(Response.json({ class: [], list: [] }))
      .mockResolvedValueOnce(Response.json({ list: [] }));
    expect((await catalog(req)).status).toBe(502);
    expect((await catalog(req)).ok).toBe(true);
    expect((await catalog(request(endpoint, { ac: 'list', wd: '春天' }))).ok).toBe(true);
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('测速与分类请求使用同一默认站和 ac=list，测速始终访问上游', async () => {
    const data = { code: 1, class: [], list: [] };
    upstream.mockImplementation(async () => Response.json(data));
    const req = request('', { ac: 'list' });
    expect(await (await catalog(req)).json()).toEqual(data);
    expect(await (await catalog(req)).json()).toEqual(data);
    for (let i = 0; i < 2; i++) {
      const result = await ping(request(''));
      expect(result.headers.get('cache-control')).toBe('no-store');
      expect(await result.json()).toMatchObject({ ok: true, status: 200 });
    }
    expect(upstream).toHaveBeenCalledTimes(3);
    const calls = upstream.mock.calls.map(([url]) => String(url));
    expect(new Set(calls).size).toBe(1);
    expect(new URL(calls[0]).searchParams.get('ac')).toBe('list');
    expect(upstream.mock.calls.every(([, init]) => init?.cache === 'no-store')).toBe(true);
  });

  it('自定义地址已有查询参数和片段时仍正确传递搜索和分页', async () => {
    upstream.mockResolvedValueOnce(Response.json({ list: [] }));
    const result = await catalog(request('https://vod.example/api?from=web&ac=list#help', {
      ac: 'detail', wd: '春天 + 夏天', pg: '2',
    }));
    expect(result.ok).toBe(true);
    const target = new URL(String(upstream.mock.calls[0][0]));
    expect(target.hash).toBe('');
    expect(target.searchParams.getAll('ac')).toEqual(['detail']);
    expect(Object.fromEntries(target.searchParams)).toEqual({
      from: 'web', ac: 'detail', wd: '春天 + 夏天', pg: '2',
    });
  });

  it('业务错误不能测成可用线路、伪装成空片库或缓存五分钟', async () => {
    const failed = () => Response.json({ code: 0, msg: '暂不可用', list: [] });
    upstream.mockResolvedValueOnce(failed()).mockResolvedValueOnce(failed())
      .mockResolvedValueOnce(Response.json({ code: 1, list: [] }));
    const req = request('https://busy.example/api', { ac: 'detail' });
    expect(await (await ping(req)).json()).toMatchObject({ ok: false, status: 200 });
    const result = await catalog(req);
    expect(result.status).toBe(502);
    expect(await result.json()).toHaveProperty('error');
    expect((await catalog(req)).ok).toBe(true);
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('包含 error 的异常结果不得标记为可用或缓存', async () => {
    upstream.mockImplementation(async () => Response.json({ error: '暂不可用', list: [] }));
    const req = request('https://unavailable.example/api');
    await expect((await ping(req)).json()).resolves.toMatchObject({ ok: false });
    expect((await catalog(req)).status).toBe(502);
    expect((await catalog(req)).status).toBe(502);
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('按编号重新打开详情时拉取最新播放地址', async () => {
    const req = request('https://film.example/api', { ac: 'detail', ids: '22' });
    for (const version of [1, 2]) {
      const list = [{ vod_id: 22, vod_name: '测试片', vod_play_url: `https://media.example/${version}.m3u8` }];
      upstream.mockResolvedValueOnce(Response.json({ list }));
      expect(await (await catalog(req)).json()).toEqual({ list });
    }
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('测速遇到未随 fetch 信号中止的正文流时，主动取消读取并返回失败', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    upstream.mockResolvedValueOnce(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"list":[]}'));
      },
      cancel,
    })));
    const pending = ping(request('https://slow-body.example/api'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(cancel).toHaveBeenCalledOnce();
    expect(await (await pending).json()).toMatchObject({ ok: false, ms: 10_000, error: '采集站请求超时' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('HTML、缺失列表的详情数据均返回可处理的错误', async () => {
    upstream.mockResolvedValueOnce(new Response('<html>error</html>'))
      .mockResolvedValueOnce(Response.json({ code: 1, class: [] }));
    const req = request('https://bad.example/api', { ac: 'detail' });
    expect((await catalog(req)).status).toBe(502);
    expect((await catalog(req)).status).toBe(502);
  });

  it('收到响应头之后仍要对慢速正文计时，超时后能释放定时器', async () => {
    vi.useFakeTimers();
    upstream.mockImplementationOnce(async (_, init) => new Response(new ReadableStream({
      start(controller) {
        init!.signal!.addEventListener('abort', () => controller.error(init!.signal!.reason));
      },
    })));
    const pending = catalog(request('https://slow.example/api'));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(upstream.mock.calls[0][1]?.signal?.aborted).toBe(true);
    const result = await pending;
    expect(result.status).toBe(504);
    expect(await result.json()).toMatchObject({ error: '采集站请求超时' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('上游连接失败时也立即清理定时器', async () => {
    vi.useFakeTimers();
    upstream.mockRejectedValueOnce(new TypeError('offline'));
    const result = await catalog(request('https://offline.example/api'));
    expect(vi.getTimerCount()).toBe(0);
    expect(result.status).toBe(502);
    expect(result.headers.get('cache-control')).toBe('no-store');
  });

  it('正常使用缓存，五分钟后重新获取，保留采集站的 HTTP 错误码', async () => {
    vi.useFakeTimers();
    upstream.mockResolvedValueOnce(Response.json({ list: [] }))
      .mockResolvedValueOnce(new Response('busy', { status: 429 }));
    const req = request('https://ttl.example/api');
    expect((await catalog(req)).status).toBe(200);
    await vi.advanceTimersByTimeAsync(299_999);
    expect((await catalog(req)).status).toBe(200);
    await vi.advanceTimersByTimeAsync(1);
    expect((await catalog(req)).status).toBe(429);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('按分块实际大小拦下超大正文，停止继续下载', async () => {
    const cancel = vi.fn();
    upstream.mockResolvedValueOnce(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(4 * 1024 * 1024));
        controller.enqueue(new Uint8Array(1));
      },
      cancel,
    })));
    const result = await catalog(request('https://large.example/api'));
    expect(result.status).toBe(502);
    expect((await result.json()).error).toContain('过大');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('用户切换线路取消请求时停止读取上游正文', async () => {
    const cancel = new AbortController();
    const req = new NextRequest(request('https://pending.example/api'), { signal: cancel.signal });
    upstream.mockImplementationOnce(async (_, init) => new Response(new ReadableStream({
      start(controller) {
        init!.signal!.addEventListener('abort', () => controller.error(init!.signal!.reason));
      },
    })));
    const pending = catalog(req);
    cancel.abort();
    expect(upstream.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect((await pending).ok).toBe(false);
  });
});
