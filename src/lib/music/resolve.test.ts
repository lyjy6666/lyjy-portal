import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altSourcesFor, rememberSources } from './altCoords';
import { verifyAudio } from './http';
import type { TrackRef } from './types';

const kuwoSearch = vi.fn();
const kuwoGetUrl = vi.fn();
const miguSearch = vi.fn();
const miguGetUrl = vi.fn();

vi.mock('./sources/kuwo', () => ({
  kuwo: {
    id: 'kuwo',
    search: (...args: unknown[]) => kuwoSearch(...args),
    getUrl: (...args: unknown[]) => kuwoGetUrl(...args),
    getLyric: vi.fn(async () => null),
  },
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
  miguSearch.mockReset();
  miguGetUrl.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('verifyAudio：海外服务器 HEAD 国内 CDN 不误杀', () => {
  it('HEAD 403/405 视为可放；404 才算死链；200 且过小才是试听假音频', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, headers: { get: () => null } });
    expect(await verifyAudio('https://cdn.example/a.mp3', 269)).toBe(true);

    fetchMock.mockResolvedValueOnce({ ok: false, status: 405, headers: { get: () => null } });
    expect(await verifyAudio('https://cdn.example/a.mp3', 269)).toBe(true);

    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, headers: { get: () => null } });
    expect(await verifyAudio('https://cdn.example/a.mp3', 269)).toBe(false);

    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => '76766' } });
    expect(await verifyAudio('https://cdn.example/clip.mp3', 269)).toBe(false);

    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => '4300000' } });
    expect(await verifyAudio('https://cdn.example/full.mp3', 269)).toBe(true);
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
});
