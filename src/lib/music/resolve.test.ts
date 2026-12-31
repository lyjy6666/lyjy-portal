import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altSourcesFor, rememberSources } from './altCoords';
import { verifyAudio } from './http';
import type { TrackRef } from './types';

const kuwoSearch = vi.fn();
const kuwoGetUrl = vi.fn();
const kuwoLooseUrlMock = vi.fn();
const miguSearch = vi.fn();
const miguGetUrl = vi.fn();

vi.mock('./sources/kuwo', () => ({
  kuwo: {
    id: 'kuwo',
    search: (...args: unknown[]) => kuwoSearch(...args),
    getUrl: (...args: unknown[]) => kuwoGetUrl(...args),
    getLyric: vi.fn(async () => null),
  },
  kuwoLooseUrl: (...args: unknown[]) => kuwoLooseUrlMock(...args),
}));
vi.mock('./sources/migu', () => ({
  migu: {
    id: 'migu',
    search: (...args: unknown[]) => miguSearch(...args),
    getUrl: (...args: unknown[]) => miguGetUrl(...args),
    getLyric: vi.fn(async () => null),
  },
}));
vi.mock('./sources/qq', () => ({
  qq: { id: 'qq', search: vi.fn(async () => ({ items: [], total: 0 })), getUrl: vi.fn(async () => { throw new Error('QQ 要登录'); }), getLyric: vi.fn(async () => null) },
}));
vi.mock('./sources/netease', () => ({
  netease: { id: 'netease', search: vi.fn(async () => ({ items: [], total: 0 })), getUrl: vi.fn(async () => { throw new Error('网易不给'); }), getLyric: vi.fn(async () => null) },
}));
vi.mock('./sources/kugou', () => ({
  kugou: { id: 'kugou', search: vi.fn(async () => ({ items: [], total: 0 })), getUrl: vi.fn(async () => { throw new Error('酷狗不给'); }), getLyric: vi.fn(async () => null) },
}));

const qqTrack = (id = 'qq1'): TrackRef => ({ source: 'qq', id, title: '晴天', artist: '周杰伦', duration: 269 });
const kwMatch: TrackRef = { source: 'kuwo', id: 'kw123', title: '晴天', artist: '周杰伦', duration: 269 };

beforeEach(() => {
  vi.resetModules();
  kuwoSearch.mockReset();
  kuwoGetUrl.mockReset();
  kuwoLooseUrlMock.mockReset();
  miguSearch.mockReset();
  miguGetUrl.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('verifyAudio：酷我语音提示 MP3 拦截与大小判定', () => {
  it('三个固定提示音字节大小与小于 350KB 短文件一律拒绝，正常完整歌通过', async () => {
    const { sizeMatchesDuration } = await import('./http');
    expect(sizeMatchesDuration(76766, 269)).toBe(false);
    expect(sizeMatchesDuration(101273, 269)).toBe(false);
    expect(sizeMatchesDuration(179328, 261)).toBe(false);
    expect(sizeMatchesDuration(179328, undefined)).toBe(false);
    expect(sizeMatchesDuration(250000, 200)).toBe(false);
    expect(sizeMatchesDuration(4317292, 269)).toBe(true);
    expect(sizeMatchesDuration(2641351, 215)).toBe(true); // VBR 低码率真歌不误杀
  });

  it('HEAD 被 403 拒绝时自动回退到 1 字节 Range 探测拿到 Content-Range 总大小', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // 第一次 HEAD 403 -> 第二次 GET bytes=0-0 返回 206 和 101273 总大小 -> 提示音被拒
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, body: null, headers: { get: () => null } });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 206, body: { cancel: async () => {} }, headers: { get: (k: string) => (k === 'content-range' ? 'bytes 0-0/101273' : '1') } });
    expect(await verifyAudio('https://cdn.example/prompt.mp3', 269)).toBe(false);

    // HEAD 403 -> Range 探测返回真歌 4.3MB -> 放行
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, body: null, headers: { get: () => null } });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 206, body: { cancel: async () => {} }, headers: { get: (k: string) => (k === 'content-range' ? 'bytes 0-0/4317292' : '1') } });
    expect(await verifyAudio('https://cdn.example/full.mp3', 269)).toBe(true);

    // 明确 404 仍拒绝
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, body: null, headers: { get: () => null } });
    expect(await verifyAudio('https://cdn.example/missing.mp3', 269)).toBe(false);
  });
});

