// hls.js 随 public/vendor 发布。仅声明播放器实际用到的接口。
export interface HlsPlayer {
  currentLevel: number;
  loadSource(url: string): void;
  attachMedia(video: HTMLVideoElement): void;
  on(event: string, handler: (event: string, data: { fatal?: boolean; type?: string; levels?: unknown[] }) => void): void;
  recoverMediaError(): void;
  destroy(): void;
}

interface HlsConstructor {
  new (config: Record<string, number | boolean>): HlsPlayer;
  isSupported(): boolean;
  Events: { MANIFEST_PARSED: string; ERROR: string };
  ErrorTypes: { MEDIA_ERROR: string };
}

let pendingScript: Promise<HlsConstructor> | undefined;
function loadHls() {
  const win = window as Window & { Hls?: HlsConstructor };
  if (win.Hls) return Promise.resolve(win.Hls);
  if (pendingScript) return pendingScript;
  pendingScript = new Promise<HlsConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    const finish = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      pendingScript = undefined;
      if (win.Hls) resolve(win.Hls);
      else reject(new Error('播放器脚本加载失败'));
    };
    const timer = window.setTimeout(finish, 9000);
    script.src = '/vendor/hls.min.js';
    script.onload = script.onerror = finish;
    document.head.appendChild(script);
  });
  return pendingScript;
}

export function mediaSources(src: string, secure: boolean) {
  const url = new URL(src);
  const native = /\.(mp4|webm|ogg|ogv|m4v|mov)$/i.test(url.pathname);
  const proxy = '/api/movie/stream?url=' + encodeURIComponent(src);
  // HTTPS 页面不能用 HTTP 拉取 HLS。无后缀的清单优先交给服务端识别。
  const urls = secure && url.protocol === 'http:' ? [proxy]
    : native || /\.m3u8$/i.test(url.pathname) ? [src, proxy] : [proxy, src];
  return { native, urls };
}

interface Controls {
  loading: (state: boolean) => void;
  error: (message: string) => void;
  ready: () => void;
  reset?: (position: number) => void;
  hls: { current: HlsPlayer | null };
  quality: { current: 'auto' | 'low' };
}

// 每次只保留一个有效尝试。切集、卸载或切换传输方式都会失效旧的回调。
export function startPlayback(video: HTMLVideoElement, src: string, position: number, ui: Controls) {
  const { native, urls } = mediaSources(src, location.protocol === 'https:');
  let dispose = () => {};
  const attempt = (index: number, start: number) => {
    let active = true;
    let ready = false;
    let recovered = false;
    let timer: number | undefined;
    const events = new AbortController();
    const listen = (name: string, callback: () => void) =>
      video.addEventListener(name, callback, { signal: events.signal });
    dispose = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      events.abort();
      ui.hls.current?.destroy();
      ui.hls.current = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    const fail = () => {
      if (!active) return;
      const resume = ready && Number.isFinite(video.currentTime) ? video.currentTime : start;
      ui.reset?.(resume);
      dispose();
      if (urls[index + 1]) {
        attempt(index + 1, resume);
      } else {
        ui.loading(false);
        ui.error('播放失败，请重试或切换线路');
      }
    };
    const wait = () => {
      // 连续的 waiting 事件属于同一次卡顿，不能推迟超时。
      if (!active || timer !== undefined) return;
      ui.loading(true);
      timer = window.setTimeout(fail, 15_000);
    };
    const loaded = () => {
      clearTimeout(timer);
      timer = undefined;
      ui.loading(false);
    };
    const play = () => {
      video.play().catch(error => {
        if (!active || error?.name === 'AbortError') return;
        // 手机浏览器可能要求点按后才允许播放，保留手动播放键。
        if (error?.name === 'NotAllowedError') loaded();
        else fail();
      });
    };
    listen('loadedmetadata', () => {
      if (ready) return;
      ready = true;
      if (start > 0) {
        try {
          video.currentTime = Number.isFinite(video.duration) && start >= video.duration ? 0 : start;
        } catch { /* hls.js 仍会用 startPosition 定位 */ }
      }
      ui.ready();
    });
    listen('waiting', wait);
    listen('playing', loaded);
    listen('canplay', loaded);
    listen('pause', () => { if (ready && video.paused && !video.seeking && !video.error) loaded(); });
    wait();
    const url = urls[index];
    const useNative = () => {
      if (!active) return;
      if (!native && !video.canPlayType('application/vnd.apple.mpegurl')) {
        dispose();
        ui.loading(false);
        ui.error('无法加载播放器，请重试或更换浏览器');
        return;
      }
      listen('error', fail);
      video.src = url;
      play();
    };
    if (native) {
      useNative();
      return;
    }
    loadHls().then(Hls => {
      if (!active) return;
      if (!Hls.isSupported()) return useNative();
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startPosition: start > 0 ? start : -1,
        capLevelToPlayerSize: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 90,
        backBufferLength: 30,
        manifestLoadingMaxRetry: 1,
        levelLoadingMaxRetry: 2,
        fragLoadingMaxRetry: 2,
      });
      ui.hls.current = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        if (!active) return;
        if (ui.quality.current === 'low' && (data.levels?.length ?? 0) > 1) hls.currentLevel = 0;
        play();
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!active || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          wait();
          try { hls.recoverMediaError(); } catch { fail(); }
        } else {
          fail();
        }
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    }, useNative).catch(fail);
  };
  attempt(0, position);
  return () => dispose();
}
