'use client';

/**
 * 免费音乐的播放器：带播放队列、上一首下一首、随机、循环、系统媒体控制。
 *
 * 播放地址是向 /api/music/url 要来的，会过期，所以每次换歌都重新取；放的过程中断了就再取一次。
 * 换音质不掐断：新地址先装进第二个 <audio>，等它缓冲好、位置也对上了，再把正在放的那个换下去。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPlayUrl, type PlayUrl } from './api';
import { toTrack } from './library';
import { trackKey } from '@/lib/music/track';
import type { Quality, SourceId, TrackRef } from '@/lib/music/types';

export type RepeatMode = 'off' | 'all' | 'one';
export type PlayStatus = 'idle' | 'loading' | 'ready' | 'error';

const SETTINGS_KEY = 'lyjy_music_settings_v1';
const SESSION_KEY = 'lyjy_music_session_v1';
const SESSION_MAX = 100;
/** 一首放不了时，等多久自动换下一首 */
const ERROR_SKIP_MS = 2600;
/** 换音质时新地址这么多毫秒还缓冲不出来，就放弃，老的接着放 */
const SWAP_TIMEOUT_MS = 10_000;
/** 「这个平台只有 128k」这类提示停多久 */
const NOTICE_MS = 3600;

interface Settings {
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  quality: Quality;
}

const DEFAULT_SETTINGS: Settings = { volume: 0.8, muted: false, repeat: 'off', shuffle: false, quality: 'standard' };

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存不下就算了 */
  }
}

function removeKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* 忽略 */
  }
}

function loadSettings(): Settings {
  const raw = readJson(SETTINGS_KEY) as Partial<Settings> | null;
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS;
  return {
    volume: typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : DEFAULT_SETTINGS.volume,
    muted: raw.muted === true,
    repeat: raw.repeat === 'all' || raw.repeat === 'one' ? raw.repeat : 'off',
    shuffle: raw.shuffle === true,
    quality: raw.quality === 'high' ? 'high' : 'standard',
  };
}

interface Session {
  queue: TrackRef[];
  pos: number;
  time: number;
}

/** 上次关页面时听到哪儿了：打开页面时把队列和那一首摆回来，但不自动放 */
function loadSession(): Session {
  const raw = readJson(SESSION_KEY) as { queue?: unknown; pos?: unknown; time?: unknown } | null;
  const queue = Array.isArray(raw?.queue)
    ? raw.queue.map(toTrack).filter((track): track is TrackRef => track !== null).slice(0, SESSION_MAX)
    : [];
  const savedPos = raw?.pos;
  const pos = typeof savedPos === 'number' && Number.isInteger(savedPos) && savedPos >= 0 && savedPos < queue.length ? savedPos : 0;
  const time = typeof raw?.time === 'number' && raw.time >= 0 ? raw.time : 0;
  return { queue, pos, time };
}

function cleanTracks(tracks: TrackRef[]): TrackRef[] {
  const seen = new Set<string>();
  const out: TrackRef[] = [];
  for (const raw of tracks) {
    const track = toTrack(raw);
    if (!track) continue;
    const key = trackKey(track);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(track);
  }
  return out;
}

/** 播放顺序：不随机就是 0,1,2…；随机会把 start 那一首排在最前，其余打乱 */
function makeOrder(length: number, shuffle: boolean, start: number): number[] {
  const sequential = Array.from({ length }, (_, i) => i);
  if (!shuffle) return sequential;
  const rest = sequential.filter((i) => i !== start);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [start, ...rest];
}