describe('多平台候选坐标记忆 altCoords', () => {
  it('用任一平台的坐标都能查到其它平台现成坐标，且不重复返回自己', () => {
    const sources = { qq: qqTrack('a'), kuwo: kwMatch, migu: { source: 'migu' as const, id: 'm1', title: '晴天', artist: '周杰伦' } };
    rememberSources(sources);
    const fromQq = altSourcesFor(sources.qq);
    expect(fromQq.map((t) => t.source).sort()).toEqual(['kuwo', 'migu']);
    const fromKuwo = altSourcesFor(kwMatch);
    expect(fromKuwo.map((t) => t.id).sort()).toEqual(['a', 'm1']);
  });
});

describe('resolveTrack：多候选与兜底并发竞速、fresh 跳冷却', () => {
  it('已知 kuwo 候选坐标时直接命中，不用重新关键词搜索', async () => {
    kuwoGetUrl.mockResolvedValueOnce({ url: 'https://kw.example/full.mp3', expiresAt: null, quality: 'standard', via: 'kuwo:mobi' });
    const { resolveTrack } = await import('./index');
    const res = await resolveTrack(qqTrack('direct-hit-1'), 'standard', { alts: [kwMatch] });
    expect(res.url).toBe('https://kw.example/full.mp3');
    expect(res.servedBy).toBe('kuwo');
    expect(kuwoSearch).not.toHaveBeenCalled();
  });

  it('不带 alts 时多平台并发兜底能拿到结果；失败后冷却很短且 force 可立即重试', async () => {
    kuwoSearch.mockResolvedValue({ items: [kwMatch], total: 1 });
    miguSearch.mockResolvedValue({ items: [], total: 0 });
    kuwoGetUrl.mockRejectedValueOnce(new Error('酷我本次失败'));
    miguGetUrl.mockResolvedValueOnce({ url: 'https://migu.example/ok.mp3', expiresAt: null, quality: 'standard', via: 'migu:listen-url' });

    const { resolveTrack } = await import('./index');
    // 第一次失败（全部候选都抛错的构造）
    kuwoGetUrl.mockReset();
    kuwoGetUrl.mockRejectedValue(new Error('kuwo fail'));
    miguGetUrl.mockReset();
    miguGetUrl.mockRejectedValue(new Error('migu fail'));

    const t0 = Date.now();
    await expect(resolveTrack(qqTrack('fail-case-2'), 'standard')).rejects.toThrow();
    expect(Date.now() - t0).toBeLessThan(9500);

    // 紧接着 force=true 重试（不等冷却）成功
    kuwoGetUrl.mockResolvedValue({ url: 'https://kw.example/ok2.mp3', expiresAt: null, quality: 'standard', via: 'kuwo:mobi' });
    const ok = await resolveTrack(qqTrack('fail-case-2'), 'standard', { force: true });
    expect(ok.url).toBe('https://kw.example/ok2.mp3');
  });

  it('严格验音全部被拒时（海外机房被误伤），剩余预算内用宽松酷我地址兜底', async () => {
    kuwoSearch.mockResolvedValue({ items: [kwMatch], total: 1 });
    miguSearch.mockResolvedValue({ items: [], total: 0 });
    kuwoGetUrl.mockRejectedValue(new Error('验音被拒'));
    miguGetUrl.mockRejectedValue(new Error('migu fail'));
    kuwoLooseUrlMock.mockResolvedValue({ url: 'https://kw.example/loose.mp3', expiresAt: null, quality: 'standard', via: 'nxinxz' });

    const { resolveTrack } = await import('./index');
    const res = await resolveTrack(qqTrack('loose-case-3'), 'standard');
    expect(res.url).toBe('https://kw.example/loose.mp3');
    expect(res.via).toContain('loose');
    expect(kuwoLooseUrlMock).toHaveBeenCalledTimes(1);
  });
});
