'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { MUSIC } from '@/data/anniversary';
import styles from './Music.module.css';

/** on：正在出声；off：关着；waiting：想放，但浏览器要等用户先点一下页面 */
type Status = 'on' | 'off' | 'waiting';

/** active：播放器确实挂着（纪念日没开放、或顶栏被用在别处时，开关不显示） */
type MusicApi = {
  status: Status;
  toggle: () => void;
  /** 有别的声音要响（旧站里的歌）：让路，停了再接着放 */
  duck: (on: boolean) => void;
  /** 显式启动（自动播放等场景调）；用户亲手关过就不启动 */
  play: () => void;
  active: boolean;
};

const noop = () => {};
const MusicContext = createContext<MusicApi>({ status: 'off', toggle: noop, duck: noop, play: noop, active: false });

/** 顶栏的开关、时光机的「让路」都从这里拿状态 */
export const useMusic = () => useContext(MusicContext);

/** 用户亲手关过：之后进纪念日不再自动放 */
const MUTE_KEY = 'lyjy_500_music_off';
/** 放到哪儿了：刷新、从门户回来，都从这儿接着放（只记在当前标签页） */
const TIME_KEY = 'lyjy_500_music_time';
/** 背景音乐只是垫在下面的，不是拿来听歌的：比正常听歌低很多，怕吓到人。想调就只改这一个数（0–1） */
const VOLUME = 0.2;
/** 进来的第一声：三秒才到设定音量；之后从静音恢复用不了这么久 */
const FADE_IN_FIRST = 3000;
const FADE_IN = 800;
/** 浏览器认的「用户来过」：点了一下、按了一个键 */
const GESTURES = ['pointerdown', 'keydown', 'click'] as const;
/** 同时开着好几个标签页时，靠这个通道商量谁出声 */
const CHANNEL = 'lyjy_500_music';

const read = (store: 'localStorage' | 'sessionStorage', key: string) => {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
};

const write = (store: 'localStorage' | 'sessionStorage', key: string, value: string | null) => {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    /* 隐私模式下可能不让存：那就只是这次不记住，不影响播放 */
  }
};

const isErr = (err: unknown, name: string) => err instanceof DOMException && err.name === name;

/**
 * 背景音乐。挂在 /anniversary 的布局上：星轨 → 时光机 → 胶囊都是无刷新跳转，
 * 这一层不会卸载，同一首曲子就一直放下去；离开纪念日才停。
 * opened 由布局按服务器时间决定：还没开放（显示筹备页）时什么都不放。
 */