/** 用完的 <audio>：停掉、把地址摘了，好让浏览器回收 */
function discard(audio: HTMLAudioElement): void {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

/**
 * 把 url 装进 next（不出声），并把播放位置挪到 position。
 * 等它真的能从那个位置连续放出来（HAVE_FUTURE_DATA）才算好；中途出错或超时都算失败。
 */
function prepareAt(next: HTMLAudioElement, url: string, position: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let seekStarted = false;
    let timer = 0;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      next.removeEventListener('canplay', onReady);
      next.removeEventListener('seeked', onSeeked);
      next.removeEventListener('error', onFail);
      if (ok) resolve();
      else reject(new Error('new stream not ready'));
    };
    const onFail = () => finish(false);
    // 数据还差一点：等下一次 canplay 再看
    const check = () => {
      if (next.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) finish(true);
      else next.addEventListener('canplay', onReady);
    };
    const onSeeked = () => {
      next.removeEventListener('seeked', onSeeked);
      check();
    };
    // 第一次 canplay：这时候才知道全长，可以把位置挪过去；挪完等 seeked
    const onReady = () => {
      next.removeEventListener('canplay', onReady);
      if (seekStarted) {
        check();
        return;
      }
      seekStarted = true;
      const limit = next.duration > 0 ? next.duration : Infinity;
      const target = Math.max(0, Math.min(position, limit - 0.2));
      if (target < 1) {
        check();
        return;
      }
      next.addEventListener('seeked', onSeeked);
      try {
        next.currentTime = target;
      } catch {
        next.removeEventListener('seeked', onSeeked);
        check();
      }
    };
    timer = window.setTimeout(() => finish(false), timeoutMs);
    next.addEventListener('canplay', onReady);
    next.addEventListener('error', onFail);
    next.src = url;
  });
}

