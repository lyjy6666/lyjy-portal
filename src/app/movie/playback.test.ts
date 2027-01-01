import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaSources, startPlayback, type HlsPlayer } from './playback';

const src = 'https://media.test/1.m3u8';
const proxy = (url: string) => '/api/movie/stream?url=' + encodeURIComponent(url);
type Listener = Parameters<HlsPlayer['on']>[1];

class FakeHls implements HlsPlayer {
  static Events = { ERROR: 'error', MANIFEST_PARSED: 'manifest' };
  static ErrorTypes = { MEDIA_ERROR: 'mediaError' };
  static isSupported() { return true; }
  static instances: FakeHls[] = [];
  currentLevel = -1;
  events: Record<string, Listener> = {};
  loadSource = vi.fn();
  attachMedia = vi.fn();
  destroy = vi.fn();
  recoverMediaError = vi.fn();
  constructor(readonly config: { startPosition: number }) { FakeHls.instances.push(this); }
  on(event: string, handler: Listener) { this.events[event] = handler; }
  fail() { this.events.error('error', { fatal: true, type: 'networkError' }); }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('location', { protocol: 'https:' });
  vi.stubGlobal('window', { Hls: FakeHls, setTimeout, clearTimeout });
  FakeHls.instances = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function setup() {
  const video = Object.assign(new EventTarget(), {
    currentTime: 0, duration: 900, readyState: 4, paused: false, seeking: false,
    play: vi.fn(async () => {}), pause: vi.fn(), removeAttribute: vi.fn(), load: vi.fn(),
  });
  const ui = {
    hls: { current: null as HlsPlayer | null }, quality: { current: 'auto' as const },
    loading: vi.fn(), error: vi.fn(), ready: vi.fn(),
  };
  const open = (url: string) => startPlayback(video as unknown as HTMLVideoElement, url, 0, ui);
  const stop = open(src);
  await vi.advanceTimersByTimeAsync(0);
  return { video, ui, stop, open, direct: FakeHls.instances[0] };
}

describe('影视播放器', () => {
  it('按原始路径选择格式，HTTPS 页面不直连 HTTP 媒体', () => {
    const mp4 = 'https://media.test/video.MP4?name=test.m3u8';
    const page = 'https://media.test/watch/12';
    const http = 'http://media.test/1.m3u8';
    expect(mediaSources(mp4, true)).toEqual({ native: true, urls: [mp4, proxy(mp4)] });
    expect(mediaSources(src, true)).toEqual({ native: false, urls: [src, proxy(src)] });
    expect(mediaSources(page, true).urls).toEqual([proxy(page), page]);
    expect(mediaSources(http, true).urls).toEqual([proxy(http)]);
    expect(mediaSources(http, false).urls).toEqual([http, proxy(http)]);
  });

  it('已起播后再卡顿，反复 waiting 也只从首次等待计时 15 秒', async () => {
    const { video, ui, stop } = await setup();
    video.dispatchEvent(new Event('loadedmetadata'));
    video.dispatchEvent(new Event('playing'));
    await vi.advanceTimersByTimeAsync(20_000);
    for (let i = 0; i < 3; i++) {
      video.dispatchEvent(new Event('waiting'));
      await vi.advanceTimersByTimeAsync(i === 2 ? 4999 : 5000);
    }
    expect(FakeHls.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeHls.instances[1].loadSource).toHaveBeenCalledWith(proxy(src));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(ui.error).toHaveBeenCalledOnce();
    expect(ui.loading).toHaveBeenLastCalledWith(false);
    stop();
  });

  it('直连失败从原秒数切到代理，代理也失败时停止重试并提示', async () => {
    const { video, ui, direct, stop } = await setup();
    expect(direct.loadSource).toHaveBeenCalledWith(src);
    video.dispatchEvent(new Event('loadedmetadata'));
    video.currentTime = 37;
    direct.fail();
    await vi.advanceTimersByTimeAsync(0);
    const fallback = FakeHls.instances[1];
    expect(direct.destroy).toHaveBeenCalledOnce();
    expect(fallback.loadSource).toHaveBeenCalledWith(proxy(src));
    expect(fallback.config.startPosition).toBe(37);
    video.currentTime = 0;
    video.dispatchEvent(new Event('loadedmetadata'));
    expect(video.currentTime).toBe(37);
    fallback.fail();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeHls.instances).toHaveLength(2);
    expect(ui.hls.current).toBeNull();
    expect(ui.loading).toHaveBeenLastCalledWith(false);
    expect(ui.error).toHaveBeenCalledOnce();
    expect(ui.error).toHaveBeenCalledWith(expect.stringContaining('重试'));
    stop();
  });

  it('切集后忽略旧清单、错误与超时，卸载时释放媒体监听', async () => {
    const { video, ui, direct, open, stop } = await setup();
    stop();
    const close = open('https://media.test/2.m3u8');
    await vi.advanceTimersByTimeAsync(0);
    const next = FakeHls.instances[1];
    direct.events.manifest('manifest', {});
    direct.fail();
    video.dispatchEvent(new Event('loadedmetadata'));
    video.dispatchEvent(new Event('playing'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(video.play).not.toHaveBeenCalled();
    expect(ui.ready).toHaveBeenCalledOnce();
    expect(ui.hls.current).toBe(next);
    expect(next.destroy).not.toHaveBeenCalled();
    close();
    video.dispatchEvent(new Event('waiting'));
    expect(vi.getTimerCount()).toBe(0);
    expect(next.destroy).toHaveBeenCalledOnce();
    expect(ui.error).not.toHaveBeenCalled();
  });
});