export function AnniversaryMusic({ opened, children }: { opened: boolean; children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRef = useRef(0);
  const wakeRef = useRef<((e: Event) => void) | null>(null);
  const statusRef = useRef<Status>('off');
  /** 用户想不想听：亲手关过才是不想 */
  const wantedRef = useRef(true);
  /** 正在给别的声音让路 */
  const duckedRef = useRef(false);
  const [status, setStatusState] = useState<Status>('off');

  const setStatus = useCallback((next: Status) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  /** 音量渐变：起来的时候别突然一下，关的时候也别戛然而止 */
  const fade = useCallback((audio: HTMLAudioElement, to: number, ms: number, done?: () => void) => {
    window.clearInterval(fadeRef.current);
    const from = audio.volume;
    const t0 = performance.now();
    const timer = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      audio.volume = from + (to - from) * p;
      if (p >= 1) {
        window.clearInterval(timer);
        done?.();
      }
    }, 40);
    fadeRef.current = timer;
  }, []);

  const start = useCallback(
    async (audio: HTMLAudioElement) => {
      // 这个播放器已经被换掉了（开发时热更新会重挂一次）：别再碰它
      if (audioRef.current !== audio || duckedRef.current) return;
      try {
        await audio.play();
      } catch (err) {
        if (isErr(err, 'NotAllowedError')) {
          // 浏览器不许没被点过的页面出声。退一步：静音先播起来（这个浏览器允许），
          // 等自动播放触发或用户第一次交互时再取消静音淡入——这样倒计时自动开始时音乐能跟上。
          setStatus('waiting');
          audio.muted = true;
          try {
            await audio.play();
          } catch { /* 连静音都不让，就彻底等手势 */ }
          if (wakeRef.current) {
            for (const g of GESTURES) window.removeEventListener(g, wakeRef.current);
          }
          const wake = (e: Event) => {
            // 点的是开关自己的话，交给开关处理，不然会刚放又被关掉
            if (e.target instanceof Element && e.target.closest('[data-music-toggle]')) return;
            for (const g of GESTURES) window.removeEventListener(g, wake);
            wakeRef.current = null;
            void start(audio);
          };
          wakeRef.current = wake;
          for (const g of GESTURES) window.addEventListener(g, wake, { passive: true });
          return;
        }
        // AbortError：play() 被中途的暂停或卸载打断，不算出错
        if (!isErr(err, 'AbortError')) setStatus('off');
      }
    },
    [setStatus],
  );

  const mute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    wantedRef.current = false;
    write('localStorage', MUTE_KEY, '1');
    setStatus('off');
    fade(audio, 0, 320, () => audio.pause());
  }, [fade, setStatus]);

  const unmute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    wantedRef.current = true;
    write('localStorage', MUTE_KEY, null);
    // 关掉的余音还没落完就又打开：这时不会再触发 playing，直接把音量拉回来
    if (!audio.paused) fade(audio, VOLUME, FADE_IN);
    void start(audio);
  }, [fade, start]);

  const toggle = useCallback(() => {
    // 正在出声，或者正给旧站的歌让路：点一下都是「不要了」
    if (statusRef.current === 'on' || duckedRef.current) mute();
    else unmute();
  }, [mute, unmute]);

  const duck = useCallback(
    (on: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;
      duckedRef.current = on;
      if (on) audio.pause();
      else if (wantedRef.current) void start(audio);
    },
    [start],
  );

  useEffect(() => {
    // 纪念日还没开放（显示的是筹备页）：不放
    if (!opened) return;

    const audio = new Audio(MUSIC.src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audioRef.current = audio;

    // 蓝牙耳机、系统媒体栏里显示曲名
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: MUSIC.title, artist: MUSIC.artist });
    }

    wantedRef.current = read('localStorage', MUTE_KEY) !== '1';
    const saved = Number(read('sessionStorage', TIME_KEY));

    // 几个标签页同时开着纪念日：谁最后开始放就只留谁，不然同一首歌会叠成两道
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    if (channel) {
      channel.onmessage = (e: MessageEvent) => {
        if (e.data === 'play' && !audio.paused) audio.pause();
      };
    }

    let lastSecond = -1;
    let firstSound = true;
    const onTime = () => {
      const second = Math.floor(audio.currentTime);
      if (second !== lastSecond) {
        lastSecond = second;
        write('sessionStorage', TIME_KEY, audio.currentTime.toFixed(1));
      }
    };
    const onPlay = () => setStatus('on');
    // 淡入要等真正出声的那一刻（playing）：play 事件比出声早得多，缓冲那几秒音量早就到位了
    const onPlaying = () => {
      // 静音解锁态：等自动播放触发 play() 或用户交互时再出声，这里先不淡入
      if (audio.muted) return;
      fade(audio, VOLUME, firstSound ? FADE_IN_FIRST : FADE_IN);
      firstSound = false;
      channel?.postMessage('play');
    };
    const onPause = () => {
      if (statusRef.current === 'on') setStatus('off');
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);

    // 接着上次的位置放：等知道了时长再跳过去（这时还没出声，不会漏出半句开头）
    const seek = () => {
      if (Number.isFinite(saved) && saved > 1 && saved < audio.duration - 2) audio.currentTime = saved;
    };
    if (audio.readyState >= 1) seek();
    else audio.addEventListener('loadedmetadata', seek, { once: true });

    // 现在就叫它放：有的浏览器（手机 Safari）不点播放根本不去加载
    if (wantedRef.current) void start(audio);

    return () => {
      write('sessionStorage', TIME_KEY, audio.currentTime.toFixed(1));
      window.clearInterval(fadeRef.current);
      if (wakeRef.current) for (const g of GESTURES) window.removeEventListener(g, wakeRef.current);
      wakeRef.current = null;
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      channel?.close();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [fade, opened, setStatus, start]);

  /** 显式启动：自动播放开始时使用。尊重用户「亲手关过」的选择，也尊重正在让路的状态 */
  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !wantedRef.current || duckedRef.current) return;
    // 静音解锁态：取消静音，从这里淡入——自动播放触发时音乐就跟着起来
    if (audio.muted) {
      audio.muted = false;
      // 已经解锁出声了，撤掉等手势的监听，免得用户一点击又重入 start 把状态搞乱
      if (wakeRef.current) {
        for (const g of GESTURES) window.removeEventListener(g, wakeRef.current);
        wakeRef.current = null;
      }
      setStatus('on');
      fade(audio, VOLUME, FADE_IN);
      return;
    }
    if (!audio.paused && statusRef.current === 'on') return;
    void start(audio);
  }, [fade, setStatus, start]);

  const api = useMemo(() => ({ status, toggle, duck, play, active: opened }), [status, toggle, duck, play, opened]);

  return <MusicContext.Provider value={api}>{children}</MusicContext.Provider>;
}

/** 顶栏最右边那个开关：出声时是跳动的音条和曲名，关着是一个静音图标 */
export function MusicToggle() {
  const { status, toggle, active } = useMusic();
  const on = status === 'on';
  const track = `${MUSIC.artist} 的 ${MUSIC.title}`;

  if (!active) return null;

  return (
    <button
      type="button"
      data-music-toggle
      onClick={toggle}
      className={`${styles.toggle} ${on ? styles.on : ''} ${status === 'waiting' ? styles.waiting : ''}`}
      title={`背景音乐 · ${track}`}
      aria-label={on ? `背景音乐：${track}，正在播放。点一下静音` : `放上背景音乐：${track}`}
    >
      {on ? (
        <span className={styles.eq} aria-hidden="true">
          <i className={styles.eqLine} />
          <i className={styles.eqLine} />
          <i className={styles.eqLine} />
        </span>
      ) : (
        <svg
          className={styles.icon}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 6.2h2.2L8 3.4v9.2L4.7 9.8H2.5z" />
          <path d="M10.6 6.2l3.6 3.6M14.2 6.2l-3.6 3.6" />
        </svg>
      )}
      <span className={styles.text} aria-hidden="true">
        {on ? MUSIC.title : status === 'waiting' ? '放上音乐' : '音乐'}
      </span>
    </button>
  );
}