export function useMusicPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** 正在用的那个 <audio> 的事件解绑函数 */
  const unbindRef = useRef<(() => void) | null>(null);
  /** 每次要重新取地址就把这个数加一 */
  const nonceRef = useRef(0);
  const tokenRef = useRef(0);
  const autoplayRef = useRef(true);
  const retriedRef = useRef(false);
  const pendingSeekRef = useRef(0);
  const skipTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  /** 换音质的交接进行到第几步了：换歌、再点一次音质，都会让路上那一次作废 */
  const swapTokenRef = useRef(0);
  /** 手动重试或卡死后重取地址时跳过服务端缓存（fresh=1） */
  const forceFreshRef = useRef(false);
  /** 上一次加载开始时间（初始缓冲宽限期用）与当前主音轨 key */
  const loadStartedAtRef = useRef(0);
  const loadedKeyRef = useRef('');
  /** 播放进度停滞统计：连续多少毫秒 currentTime 没动过、这条歌自动恢复过几次 */
  const stallTrackRef = useRef({ time: -1, stuckMs: 0, recoveries: 0 });
  /** 交接时老的会先停一下：那一下「暂停」不算数 */
  const swapHoldRef = useRef(false);
  /** 正在放的那条流实际的音质（要高品但平台只给得出 128k 时，它还是 standard） */
  const loadedQualityRef = useRef<Quality>('standard');
  /** 事件回调里要调「此刻」的 next / prev，走这两个中转 */
  const nextRef = useRef<(manual?: boolean) => void>(() => {});
  const prevRef = useRef<() => void>(() => {});

  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [queue, setQueue] = useState<TrackRef[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [pos, setPos] = useState(-1);
  const [nonce, setNonce] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<PlayStatus>('idle');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [servedBy, setServedBy] = useState<SourceId | null>(null);
  const [streamQuality, setStreamQuality] = useState<Quality>('standard');
  const [switching, setSwitching] = useState(false);

  const current: TrackRef | null = pos >= 0 ? (queue[order[pos]] ?? null) : null;
  const currentKey = current ? trackKey(current) : '';
  const queueKeys = useMemo(() => new Set(queue.map(trackKey)), [queue]);

  /** 事件回调和回调里要读「现在」的值，都从这里拿（每次渲染都刷新） */
  const live = useRef({ order, pos, count: order.length, queue, queueKeys, current, time: 0, repeat: settings.repeat, shuffle: settings.shuffle, playing, status, quality: settings.quality, volume: settings.volume, muted: settings.muted });
  live.current = { order, pos, count: order.length, queue, queueKeys, current, time, repeat: settings.repeat, shuffle: settings.shuffle, playing, status, quality: settings.quality, volume: settings.volume, muted: settings.muted };

  const bump = useCallback(() => {
    nonceRef.current += 1;
    setNonce(nonceRef.current);
  }, []);

  const clearSkipTimer = useCallback(() => {
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
      skipTimerRef.current = null;
    }
  }, []);

  /** 一首放不了：队列里还有别的歌就自动换下一首 */
  const scheduleSkip = useCallback(() => {
    clearSkipTimer();
    if (live.current.count < 2) return;
    skipTimerRef.current = window.setTimeout(() => nextRef.current(false), ERROR_SKIP_MS);
  }, [clearSkipTimer]);

  const persistSession = useCallback((withTime: boolean) => {
    const { queue: q, pos: p } = live.current;
    if (!q.length) {
      removeKey(SESSION_KEY);
      return;
    }
    writeJson(SESSION_KEY, {
      queue: q.slice(0, SESSION_MAX),
      pos: Math.min(p < 0 ? 0 : p, SESSION_MAX - 1),
      time: withTime ? Math.floor(live.current.time) : 0,
    });
  }, []);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), NOTICE_MS);
  }, []);

  /** 把一个 <audio> 上的事接到页面上 */
  const bind = useCallback((audio: HTMLAudioElement): () => void => {
    const onTime = () => setTime(audio.currentTime || 0);
    const onMeta = () => {
      const total = Number.isFinite(audio.duration) ? audio.duration : 0;
      const expected = live.current.current?.duration ?? 0;
      // 语音提示拦截（最后一道闸，赶在出声前）：原歌应≥45秒，实际文件却只有二十几秒，
      // 就是酷我塞进来的「登录状态已过期 / 看广告免费听」录音，立刻掐停并换新地址重取
      if (expected >= 45 && total > 0 && total < 22) {
        audio.pause();
        if (!retriedRef.current && live.current.status !== 'error') {
          retriedRef.current = true;
          forceFreshRef.current = true;
          autoplayRef.current = true;
          loadStartedAtRef.current = Date.now();
          setStatus('loading');
          nonceRef.current += 1;
          setNonce(nonceRef.current);
          return;
        }
        if (total < 22 && expected >= 45) {
          retriedRef.current = false;
          setStatus('error');
          setError('这条线路给了段提示音，马上换下一首');
          scheduleSkip();
          return;
        }
      }
      setDuration(total || expected);
      // 接着上次的位置听
      if (pendingSeekRef.current > 0 && total > 0) {
        audio.currentTime = Math.min(pendingSeekRef.current, Math.max(total - 1, 0));
        pendingSeekRef.current = 0;
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      // 换音质的交接里老的会先停一下：那一下不算暂停
      if (swapHoldRef.current) return;
      setPlaying(false);
      persistSession(true);
    };
    const onEnded = () => {
      // 单曲循环，或者列表循环但队列里只有这一首：从头再放
      if (live.current.repeat === 'one' || (live.current.repeat === 'all' && live.current.count <= 1)) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
        return;
      }
      nextRef.current(false);
    };
    const onCanPlay = () => {
      if (live.current.status === 'loading') setStatus('ready');
    };
    const onPlaying = () => {
      // 真正出声了才算放出来；清掉缓冲期的错误和停滞计数
      setPlaying(true);
      setStatus('ready');
      setError('');
      stallTrackRef.current.stuckMs = 0;
    };
    const onError = () => {
      if (!audio.currentSrc) return;
      // 放着放着断了多半是地址过期：换一条新地址重取一次；再不行就换下一首
      if (!retriedRef.current) {
        retriedRef.current = true;
        forceFreshRef.current = true;
        autoplayRef.current = live.current.playing;
        loadStartedAtRef.current = Date.now();
        setStatus('loading');
        nonceRef.current += 1;
        setNonce(nonceRef.current);
        return;
      }
      setStatus('error');
      setError('这首放不了，马上换下一首');
      scheduleSkip();
    };

    // 卡死看门狗：音频本来在放/缓冲，却连续 10 秒进度一动不动就换地址重取；再卡就换下一首，不再无限转圈
    const watchdog = window.setInterval(() => {
      if (swapHoldRef.current || audio.paused || !audio.currentSrc) return;
      const st = live.current.status;
      if (st !== 'loading' && st !== 'ready') return;
      if (st === 'ready' && !live.current.playing) return;

      const cur = audio.currentTime || 0;
      if (Math.abs(cur - stallTrackRef.current.time) > 0.15) {
        stallTrackRef.current.time = cur;
        stallTrackRef.current.stuckMs = 0;
        return;
      }
      if (st === 'loading' && Date.now() - loadStartedAtRef.current < 12000) return;

      stallTrackRef.current.stuckMs += 3000;
      if (stallTrackRef.current.stuckMs < 10000) return;
      stallTrackRef.current.stuckMs = 0;
      stallTrackRef.current.time = cur;
      stallTrackRef.current.recoveries += 1;

      if (stallTrackRef.current.recoveries <= 1) {
        forceFreshRef.current = true;
        autoplayRef.current = true;
        loadStartedAtRef.current = Date.now();
        setStatus('loading');
        nonceRef.current += 1;
        setNonce(nonceRef.current);
        return;
      }
      stallTrackRef.current.recoveries = 0;
      setStatus('error');
      setError('这条线路一直缓冲不出来，马上换下一首');
      scheduleSkip();
    }, 3000);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      window.clearInterval(watchdog);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [persistSession, scheduleSkip]);

  /** 让 next 成为「正在用的那个」：音量、静音先对上，再接事件 */
  const activate = useCallback((next: HTMLAudioElement | null) => {
    unbindRef.current?.();
    unbindRef.current = null;
    audioRef.current = next;
    if (!next) return;
    next.volume = live.current.volume;
    next.muted = live.current.muted;
    unbindRef.current = bind(next);
  }, [bind]);

  // 建播放器、恢复上次的队列
  useEffect(() => {
    setSettingsState(loadSettings());
    const session = loadSession();
    if (session.queue.length) {
      setQueue(session.queue);
      setOrder(session.queue.map((_, i) => i));
      setPos(session.pos);
      pendingSeekRef.current = session.time;
    }

    activate(new Audio());
    if (audioRef.current) audioRef.current.preload = 'metadata';

    const onPageHide = () => persistSession(true);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      const audio = audioRef.current;
      activate(null);
      if (audio) discard(audio);
      clearSkipTimer();
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, [activate, clearSkipTimer, persistSession]);

  /* ---------------------------------------------------------------- 换音质：老的接着放，新的准备好再交接 */

  const adoptStream = useCallback((res: PlayUrl, audio: HTMLAudioElement) => {
    loadedQualityRef.current = res.quality;
    setStreamQuality(res.quality);
    setServedBy(res.servedBy);
    setPlaying(!audio.paused);
    setTime(audio.currentTime || 0);
    setDuration(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : live.current.current?.duration ?? 0);
  }, []);

  /**
   * 新地址装进第二个 <audio>，缓冲到当前位置；然后老的停、新的放，中间只差几十毫秒。
   * 新的要是一直缓冲不出来，或者被浏览器拦了，就什么都不动，老的接着放。
   */
  const handover = useCallback(async (res: PlayUrl, wasPlaying: boolean, token: number): Promise<'ok' | 'cancelled' | 'blocked' | 'failed'> => {
    const old = audioRef.current;
    if (!old) return 'failed';
    const next = new Audio();
    next.preload = 'auto';
    next.volume = live.current.volume;
    next.muted = live.current.muted;

    try {
      await prepareAt(next, res.url, old.currentTime, SWAP_TIMEOUT_MS);
    } catch {
      discard(next);
      return token === swapTokenRef.current ? 'failed' : 'cancelled';
    }
    if (token !== swapTokenRef.current) {
      discard(next);
      return 'cancelled';
    }

    if (!wasPlaying) {
      // 本来是暂停的：换个位置一样的新的，还是暂停
      activate(next);
      discard(old);
      adoptStream(res, next);
      return 'ok';
    }

    swapHoldRef.current = true;
    const at = old.currentTime;
    try {
      next.currentTime = Math.min(at, Math.max((next.duration || at) - 0.2, 0));
    } catch {
      /* 挪不动就从头那一小段开始，差不了多少 */
    }
    old.pause();
    try {
      await next.play();
    } catch {
      swapHoldRef.current = false;
      discard(next);
      if (token === swapTokenRef.current) void old.play().catch(() => {});
      return token === swapTokenRef.current ? 'blocked' : 'cancelled';
    }
    swapHoldRef.current = false;
    if (token !== swapTokenRef.current) {
      discard(next);
      return 'cancelled';
    }
    activate(next);
    discard(old);
    adoptStream(res, next);
    return 'ok';
  }, [activate, adoptStream]);

  const swapQuality = useCallback(async () => {
    const track = live.current.current;
    const quality = live.current.quality;
    if (!track || !audioRef.current) return;
    const token = (swapTokenRef.current += 1);
    const wasPlaying = live.current.playing;
    setSwitching(true);
    try {
      const res = await fetchPlayUrl(track, quality);
      if (token !== swapTokenRef.current) return;
      if (res.quality === loadedQualityRef.current) {
        // 平台就只有现在这个音质：不折腾，老的那条接着放
        showNotice(`这首歌只给得出 ${res.quality === 'high' ? '320k' : '128k'}，不用换`);
        return;
      }
      const result = await handover(res, wasPlaying, token);
      if (result === 'blocked') setError('浏览器没让它在后台切换，点一下播放键再试');
    } catch {
      if (token === swapTokenRef.current) setError('这个音质没取到地址，还按原来的放');
    } finally {
      if (token === swapTokenRef.current) setSwitching(false);
    }
  }, [handover, showNotice]);

  // 换歌、重试：重新取地址（按此刻的音质设置）
  useEffect(() => {
    const audio = audioRef.current;
    if (!current || !audio || nonce === 0) return;
    const token = (tokenRef.current += 1);
    // 换歌了：路上的换音质作废
    swapTokenRef.current += 1;
    setSwitching(false);
    clearSkipTimer();
    setStatus('loading');
    setError('');
    setNotice('');
    setServedBy(null);
    setTime(0);
    setDuration(current.duration ?? 0);

    const controller = new AbortController();
    const fresh = forceFreshRef.current;
    forceFreshRef.current = false;
    const key = trackKey(current);
    if (loadedKeyRef.current !== key) {
      loadedKeyRef.current = key;
      retriedRef.current = false;
      stallTrackRef.current.recoveries = 0;
    }
    loadStartedAtRef.current = Date.now();
    stallTrackRef.current.time = 0;
    stallTrackRef.current.stuckMs = 0;

    fetchPlayUrl(current, live.current.quality, controller.signal, fresh)
      .then((res) => {
        if (token !== tokenRef.current) return;
        audio.src = res.url;
        adoptStream(res, audio);
        // 注意：这里不急着把 status 改成 ready，等 <audio> canplay / playing 真的缓冲好再放行转圈
        if (autoplayRef.current) {
          void audio.play().catch(() => {
            if (token !== tokenRef.current) return;
            setPlaying(false);
            setStatus('ready');
            setError('浏览器拦住了自动播放，点一下播放就好');
          });
        } else {
          setStatus('ready');
        }
        autoplayRef.current = true;
      })
      .catch((err: Error) => {
        if (token !== tokenRef.current || controller.signal.aborted) return;
        setStatus('error');
        setError(err.message || '没取到播放地址');
        scheduleSkip();
      });
    return () => controller.abort();
  }, [current, nonce, clearSkipTimer, scheduleSkip, adoptStream]);

  // 换音质：不重新取整首歌，只在旁边准备好再交接。
  // 取地址的时候还是旧音质的话，等它放出来（status 变 ready）会再走一遍这里
  useEffect(() => {
    if (!current || status !== 'ready' || loadedQualityRef.current === settings.quality) return;
    void swapQuality();
  }, [current, status, settings.quality, swapQuality]);

  // 音量、静音跟着设置走；设置本身记下来
  useEffect(() => {
    writeJson(SETTINGS_KEY, settings);
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = settings.volume;
    audio.muted = settings.muted;
  }, [settings]);

  // 队列变了记一下，关掉页面再回来还在
  useEffect(() => {
    if (!queue.length) {
      removeKey(SESSION_KEY);
      return;
    }
    const timer = window.setTimeout(() => persistSession(false), 400);
    return () => window.clearTimeout(timer);
  }, [queue, pos, persistSession]);

  // 系统的媒体控制：耳机线控、锁屏、键盘上的播放键
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const session = navigator.mediaSession;
    session.metadata = current
      ? new MediaMetadata({
          title: current.title,
          artist: current.artist,
          album: current.album || '',
          artwork: current.cover ? [{ src: current.cover, sizes: '300x300' }] : [],
        })
      : null;
    const play = () => { void audioRef.current?.play().catch(() => {}); };
    const pause = () => audioRef.current?.pause();
    const seekTo = (details: MediaSessionActionDetails) => {
      const audio = audioRef.current;
      if (audio && details.seekTime != null) audio.currentTime = details.seekTime;
    };
    const nudge = (delta: number) => () => {
      const audio = audioRef.current;
      if (audio) audio.currentTime = Math.max(0, audio.currentTime + delta);
    };
    const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', play],
      ['pause', pause],
      ['previoustrack', () => prevRef.current()],
      ['nexttrack', () => nextRef.current(true)],
      ['seekto', seekTo],
      ['seekbackward', nudge(-10)],
      ['seekforward', nudge(10)],
    ];
    for (const [action, handler] of actions) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        /* 有的浏览器不认其中几个动作 */
      }
    }
    return () => {
      for (const [action] of actions) {
        try {
          session.setActionHandler(action, null);
        } catch {
          /* 忽略 */
        }
      }
    };
  }, [current]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    } catch {
      /* 忽略 */
    }
  }, [playing]);

  /* ---------------------------------------------------------------- 对外 */

  /** 换一整份队列，从 startKey 那首开始（找不到就第一首） */
  const playQueue = useCallback((tracks: TrackRef[], startKey?: string, shouldPlay = true) => {
    const list = cleanTracks(tracks);
    if (!list.length) return;
    const startIndex = Math.max(0, list.findIndex((track) => trackKey(track) === startKey));
    autoplayRef.current = shouldPlay;
    setQueue(list);
    setOrder(makeOrder(list.length, live.current.shuffle, startIndex));
    setPos(live.current.shuffle ? 0 : startIndex);
    setStatus('idle');
    setError('');
    bump();
  }, [bump]);

  const next = useCallback((manual = true) => {
    clearSkipTimer();
    const audio = audioRef.current;
    const count = live.current.count;
    if (count === 0) return;
    autoplayRef.current = true;
    if (count === 1) {
      // 队列里只有一首：下一首 = 从头再放
      if (audio) audio.currentTime = 0;
      setTime(0);
      void audio?.play().catch(() => {});
      return;
    }
    setPos((p) => {
      const target = p + 1;
      if (target < count) return target;
      // 到队尾了：手动点的、或者列表循环，回到第一首；否则停在原地
      return manual || live.current.repeat === 'all' ? 0 : p;
    });
  }, [clearSkipTimer]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    const count = live.current.count;
    if (count === 0) return;
    // 放过 3 秒以上：上一首 = 回到开头
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setTime(0);
      return;
    }
    clearSkipTimer();
    autoplayRef.current = true;
    setPos((p) => (p - 1 + count) % count);
  }, [clearSkipTimer]);

  nextRef.current = next;
  prevRef.current = prev;

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || live.current.count === 0) return;
    if (live.current.status === 'idle' || live.current.status === 'error') {
      forceFreshRef.current = true;
      stallTrackRef.current.recoveries = 0;
      autoplayRef.current = true;
      bump();
      return;
    }
    if (live.current.status === 'loading') {
      // 还在取地址时点了暂停：取回来也别放
      autoplayRef.current = false;
      return;
    }
    if (audio.paused) {
      void audio.play().catch(() => setError('浏览器拦住了播放，再点一次就好'));
    } else {
      audio.pause();
    }
  }, [bump]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds;
    const target = Math.max(0, Math.min(seconds, max));
    audio.currentTime = target;
    setTime(target);
  }, []);

  const setVolume = useCallback((value: number) => {
    const volume = Math.max(0, Math.min(1, value));
    setSettingsState((s) => ({ ...s, volume, muted: volume > 0 ? false : s.muted }));
  }, []);

  const toggleMuted = useCallback(() => setSettingsState((s) => ({ ...s, muted: !s.muted })), []);

  const toggleShuffle = useCallback(() => {
    const on = !live.current.shuffle;
    setSettingsState((s) => ({ ...s, shuffle: on }));
    // 正在放的这首不动，只重排前后的顺序
    const currentIndex = live.current.order[live.current.pos] ?? 0;
    const nextOrder = makeOrder(live.current.count, on, currentIndex);
    setOrder(nextOrder);
    setPos(on ? 0 : Math.max(0, nextOrder.indexOf(currentIndex)));
  }, []);

  const cycleRepeat = useCallback(() => {
    const sequence: RepeatMode[] = ['off', 'all', 'one'];
    setSettingsState((s) => ({ ...s, repeat: sequence[(sequence.indexOf(s.repeat) + 1) % sequence.length] }));
  }, []);

  const setQuality = useCallback((quality: Quality) => {
    setSettingsState((s) => (s.quality === quality ? s : { ...s, quality }));
  }, []);

  /** 加到队列：playNow 是「下一首就放它」，否则排在队尾。返回加了几首 */
  const addUpNext = useCallback((tracks: TrackRef[], playNow: boolean): number => {
    const fresh = cleanTracks(tracks).filter((track) => !live.current.queueKeys.has(trackKey(track)));
    if (!fresh.length) return 0;
    const base = live.current.count;
    const appended = fresh.map((_, i) => base + i);
    setQueue((q) => [...q, ...fresh]);
    if (base === 0) {
      autoplayRef.current = true;
      setOrder(appended);
      setPos(0);
      bump();
    } else {
      setOrder((o) => (playNow ? [...o.slice(0, live.current.pos + 1), ...appended, ...o.slice(live.current.pos + 1)] : [...o, ...appended]));
      if (playNow) {
        autoplayRef.current = true;
        setPos((p) => p + 1);
        bump();
      }
    }
    return fresh.length;
  }, [bump]);

  const clearQueue = useCallback(() => {
    const audio = audioRef.current;
    if (audio) discard(audio);
    clearSkipTimer();
    swapTokenRef.current += 1;
    setQueue([]);
    setOrder([]);
    setPos(-1);
    setStatus('idle');
    setError('');
    setNotice('');
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setServedBy(null);
    setSwitching(false);
    removeKey(SESSION_KEY);
  }, [clearSkipTimer]);

  /** 从队列里拿掉几首（按 trackKey）。拿掉的是正在放的这首，就接着放下一首 */
  const removeTracks = useCallback((keys: string[]) => {
    const drop = new Set(keys);
    const q = live.current.queue;
    const keepIndex = q.map((track, i) => (drop.has(trackKey(track)) ? -1 : i)).filter((i) => i >= 0);
    if (keepIndex.length === q.length) return;
    if (!keepIndex.length) {
      clearQueue();
      return;
    }
    const currentIndex = live.current.order[live.current.pos];
    const removingCurrent = currentIndex !== undefined && drop.has(trackKey(q[currentIndex]));
    if (removingCurrent) {
      autoplayRef.current = true;
      setQueue(keepIndex.map((i) => q[i]));
      setOrder(keepIndex);
      setPos(0);
      setStatus('idle');
      bump();
      return;
    }
    const remap = new Map(keepIndex.map((old, i) => [old, i] as const));
    const before = live.current.order.slice(0, live.current.pos);
    setQueue(keepIndex.map((i) => q[i]));
    setOrder(live.current.order.map((i) => remap.get(i) ?? -1).filter((i) => i >= 0));
    setPos(Math.max(0, live.current.pos - before.filter((i) => drop.has(trackKey(q[i]))).length));
  }, [bump, clearQueue]);

  return {
    queue,
    current,
    currentKey,
    playing,
    status,
    error,
    /** 「这首歌只有 128k」这类不打断人的提示，几秒后自己消失 */
    notice,
    time,
    duration,
    volume: settings.volume,
    muted: settings.muted,
    repeat: settings.repeat,
    shuffle: settings.shuffle,
    /** 选的音质 */
    quality: settings.quality,
    /** 正在放的那条流实际的音质 */
    streamQuality,
    /** 正在换音质（老的还放着） */
    switching,
    servedBy,
    playQueue,
    toggle,
    next,
    prev,
    seek,
    setVolume,
    toggleMuted,
    toggleShuffle,
    cycleRepeat,
    setQuality,
    addUpNext,
    removeTracks,
    clearQueue,
  };
}

export type MusicPlayer = ReturnType<typeof useMusicPlayer>;
