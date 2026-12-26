'use client';

import { useState, useEffect, useRef, useCallback, useMemo, useImperativeHandle } from 'react';
import Link from 'next/link';
import UpdateTimeline, { type Release } from '@/components/UpdateTimeline';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import Background from '@/components/Background';
import BottomSheet from '@/components/ui/BottomSheet';
import { useIsPhone } from '@/features/music/useIsPhone';
import { enterFullscreen, exitFullscreen, fullscreenSupported, isFullscreen, onFullscreenChange } from '@/features/music/fullscreen';
import './movie-phone.css';

// ============ 类型定义 ============
interface VodItem {
  vod_id: number;
  vod_name: string;
  vod_pic: string;
  vod_remarks: string;
  vod_year?: string;
  vod_class?: string;
  vod_score?: string;
}

/** 手机版底坞上的五个页签（电脑上没有底坞，这些都是一页里的东西） */
type PhoneTab = 'home' | 'category' | 'search' | 'history' | 'settings';
const PHONE_TABS: { id: PhoneTab; label: string; icon: string }[] = [
  { id: 'home', label: '首页', icon: 'fa-house' },
  { id: 'category', label: '分类', icon: 'fa-shapes' },
  { id: 'search', label: '搜索', icon: 'fa-magnifying-glass' },
  { id: 'history', label: '历史', icon: 'fa-clock-rotate-left' },
  { id: 'settings', label: '设置', icon: 'fa-gear' },
];

/** 播放器交给外面的动作（手机上的迷你播放条要点播放/暂停） */
interface PlayerApi {
  toggle: () => void;
}

/** 影片筛选：排序 / 类型 / 年份（前端对当前页数据筛选排序） */
type SortKey = 'default' | 'score' | 'year' | 'name';
type TypeFilter = 'all' | 'movie' | 'tv' | 'variety' | 'anime';
type YearFilter = 'all' | '2026' | '2025' | '2024' | 'older';

const SORT_LABELS: Record<SortKey, string> = {
  default: '默认排序', score: '评分最高', year: '年份最新', name: '名称 A-Z',
};
const TYPE_LABELS: Record<TypeFilter, string> = {
  all: '全部类型', movie: '电影', tv: '电视剧', variety: '综艺', anime: '动漫',
};
const YEAR_LABELS: Record<YearFilter, string> = {
  all: '全部年份', '2026': '2026', '2025': '2025', '2024': '2024', older: '更早',
};

/** 玻璃质感筛选下拉：替代原生 select，与整站深色玻璃风格一致 */
function FilterSelect<T extends string>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="movie-fs" ref={ref}>
      <button type="button" className="movie-fs-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>{options[value]}</span>
        <i className={`fa-solid fa-chevron-down text-[9px] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="movie-fs-menu" role="listbox">
          {(Object.keys(options) as T[]).map((k) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={k === value}
              className={`movie-fs-opt${k === value ? ' is-on' : ''}`}
              onClick={() => { onChange(k); setOpen(false); }}
            >
              {options[k]}
              {k === value && <i className="fa-solid fa-check text-[10px] ml-auto" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** 从 vod_class / 分类名推断影片类型 */
function matchType(v: VodItem, t: TypeFilter): boolean {
  if (t === 'all') return true;
  const text = `${v.vod_class ?? ''} ${(v as VodItem & { type_name?: string }).type_name ?? ''}`;
  if (t === 'movie') return /电影|影片|动作|喜剧|爱情|科幻|恐怖|剧情|战争|犯罪|悬疑|奇幻|冒险/.test(text);
  if (t === 'tv') return /电视剧|连续剧|剧集|欧美剧|日剧|韩剧|国产剧|香港剧|马泰剧/.test(text);
  if (t === 'variety') return /综艺|真人秀/.test(text);
  if (t === 'anime') return /动漫|动画|番剧/.test(text);
  return true;
}

function matchYear(v: VodItem, y: YearFilter): boolean {
  if (y === 'all') return true;
  const year = String(v.vod_year ?? '').slice(0, 4);
  if (!year) return false;
  if (y === 'older') return year < '2024';
  return year === y;
}

interface VodDetail extends VodItem {
  vod_content: string;
  vod_actor: string;
  vod_director: string;
  vod_play_from: string;
  vod_play_url: string;
  vod_pubdate?: string;
}

interface Category {
  type_id: number;
  type_name: string;
}

/** 本地播放历史：只存本地，不上传服务器 */
interface WatchHistory {
  vodId: number;
  name: string;
  pic: string;
  epIndex: number;
  epName: string;
  seconds: number;
  updatedAt: number;
}
const HISTORY_KEY = 'movie_watch_history';

function readHistory(): WatchHistory[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function writeHistory(list: WatchHistory[]) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch { /* 隐私模式忽略 */ }
}

/** 手机搜索页上「最近搜索」的几个词（只存本地） */
const SEARCH_HISTORY_KEY = 'movie_search_history';
function writeSearchHistory(list: string[]) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list)); } catch { /* 隐私模式忽略 */ }
}
function fmtSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`
           : `${m}:${String(ss).padStart(2,'0')}`;
}

// 剧集
interface Episode {
  name: string;
  url: string;
}

// 播放线路
interface PlayLine {
  id: string;
  name: string;
  type: 'hls' | 'collector';
  // hls: 直接用 episode.url（当前采集站的 m3u8，最快）
  // collector: 用 collectorUrl 重新搜当前影片名，取该站的 m3u8 播放（多源兜底）
  collectorUrl?: string;
}

/** 线路测速结果：ok=false 表示超时/不可达，ms 为该次请求耗时 */
interface LineLatency {
  ms: number;
  ok: boolean;
  error?: string;
}

// ============ 常量 ============
const DEFAULT_COLLECTOR = 'http://ffzy5.tv/api.php/provide/vod/';
const COLLECTOR_STORAGE_KEY = 'movie_collector_url';
const MINIMAL_MODE_KEY = 'movie_minimal_mode';
/** 手机上进页面问过「要不要全屏」、点了「暂不用」：这么久之内不再问 */
const FS_LATER_KEY = 'movie_fs_later';
const FS_LATER_MS = 7 * 24 * 60 * 60 * 1000;
// hls.js 自托管：原先从 cdn.jsdelivr.net 加载，该 CDN 不可达时视频会完全播不了
const HLS_SCRIPT_SRC = '/vendor/hls.min.js';

// 预设采集站列表（移植自 MoonTV 开源项目 config.json，实测筛选可用站点）
// 来源：https://github.com/samqin123/MoonTV/blob/main/config.json
// 复测日期 2026-11-13：原线路③域名解析已失效，替换为实测可用的飘零资源
/** 预设采集站：note=实测片库量（2026-12-04），feature=站点特色 */
/** 预设采集站：note=实测片库量，feature=特色，speed=站主实测速度，ads=广告情况 */
const COLLECTOR_PRESETS: {
  name: string; url: string; note: string; feature: string;
  speed: 'fast' | 'slow'; ads: 'yes' | 'no' | 'unknown';
}[] = [
  { name: '非凡影视（默认）', url: 'http://ffzy5.tv/api.php/provide/vod/', note: '9.9万部', feature: '老牌综合站，电影电视剧、欧美日韩剧收录较全', speed: 'fast', ads: 'no' },
  { name: '360资源', url: 'https://360zy.com/api.php/provide/vod/', note: '7.6万部', feature: '老牌综合站，接口稳定，响应快', speed: 'fast', ads: 'yes' },
  { name: '无尽资源', url: 'https://api.wujinapi.me/api.php/provide/vod/', note: '12.7万部', feature: '片库量大，含常规影视与体育赛事', speed: 'slow', ads: 'unknown' },
  { name: '最大资源', url: 'https://api.zuidapi.com/api.php/provide/vod/', note: '12.7万部', feature: '片库最大，国产剧与动作片收录多', speed: 'slow', ads: 'unknown' },
  { name: '极速资源', url: 'https://jszyapi.com/api.php/provide/vod/', note: '11.8万部', feature: '动漫、短剧栏目收录较多，更新快', speed: 'slow', ads: 'unknown' },
  { name: '魔都资源', url: 'https://www.mdzyapi.com/api.php/provide/vod/', note: '9.3万部', feature: '动漫分区最全（国产/日韩/欧美/港台）', speed: 'fast', ads: 'yes' },
  { name: '火狐资源', url: 'https://hhzyapi.com/api.php/provide/vod', note: '11.9万部', feature: '聚合站，欧美剧日韩剧与体育赛事都多', speed: 'slow', ads: 'unknown' },
  { name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod/', note: '12万部', feature: '综合站，额外收录较多体育赛事直播与录像', speed: 'slow', ads: 'unknown' },
];

// 播放线路：全部为预设采集站，切到某线路时用影片名去该站现搜取 m3u8。
// 一个站没片或失效，切另一个站即可，大幅提升可播率。
// 线路编号与设置里的节点编号一一对应（①非凡 ②360 ③无尽 …）。
const PLAY_LINES: PlayLine[] = [
  { id: 'feifan', name: '① 非凡影视', type: 'collector', collectorUrl: 'http://ffzy5.tv/api.php/provide/vod/' },
  { id: 'zy360', name: '② 360资源', type: 'collector', collectorUrl: 'https://360zy.com/api.php/provide/vod/' },
  { id: 'wujin', name: '③ 无尽资源', type: 'collector', collectorUrl: 'https://api.wujinapi.me/api.php/provide/vod/' },
  { id: 'zuida', name: '④ 最大资源', type: 'collector', collectorUrl: 'https://api.zuidapi.com/api.php/provide/vod/' },
  { id: 'jisu', name: '⑤ 极速资源', type: 'collector', collectorUrl: 'https://jszyapi.com/api.php/provide/vod/' },
  { id: 'modu', name: '⑥ 魔都资源', type: 'collector', collectorUrl: 'https://www.mdzyapi.com/api.php/provide/vod/' },
  { id: 'huohu', name: '⑦ 火狐资源', type: 'collector', collectorUrl: 'https://hhzyapi.com/api.php/provide/vod' },
  { id: 'guangsu', name: '⑧ 光速资源', type: 'collector', collectorUrl: 'https://api.guangsuapi.com/api.php/provide/vod/' },
];

// 免责声明文本
const DISCLAIMER_MAIN = '视频资源全部来源于第三方播放接口，本站服务器不储存任何视频资源。视频中自带广告、视频内容均归属第三方平台，本站不承担相关责任。如有版权争议，请直接联系对应第三方资源方。';
const DISCLAIMER_SUB = '每条线路会自动测速并显示延迟，播放异常时可切换到延迟更低的线路。';

// 违规内容过滤黑名单（明确违法的，一律删除不显示）
const BLOCKED_KEYWORDS = ['伦理', '三级', '两性', '情色', '成人', 'AV'];


// 判断是否为违法内容（直接删除）
function isBlocked(text: string): boolean {
  if (!text) return false;
  return BLOCKED_KEYWORDS.some((kw) => text.includes(kw));
}

/** 片名整理：去掉多余的空格，去掉采集站在名字后面缀的「AI」标记 */
function cleanTitle(name: string): string {
  const text = name.trim().split(' ').filter(Boolean).join(' ');
  return text.endsWith(' AI') ? text.slice(0, -3) : text;
}

/** 「要不要全屏」这句被「暂不用」按下去了没有（按下去一个星期） */
function fsPromptSilenced(): boolean {
  try {
    return Date.now() - (Number(localStorage.getItem(FS_LATER_KEY)) || 0) < FS_LATER_MS;
  } catch {
    return false;
  }
}

function silenceFsPrompt(): void {
  try { localStorage.setItem(FS_LATER_KEY, String(Date.now())); } catch { /* 存不下就算了：下次进来再问 */ }
}

/** 现在是不是全屏（手机版「设置」里的开关用） */
function useIsFullscreen(): boolean {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(isFullscreen());
    sync();
    return onFullscreenChange(sync);
  }, []);
  return full;
}

/** 底部面板里的一列选项（排序 / 类型 / 年份） */
function SheetOptions<T extends string>({ options, value, onPick }: {
  options: Record<T, string>;
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className="ui-sheet-options" role="listbox">
      {(Object.keys(options) as T[]).map((k) => (
        <button
          key={k}
          type="button"
          role="option"
          aria-selected={k === value}
          className="ui-sheet-opt"
          data-on={k === value}
          onClick={() => onPick(k)}
        >
          {options[k]}
          {k === value && <i className="fa-solid fa-check text-xs" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

// 倍速选项
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

// ============ 工具函数 ============
function getCollectorUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_COLLECTOR;
  return localStorage.getItem(COLLECTOR_STORAGE_KEY) || DEFAULT_COLLECTOR;
}

function setCollectorUrl(url: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(COLLECTOR_STORAGE_KEY, url);
}

// ============ 播放线路测速 ============
// 结果缓存 5 分钟：避免每打开一部影片就并发打满 10 个采集站
let latencyCache: { at: number; data: Record<string, LineLatency> } | null = null;
const LATENCY_TTL = 5 * 60 * 1000;

/** 线路①用「当前采集站」，其余线路用各自绑定的采集站 */
function lineCollector(line: PlayLine): string {
  return line.type === 'hls' ? getCollectorUrl() : line.collectorUrl || DEFAULT_COLLECTOR;
}

async function pingLine(line: PlayLine): Promise<[string, LineLatency]> {
  try {
    const res = await fetch(
      `/api/movie/ping?collector=${encodeURIComponent(lineCollector(line))}`,
      { cache: 'no-store' },
    );
    const data = await res.json();
    return [line.id, { ms: Number(data.ms) || 0, ok: Boolean(data.ok) }];
  } catch {
    return [line.id, { ms: 0, ok: false }];
  }
}

function latencyLabel(lat?: LineLatency, loading = false): string {
  if (!lat) return loading ? '测速中…' : '未测速';
  return lat.ok ? `${lat.ms} ms` : '当前网络不可达';
}

function latencyTone(lat?: LineLatency): string {
  if (!lat) return 'text-white/40';
  if (!lat.ok) return 'text-red-300';
  if (lat.ms < 500) return 'text-emerald-300';
  if (lat.ms < 1200) return 'text-yellow-300';
  return 'text-orange-300';
}

/** 限制并发，避免本地 8 个测速请求同时打出去被网络/站点限流误判 */
async function mapWithConcurrency<T, R>(
  items: T[], limit: number, worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const result = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      result[i] = await worker(items[i]);
    }
  });
  await Promise.all(runners);
  return result;
}

// 动态加载 hls.js
let hlsPromise: Promise<any> | null = null;
function loadHls(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject();
  if ((window as any).Hls) return Promise.resolve((window as any).Hls);
  if (hlsPromise) return hlsPromise;
  hlsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = HLS_SCRIPT_SRC;
    script.onload = () => {
      if ((window as any).Hls) resolve((window as any).Hls);
      else reject(new Error('hls.js 加载失败'));
    };
    script.onerror = () => reject(new Error('hls.js 加载失败'));
    document.head.appendChild(script);
  });
  return hlsPromise;
}

// 时间格式化
function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '00:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ============ 自定义视频播放器组件 ============
// 仅用于 LZM3U8 线路（hls.js 直接播放）
function CustomVideoPlayer({
  src,
  onPrevEpisode,
  onNextEpisode,
  onProgress,
  initialTime,
  apiRef,
  onPlayingChange,
}: {
  src: string;
  onPrevEpisode?: () => void;
  onNextEpisode?: () => void;
  /** 播放进度上报（秒），由外层写入本地历史 */
  onProgress?: (seconds: number) => void;
  /** 从历史进入时指定的起始秒数 */
  initialTime?: number;
  /** 把播放/暂停交到外面（手机上的迷你播放条用） */
  apiRef?: React.Ref<PlayerApi>;
  /** 播放 / 暂停变了告诉外面 */
  onPlayingChange?: (playing: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const hideControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const proxyFallbackRef = useRef(false);
  const lastSrcRef = useRef<string | null>(null);
  const resumeTimeRef = useRef<number>(0);
  const qualityRef = useRef<'auto' | 'low'>('auto');
  const lastReportRef = useRef<number>(-1);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showRateMenu, setShowRateMenu] = useState(false);
  const [rate, setRate] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [landscapeMode, setLandscapeMode] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [useProxy, setUseProxy] = useState(true); // 服务端代理加速，失败自动回退
  const [quality, setQuality] = useState<'auto' | 'low'>('auto'); // 手动强制流畅

  // 加载视频源
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    setLoading(true);
    lastReportRef.current = -1;
    proxyFallbackRef.current = false;
    // 同一个 src 重新加载（切代理/切画质）→ 续播；换集才从头
    const sameSource = lastSrcRef.current === src;
    lastSrcRef.current = src;
    const resumeAt = initialTime && initialTime > 0 ? initialTime : (sameSource ? resumeTimeRef.current : 0);
    setCurrentTime(resumeAt);
    setDuration(0);
    setBuffered(0);

    // 超时兜底：有些 m3u8 请求既不返回也不报 fatal error，
    // 只靠 waiting/playing 事件会让转圈圈永远不消失。12 秒后主动停转并提示换源。
    if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    stallTimerRef.current = window.setTimeout(() => {
      stallTimerRef.current = null;
      setLoading(false);
      toast.warning('这一集首次加载偏慢，正在多线路重试；持续转圈可换一条线路');
    }, 12000);

    // 清理旧 hls
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    // 服务端代理：带正确 Referer 绕防盗链，显著改善第三方 CDN 的首帧时间。
    // 代理失败时 hls.js 会报 fatal network error，此时自动回退到直连。
    const proxiedSrc = `/api/movie/stream?url=${encodeURIComponent(src)}`;
    const url = useProxy ? proxiedSrc : src;

    // 采集站的 m3u8 常不带扩展名（如 https://v.xxx.com/share/abc），
    // 不能只靠 .m3u8 后缀判断；只把明确的直链媒体格式交给 <video> 原生播放。
    const isDirectMedia = /\.(mp4|webm|ogg|ogv|m4v|mov)(\?|#|$)/i.test(url);
    if (isDirectMedia) {
      video.src = url;
      return;
    }

    // Chromium 的 canPlayType('application/vnd.apple.mpegurl') 会返回 "maybe"，
    // 但实际并不支持 HLS 解复用：若据此直接 video.src = m3u8，会报
    // DEMUXER_ERROR_COULD_NOT_PARSE。所以一律优先用 hls.js（站内自托管），
    // 只有 hls.js 不支持 / 加载失败时才回退原生 HLS（Safari）。
    let cancelled = false;
    const playNative = () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
      } else {
        toast.error('当前浏览器不支持该视频格式');
      }
    };

    loadHls()
      .then((Hls) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          playNative();
          return;
        }
        // 加载优化：m3u8 本身就是分段的，这里调的是「起步胆量」和缓冲深度。
        // 默认 abrEwmaDefaultEstimate=500kbps 太保守，会先下最低画质慢慢爬，
        // 综艺等高码率片源因此长时间转圈。提到 5Mbps 起步，直接按可用带宽选档。
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,          // 点播不需要低延迟，稳比快重要
          abrEwmaDefaultEstimate: 5000000, // 初始带宽估计：5Mbps
          abrEwmaFastLive: 3,
          abrEwmaSlowLive: 9,
          maxBufferLength: 60,           // 目标缓冲 60 秒（默认 30）
          maxMaxBufferLength: 180,       // 上限 180 秒
          backBufferLength: 30,          // 只留 30 秒回看缓冲，省内存
          capLevelToPlayerSize: true,    // 小窗口不加载超高清，避免浪费带宽
          fragLoadingMaxRetry: 6,        // 分片失败多试几次
          fragLoadingMaxRetryTimeout: 8000,
          levelLoadingMaxRetry: 4,
          manifestLoadingMaxRetry: 3,
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, (_: any, data: any) => {
          // 流畅模式：直接锁最低档，先播起来再说（综艺等高码率片源尤其有效）
          if (qualityRef.current === 'low' && data?.levels?.length > 1) {
            hls.currentLevel = 0;
          }
          // 续播：回到切换前的进度（换集时 resumeAt=0）
          if (resumeAt > 0) {
            try { video.currentTime = resumeAt; } catch { /* 元数据未就绪时忽略 */ }
          }
          video.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_: any, data: any) => {
          if (!data.fatal) return; // 非致命错误（个别分片超时）hls.js 会自己重试，不打扰用户
          // 网络类错误先让 hls.js 降级/恢复；恢复不了再提示换线路
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            // 代理模式失败且没回退过 → 直连重试一次
            if (useProxy && !proxyFallbackRef.current) {
              proxyFallbackRef.current = true;
              setUseProxy(false);
              toast.info('加速线路未接通，已切换到直连');
              return;
            }
            hls.startLoad();
            toast.warning('网络波动，正在自动重试…');
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            toast.warning('播放出现异常，正在自动恢复…');
          } else {
            toast.error('视频加载失败，请尝试切换播放线路');
          }
        });
      })
      .catch(() => {
        if (!cancelled) playNative();
      });

    return () => {
      cancelled = true;
      if (stallTimerRef.current) { clearTimeout(stallTimerRef.current); stallTimerRef.current = null; }
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, useProxy]);

  // 画质切换：不重新加载视频，只切 hls 档位 → 进度/缓冲都保住
  useEffect(() => {
    qualityRef.current = quality;
    const hls = hlsRef.current;
    if (!hls) return;
    try {
      hls.currentLevel = quality === 'low' ? 0 : -1; // -1 = 自动
      toast.info(quality === 'low' ? '已切到流畅画质，继续播放' : '已恢复自动画质，继续播放');
    } catch { /* 部分版本 hls 尚未就绪，MANIFEST_PARSED 会按 qualityRef 再设一次 */ }
  }, [quality]);

  // 视频事件监听
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      if (!dragging) {
        setCurrentTime(video.currentTime);
        resumeTimeRef.current = video.currentTime;
        // 每 5 秒上报一次，避免写入 localStorage 过于频繁
        if (onProgress && Math.floor(video.currentTime) - lastReportRef.current >= 5) {
          lastReportRef.current = Math.floor(video.currentTime);
          onProgress(video.currentTime);
        }
      }
    };
    const onDur = () => setDuration(video.duration);
    const onProg = () => {
      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1));
      }
    };
    const onVol = () => {
      setVolume(video.volume);
      setMuted(video.muted);
    };
    const onWait = () => setLoading(true);
    const onPlaying = () => { setLoading(false); if (stallTimerRef.current) { clearTimeout(stallTimerRef.current); stallTimerRef.current = null; } };
    const onCanPlay = () => { setLoading(false); if (stallTimerRef.current) { clearTimeout(stallTimerRef.current); stallTimerRef.current = null; } };
    const onEnded = () => {
      if (onNextEpisode) onNextEpisode();
    };

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDur);
    video.addEventListener('progress', onProg);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('waiting', onWait);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('ended', onEnded);

    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDur);
      video.removeEventListener('progress', onProg);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('waiting', onWait);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('ended', onEnded);
    };
  }, [dragging, onNextEpisode, onProgress]);

  // 全屏状态监听：桌面用 Fullscreen API，iOS Safari 用 webkit 私有事件
  useEffect(() => {
    const onFs = () => {
      const video = videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
      setIsFullscreen(Boolean(document.fullscreenElement || video?.webkitDisplayingFullscreen));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitbeginfullscreen', onFs);
    document.addEventListener('webkitendfullscreen', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitbeginfullscreen', onFs);
      document.removeEventListener('webkitendfullscreen', onFs);
    };
  }, []);

  // 可控横屏层：锁不住方向时也能横向观看
  useEffect(() => {
    if (!landscapeMode) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLandscapeMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [landscapeMode]);

  // 控制条自动隐藏
  const triggerHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    if (playing) {
      hideControlsTimer.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, [playing]);

  useEffect(() => {
    triggerHideTimer();
  }, [triggerHideTimer]);

  // 操作函数
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play();
    else video.pause();
  };

  useImperativeHandle(apiRef, () => ({ toggle: togglePlay }));
  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const v = parseFloat(e.target.value);
    video.volume = v;
    video.muted = v === 0;
  };

  const handleRateChange = (r: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = r;
    setRate(r);
    setShowRateMenu(false);
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;

    // 已经在可控横屏层里：退出并解锁方向
    if (landscapeMode) {
      setLandscapeMode(false);
      try {
        const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
        orientation.unlock?.();
      } catch { /* 不支持就忽略 */ }
      if (document.fullscreenElement) void document.exitFullscreen();
      return;
    }

    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const mobile = window.innerWidth <= 640 || coarse;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    // iOS 原生全屏会跟随系统方向锁，用户反馈仍是竖屏；这里直接用可控横屏层
    if (ios && mobile) {
      setLandscapeMode(true);
      return;
    }

    // 桌面或 Android：先请求全屏，再尝试锁定横屏
    if (container.requestFullscreen) {
      try { await container.requestFullscreen(); } catch { /* 手势不足时继续尝试横屏层 */ }
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (value: 'landscape') => Promise<void>;
          unlock?: () => void;
        };
        await orientation.lock?.('landscape');
      } catch {
        // Android 部分浏览器不给锁方向，退回可控横屏层
        if (mobile) setLandscapeMode(true);
      }
      return;
    }

    if (mobile) setLandscapeMode(true);
  };

  // 进度条交互
  const seekTo = (clientX: number) => {
    const video = videoRef.current;
    const bar = progressRef.current;
    if (!video || !bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * duration;
    setCurrentTime(ratio * duration);
  };

  const onProgressMouseDown = (e: React.MouseEvent) => {
    setDragging(true);
    seekTo(e.clientX);
    const onMove = (ev: MouseEvent) => seekTo(ev.clientX);
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const onProgressTouchStart = (e: React.TouchEvent) => {
    e.preventDefault();
    setDragging(true);
    seekTo(e.touches[0].clientX);
    const onMove = (ev: TouchEvent) => seekTo(ev.touches[0].clientX);
    const onEnd = () => {
      setDragging(false);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  };

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className={`movie-player relative w-full aspect-video bg-black group/player overflow-hidden select-none ${landscapeMode ? 'is-landscape' : ''}`}
      onMouseMove={triggerHideTimer}
      onMouseLeave={() => playing && setShowControls(false)}
      onTouchStart={triggerHideTimer}
    >
      <video
        ref={videoRef}
        className="w-full h-full"
        playsInline
        onClick={togglePlay}
      />

      {/* 加载圈 */}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-12 h-12 border-3 border-white/30 border-t-amber-500 rounded-full animate-spin"></div>
        </div>
      )}

      {/* 中间大播放按钮（暂停时显示） */}
      {!playing && !loading && (
        <button
          onClick={togglePlay}
          className="movie-player-bigplay absolute inset-0 flex items-center justify-center"
          aria-label="播放"
        >
          <div className="movie-player-bigplay-dot w-20 h-20 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-amber-500/80 transition-all">
            <i className="fa-solid fa-play text-white text-2xl ml-1"></i>
          </div>
        </button>
      )}

      {/* 控制条 */}
      <div
        className={`movie-player-controls absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pt-12 pb-3 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* 进度条 */}
        <div
          ref={progressRef}
          onMouseDown={onProgressMouseDown}
          onTouchStart={onProgressTouchStart}
          className="movie-player-progress relative h-1.5 hover:h-2.5 transition-all bg-white/20 rounded-full cursor-pointer mb-3 group/progress touch-none"
        >
          {/* 缓冲 */}
          <div
            className="absolute left-0 top-0 h-full bg-white/30 rounded-full"
            style={{ width: `${bufferedPct}%` }}
          />
          {/* 已播放 */}
          <div
            className="absolute left-0 top-0 h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full"
            style={{ width: `${progressPct}%` }}
          >
            {/* 拖动手柄 */}
            <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 bg-amber-500 rounded-full shadow-lg opacity-0 group-hover/progress:opacity-100 transition-opacity"></div>
          </div>
        </div>

        {/* 按钮组 */}
        <div className="movie-player-row flex items-center gap-3 text-white">
          {/* 上一集 */}
          {onPrevEpisode && (
            <button
              onClick={onPrevEpisode}
              className="hover:text-amber-400 transition-colors"
              title="上一集"
            >
              <i className="fa-solid fa-backward-step"></i>
            </button>
          )}
          {/* 播放/暂停 */}
          <button
            onClick={togglePlay}
            className="hover:text-amber-400 transition-colors"
            title={playing ? '暂停' : '播放'}
          >
            <i className={`fa-solid ${playing ? 'fa-pause' : 'fa-play'}`}></i>
          </button>
          {/* 下一集 */}
          {onNextEpisode && (
            <button
              onClick={onNextEpisode}
              className="hover:text-amber-400 transition-colors"
              title="下一集"
            >
              <i className="fa-solid fa-forward-step"></i>
            </button>
          )}

          {/* 音量 */}
          <div className="flex items-center gap-2 group/vol">
            <button onClick={toggleMute} className="hover:text-amber-400 transition-colors" title={muted ? '取消静音' : '静音'}>
              <i className={`fa-solid ${muted || volume === 0 ? 'fa-volume-xmark' : volume < 0.5 ? 'fa-volume-low' : 'fa-volume-high'}`}></i>
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={muted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-0 group-hover/vol:w-16 transition-all duration-300 accent-amber-500 cursor-pointer"
            />
          </div>

          {/* 时间 */}
          <span className="text-xs text-white/80 tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          {/* 右侧 */}
          <div className="movie-player-right ml-auto flex items-center gap-3">
            {/* 画质模式：流畅优先 / 自动 */}
            <button
              onClick={() => setQuality((q) => q === 'auto' ? 'low' : 'auto')}
              className={`text-[11px] px-2 py-0.5 rounded border transition-colors ${
                quality === 'low'
                  ? 'border-sky-400/60 text-sky-300 bg-sky-400/10'
                  : 'border-white/20 text-white/60 hover:text-white'
              }`}
              title={quality === 'low' ? '当前：流畅优先（低画质，加载更快）' : '当前：自动画质（按网速选档）'}
            >
              {quality === 'low' ? '流畅' : '自动'}
            </button>
            {/* 倍速 */}
            <div className="relative">
              <button
                onClick={() => setShowRateMenu(!showRateMenu)}
                className="hover:text-amber-400 transition-colors text-sm px-1.5 py-0.5 rounded"
                title="倍速"
              >
                {rate}x <i className="fa-solid fa-caret-down ml-0.5 text-xs"></i>
              </button>
              <AnimatePresence>
                {showRateMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute bottom-full right-0 mb-2 bg-black/90 backdrop-blur-md border border-white/10 rounded-lg overflow-hidden py-1 min-w-[80px]"
                  >
                    {PLAYBACK_RATES.map((r) => (
                      <button
                        key={r}
                        onClick={() => handleRateChange(r)}
                        className={`block w-full px-3 py-1.5 text-sm text-left hover:bg-white/10 transition-colors ${
                          rate === r ? 'text-amber-400' : 'text-white/80'
                        }`}
                      >
                        {r === 1 ? '正常' : `${r}x`}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 全屏 */}
            <button
              onClick={() => void toggleFullscreen()}
              className="hover:text-amber-400 transition-colors"
              title={isFullscreen || landscapeMode ? '退出全屏' : '全屏'}
              aria-label={isFullscreen || landscapeMode ? '退出全屏' : '全屏'}
            >
              <i className={`fa-solid ${isFullscreen || landscapeMode ? 'fa-compress' : 'fa-expand'}`}></i>
            </button>
          </div>
        </div>

        {landscapeMode ? (
          <button
            type="button"
            className="movie-player-exit-landscape"
            onClick={() => void toggleFullscreen()}
          >
            退出横屏
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ============ 主组件 ============
/** 影视资源站的版本历史（越靠前越新） */
const MOVIE_RELEASES: Release[] = [
  {
    version: 'V4.0',
    date: '2026-12-26',
    latest: true,
    items: [
      '手机版按 App 重排：底坞五页签（首页 / 分类 / 搜索 / 历史 / 设置），筛选与设置改用底部面板。',
      '手机搜索新增最近搜索与正在热更，翻页自动续接；回到首页时自动收成迷你播放条，继续播放。',
      '手机看片新增全屏引导与横屏兜底，提醒条自动避开底坞和迷你播放条。',
      '电脑端保留深色玻璃布局与播放体验，采集站测速与续播口径不变。',
    ],
  },
  {
    version: 'V3.0',
    date: '2026-12-04',
    items: [
      '整站换成深色玻璃风格，免责声明、设置弹窗同步更新。',
      '修复播放一直转圈：服务端解析播放页，自动取出真实视频流。',
      '采集站复测，移除失效节点；设置里可看实时延迟、片库量与广告标记。',
      '新增本地观看历史，记录集数与时长，点一下接着播。',
      '新增筛选排序；播放器提速，切换画质不再掐断。',
    ],
  },
  {
    version: 'V2.0',
    date: '2026-11-13',
    items: ['优化了影片播放', '优化了界面排版'],
  },
  { version: 'V1.0', date: '2026-07-22', items: ['网站上线了'] },
];

export default function MoviePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState<number>(0);
  const [movies, setMovies] = useState<VodItem[]>([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [loading, setLoading] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchInput, setSearchInput] = useState('');
  // 影片筛选（对当前页数据前端处理）
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [yearFilter, setYearFilter] = useState<YearFilter>('all');

  // 播放弹窗
  const [detail, setDetail] = useState<VodDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [currentEpisode, setCurrentEpisode] = useState(0);
  const [currentLineId, setCurrentLineId] = useState<string>(PLAY_LINES[0].id); // 当前播放线路

  // 极简模式：只保留播放器、换源、选集，不显示影片介绍与免责声明
  const [minimalMode, setMinimalMode] = useState(false);

  // 线路延迟：key = PLAY_LINES 的 id
  const [lineLatency, setLineLatency] = useState<Record<string, LineLatency>>({});
  const [latencyLoading, setLatencyLoading] = useState(false);

  // collector 线路（其他采集站）的播放数据：切到某采集站线路时现搜现取
  const [lineEpisodes, setLineEpisodes] = useState<Record<string, Episode[]>>({});
  const [lineLoading, setLineLoading] = useState(false);
  const [lineError, setLineError] = useState('');

  // 设置弹窗
  const [showSettings, setShowSettings] = useState(false);
  const [collectorInput, setCollectorInput] = useState('');
  // 设置弹窗：每个采集站预设节点的实时延迟
  const [presetLatency, setPresetLatency] = useState<Record<string, LineLatency>>({});
  const [presetLoading, setPresetLoading] = useState(false);
  const [showUpdateLog, setShowUpdateLog] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<WatchHistory[]>([]);
  const historyTargetRef = useRef<{ vodId: number; epIndex: number; seconds: number } | null>(null);
  const [initialPlayTime, setInitialPlayTime] = useState(0);

  // 免责声明弹窗（每个会话首次进入显示一次）
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [readToEnd, setReadToEnd] = useState(false);   // 是否滚到条款底部
  const [agreed, setAgreed] = useState(false);         // 是否勾选同意

  // ============ 手机版（App 的排法）：底坞的五个页签、底部面板、迷你播放条。电脑上这些都不出来 ============
  const phone = useIsPhone();
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('home');
  /** 播放页开着，还是缩成了迷你播放条（视频不卸载，接着放）。电脑上一直是开着 */
  const [detailOpen, setDetailOpen] = useState(true);
  const [miniPlaying, setMiniPlaying] = useState(false);
  /** 现在开着哪一块底部面板 */
  const [sheet, setSheet] = useState<'none' | 'sort' | 'type' | 'year' | 'episodes' | 'lines'>('none');
  const [showFsPrompt, setShowFsPrompt] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [hotKeywords, setHotKeywords] = useState<string[]>([]);
  /** 手机上「加载更多」：列表还在，底下那个按钮自己转圈（不算整页的 loading） */
  const [loadingMore, setLoadingMore] = useState(false);
  const playerApiRef = useRef<PlayerApi | null>(null);
  const phoneSearchRef = useRef<HTMLInputElement | null>(null);
  const fullscreen = useIsFullscreen();

  // ============ 极简模式 & 线路测速 ============
  const toggleMinimalMode = () => {
    setMinimalMode((prev) => {
      const next = !prev;
      try { localStorage.setItem(MINIMAL_MODE_KEY, next ? '1' : '0'); } catch { /* 隐私模式忽略 */ }
      return next;
    });
  };

  const measureLines = useCallback(async (force = false) => {
    if (!force && latencyCache && Date.now() - latencyCache.at < LATENCY_TTL) {
      setLineLatency(latencyCache.data);
      return;
    }
    setLatencyLoading(true);
    const pairs = await mapWithConcurrency(PLAY_LINES, 3, pingLine);
    const data = Object.fromEntries(pairs) as Record<string, LineLatency>;
    latencyCache = { at: Date.now(), data };
    setLineLatency(data);
    setLatencyLoading(false);
  }, []);

  // 切换线路时重测「当前源」，保证显示的是刚切过去那条线路的实时延迟
  const measureOne = useCallback(async (lineId: string) => {
    const line = PLAY_LINES.find((l) => l.id === lineId);
    if (!line) return;
    const [id, result] = await pingLine(line);
    setLineLatency((prev) => {
      const next = { ...prev, [id]: result };
      latencyCache = { at: Date.now(), data: next };
      return next;
    });
  }, []);

  // ============ 数据请求 ============
  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch(`/api/movie?collector=${encodeURIComponent(getCollectorUrl())}&ac=list`);
      const data = await res.json();
      if (data.class && Array.isArray(data.class)) {
        // 只做违法内容过滤；隐藏分类（密码入口）已整体下线，合法分类直接展示
        const normal: Category[] = data.class.filter((c: Category) => !isBlocked(c.type_name));
        setCategories(normal);
        // 全部采集站统一默认「首页推荐」（activeCategory=0），不再自动跳到电影分类
        setActiveCategory(0);
      }
    } catch (err) {
      console.error('获取分类失败:', err);
      toast.error('获取分类失败，请检查采集站地址');
    }
  }, []);

  /** 上一次拉的是哪一份清单（分类 + 关键词）。手机上同一份清单往后翻页是接着往后加，换了清单就从头来 */
  const listKeyRef = useRef('');
  const fetchMovies = useCallback(async () => {
    const listKey = `${activeCategory}|${searchKeyword}`;
    const append = phoneRef.current && page > 1 && listKeyRef.current === listKey;
    listKeyRef.current = listKey;
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('collector', getCollectorUrl());
      params.set('ac', 'detail');
      params.set('pg', String(page));
      if (searchKeyword) {
        params.set('wd', searchKeyword);
      } else if (activeCategory > 0) {
        params.set('t', String(activeCategory));
      }

      const res = await fetch(`/api/movie?${params.toString()}`);
      const data = await res.json();

      if (data.list && Array.isArray(data.list)) {
        // 只过滤明确违法的内容；隐藏内容已下线，不再按解锁状态做区分
        const cleanMovies: VodItem[] = data.list.filter(
          (v: VodItem) => !isBlocked(v.vod_class ?? '') && !isBlocked(v.vod_name),
        );
        setMovies((prev) => {
          if (!append) return cleanMovies;
          // 同一部在两页里都出现的话只留前一个
          const seen = new Set(prev.map((v) => v.vod_id));
          return [...prev, ...cleanMovies.filter((v) => !seen.has(v.vod_id))];
        });
        setPageCount(data.pagecount || 1);
        // 手机搜索页上的「正在热更」：首页推荐最前面的几部
        if (page === 1 && activeCategory === 0 && !searchKeyword) {
          setHotKeywords(cleanMovies.slice(0, 10).map((v) => cleanTitle(v.vod_name)));
        }
      } else {
        if (!append) setMovies([]);
        setPageCount(1);
      }
    } catch (err) {
      console.error('获取影片失败:', err);
      toast.error('获取影片失败');
      if (!append) setMovies([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [page, activeCategory, searchKeyword]);

  /** 写入/更新本地历史（最深 50 条） */
  const saveHistory = useCallback((patch: Partial<WatchHistory> & { vodId: number; name: string }) => {
    setHistory((prev) => {
      const list = [...prev];
      const idx = list.findIndex((h) => h.vodId === patch.vodId);
      const base: WatchHistory = idx >= 0 ? list[idx] : {
        vodId: patch.vodId, name: patch.name, pic: '', epIndex: 0, epName: '', seconds: 0, updatedAt: 0,
      };
      const next: WatchHistory = { ...base, ...patch, updatedAt: Date.now() };
      if (idx >= 0) list[idx] = next; else list.unshift(next);
      const trimmed = list.slice(0, 50);
      writeHistory(trimmed);
      return trimmed;
    });
  }, []);

  const fetchDetail = useCallback(async (vodId: number) => {
    setDetailLoading(true);
    setDetail(null);
    setDetailOpen(true);
    setCurrentEpisode(0);
    setInitialPlayTime(0);
    setCurrentLineId(PLAY_LINES[0].id);
    // 清空 collector 线路缓存（新影片需要重新搜）
    setLineEpisodes({});
    setLineError('');
    setLineLoading(false);
    try {
      const params = new URLSearchParams();
      params.set('collector', getCollectorUrl());
      params.set('ac', 'detail');
      params.set('ids', String(vodId));
      const res = await fetch(`/api/movie?${params.toString()}`);
      const data = await res.json();
      if (data.list && data.list.length > 0) {
        const item = data.list[0];
        setDetail(item);
        saveHistory({ vodId: item.vod_id, name: item.vod_name, pic: item.vod_pic || '' });
      } else {
        toast.error('未找到影片详情');
      }
    } catch (err) {
      console.error('获取详情失败:', err);
      toast.error('获取详情失败');
    } finally {
      setDetailLoading(false);
    }
  }, [saveHistory]);

  // ============ 初始化 ============
  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  /** 弹窗打开时锁住页面滚动，避免内层滚到底后带动外部（滚动穿透）。
   *  手机上缩成迷你播放条的时候不算打开：还要接着逛 */
  useEffect(() => {
    const anyDialog = (Boolean(detail) && detailOpen) || showSettings || showDisclaimer || showUpdateLog || showHistory;
    if (!anyDialog || typeof document === 'undefined') return;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevPos = body.style.position;
    const scrollY = window.scrollY;
    body.style.overflow = 'hidden';
    // iOS Safari 需要 position:fixed 才真正锁住；同时抵消位移避免跳顶
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    return () => {
      body.style.overflow = prevOverflow;
      body.style.position = prevPos;
      body.style.top = '';
      body.style.left = '';
      body.style.right = '';
      window.scrollTo(0, scrollY);
    };
  }, [detail, detailOpen, showSettings, showDisclaimer, showUpdateLog, showHistory]);

  // 极简模式偏好：只在客户端读取，避免 SSR / hydration 文本不一致
  useEffect(() => {
    try {
      setMinimalMode(localStorage.getItem(MINIMAL_MODE_KEY) === '1');
      setHistory(readHistory());
      const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
      const words: unknown = raw ? JSON.parse(raw) : [];
      setSearchHistory(Array.isArray(words) ? words.filter((k): k is string => typeof k === 'string').slice(0, 10) : []);
    } catch { /* 隐私模式忽略 */ }
  }, []);

  /** 测所有预设采集站延迟（设置弹窗用，不缓存，每次都真实请求） */
  const measurePresets = useCallback(async () => {
    if (typeof window === 'undefined') return;
    setPresetLoading(true);
    const pairs = await mapWithConcurrency(COLLECTOR_PRESETS, 3, async (p) => {
      try {
        const res = await fetch(`/api/movie/ping?collector=${encodeURIComponent(p.url)}`, { cache: 'no-store' });
        const data = await res.json();
        return [p.url, { ms: Number(data.ms) || 0, ok: Boolean(data.ok), error: data.error } as LineLatency];
      } catch {
        return [p.url, { ms: 0, ok: false } as LineLatency];
      }
    });
    setPresetLatency(Object.fromEntries(pairs));
    setPresetLoading(false);
  }, []);

  // 打开设置时自动测一次所有节点
  useEffect(() => {
    if (showSettings) void measurePresets();
  }, [showSettings, measurePresets]);

  // 每次打开影片弹窗，自动测一遍全部播放线路的延迟（5 分钟内有缓存则直接复用）
  useEffect(() => {
    if (detail) void measureLines();
  }, [detail?.vod_id, measureLines]);

  // 进入影视站弹出免责声明：同意过一次就记住（localStorage），不再每次弹
  useEffect(() => {
    const KEY = 'movie_disclaimer_agreed';
    if (typeof window === 'undefined') return;
    if (!localStorage.getItem(KEY)) {
      setShowDisclaimer(true);
      setReadToEnd(false);
      setAgreed(false);
    }
  }, []);

  // 手机上提醒条放在底坞上方；迷你播放条出来的时候再往上挪；播放页整屏盖住了底坞，提醒条直接贴在底下。
  // 高度写在 <html> 的变量上，全站的提醒条（SiteToaster）会读
  const miniPlayer = phone && Boolean(detail) && !detailOpen;
  const playPageOpen = phone && Boolean(detail) && detailOpen;
  useEffect(() => {
    if (!phone) return;
    const root = document.documentElement;
    root.style.setProperty('--lyjy-toast-bottom', miniPlayer
      ? 'calc(184px + env(safe-area-inset-bottom, 0px))'
      : playPageOpen
        ? 'calc(16px + env(safe-area-inset-bottom, 0px))'
        : 'calc(80px + env(safe-area-inset-bottom, 0px))');
    return () => {
      root.style.removeProperty('--lyjy-toast-bottom');
    };
  }, [phone, miniPlayer, playPageOpen]);

  // 手机上，进页面问一句要不要全屏（全屏看更舒服）。免责声明还开着的话等它同意了再问；点过「暂不用」一个星期之内不再问
  useEffect(() => {
    if (!phone || showDisclaimer || !fullscreenSupported() || fsPromptSilenced()) return;
    const timer = window.setTimeout(() => setShowFsPrompt(true), 900);
    return () => window.clearTimeout(timer);
  }, [phone, showDisclaimer]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  // ============ 派生数据：解析播放源 ============
  // 采集站返回的 vod_play_from / vod_play_url 按 $$$ 分隔多个源。
  // removed：量子/LZM3U8 专属线路已下线，这里只取第一个有内容的源作为兜底。
  const parseEpisodes = (d: any): Episode[] => {
    if (!d) return [];
    const playUrlArr: string[] = String(d.vod_play_url || '').split('$$$');
    const validIdx = playUrlArr.findIndex((u) => u && u.includes('$'));
    if (validIdx === -1 || !playUrlArr[validIdx]) return [];
    return playUrlArr[validIdx].split('#').map((item) => {
      const [name, url] = item.split('$');
      return { name: name || '', url: url || '' };
    });
  };

  const rawEpisodes: Episode[] = parseEpisodes(detail);

  // 当前线路
  const currentLine = PLAY_LINES.find((l) => l.id === currentLineId) || PLAY_LINES[0];

  // collector 线路用各自采集站搜出的集数，hls/iframe 线路用当前采集站的 rawEpisodes
  const currentEpisodes: Episode[] =
    currentLine.type === 'collector' ? lineEpisodes[currentLine.id] || [] : rawEpisodes;
  const currentEp = currentEpisodes[currentEpisode];

  // 当前播放地址：hls 与 collector 线路都是直接播 m3u8
  const currentPlayUrl = currentEp?.url || '';

  // collector 线路：切到该线路时，用影片名去对应采集站现搜，取 m3u8 播放地址
  useEffect(() => {
    if (currentLine.type !== 'collector' || !detail) {
      setLineError('');
      return;
    }
    // 已缓存则不重复请求
    if (lineEpisodes[currentLine.id]) {
      setLineError('');
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLineLoading(true);
      setLineError('');
      try {
        // 第一步：用影片名搜索，拿到 vod_id
        const searchParams = new URLSearchParams();
        searchParams.set('collector', currentLine.collectorUrl!);
        searchParams.set('wd', detail.vod_name);
        const searchRes = await fetch(`/api/movie?${searchParams.toString()}`);
        const searchData = await searchRes.json();
        if (cancelled) return;
        const searchList = searchData.list || [];
        if (searchList.length === 0) {
          setLineEpisodes((prev) => ({ ...prev, [currentLine.id]: [] }));
          setLineError('该采集站未找到此影片');
          return;
        }
        const vodId = searchList[0].vod_id;
        // 第二步：用 vod_id 查详情，拿到播放地址（wd 搜索不返回 vod_play_url，必须 ac=detail）
        const detailParams = new URLSearchParams();
        detailParams.set('collector', currentLine.collectorUrl!);
        detailParams.set('ac', 'detail');
        detailParams.set('ids', String(vodId));
        const detailRes = await fetch(`/api/movie?${detailParams.toString()}`);
        const detailData = await detailRes.json();
        if (cancelled) return;
        const detailList = detailData.list || [];
        if (detailList.length === 0) {
          setLineEpisodes((prev) => ({ ...prev, [currentLine.id]: [] }));
          setLineError('该站有影片但无可播放源');
          return;
        }
        const eps = parseEpisodes(detailList[0]);
        setLineEpisodes((prev) => ({ ...prev, [currentLine.id]: eps }));
        // 从历史进入：自动跳到当时看到的那一集
        const target = historyTargetRef.current;
        if (target && target.vodId === detail.vod_id && target.epIndex < eps.length) {
          setCurrentEpisode(target.epIndex);
          setInitialPlayTime(target.seconds);
          historyTargetRef.current = null;
        }
        if (eps.length === 0) setLineError('该站有影片但无可播放源');
      } catch (err) {
        if (!cancelled) setLineError('该采集站请求失败');
      } finally {
        if (!cancelled) setLineLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [currentLine.id, currentLine.type, detail]);

  // 切线路时重置集数到第0集（不同线路集数划分不同）
  useEffect(() => {
    setCurrentEpisode(0);
  }, [currentLineId]);

  // ============ 交互 ============
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(searchInput);
  };

  /** 搜一个词（搜索框、手机上的最近搜索和正在热更都走这里） */
  const runSearch = (keyword: string) => {
    const word = keyword.trim();
    if (!word && phoneRef.current) return;
    setSearchInput(word);
    setSearchKeyword(word);
    setActiveCategory(0);
    setPage(1);
    if (word) {
      // 手机搜索页上的「最近搜索」：只存在本机
      const next = [word, ...searchHistory.filter((k) => k !== word)].slice(0, 10);
      setSearchHistory(next);
      writeSearchHistory(next);
    }
    phoneSearchRef.current?.blur();
    if (phoneRef.current) window.scrollTo({ top: 0 });
  };

  const handleCategoryClick = (catId: number) => {
    setSearchKeyword('');
    setSearchInput('');
    setActiveCategory(catId);
    setPage(1);
    if (phoneRef.current) window.scrollTo({ top: 0 });
  };

  const handleMovieClick = (vodId: number) => {
    fetchDetail(vodId);
  };

  const handleCloseDetail = () => {
    // 手机上视频正在放：播放页缩成迷你播放条，接着放（想停就点那条右边的 ×）
    if (phoneRef.current && currentPlayUrl) {
      setSheet('none');
      setDetailOpen(false);
      return;
    }
    handleStopDetail();
  };

  /** 真的关掉：视频卸载，播放相关的东西都归位 */
  const handleStopDetail = () => {
    setDetail(null);
    setCurrentEpisode(0);
    setInitialPlayTime(0);
    setCurrentLineId(PLAY_LINES[0].id);
    setLineEpisodes({});
    setLineError('');
    setLineLoading(false);
    setSheet('none');
  };

  const handleSwitchLine = (lineId: string) => {
    setCurrentLineId(lineId);
    setInitialPlayTime(0);
    setSheet('none');
    // 切过去之后立刻重测这条线路，当前源延迟总是新鲜的
    void measureOne(lineId);
    toast.success(`已切换到 ${PLAY_LINES.find((l) => l.id === lineId)?.name}`);
  };

  const handleEpisodeClick = (idx: number) => {
    setCurrentEpisode(idx);
    setInitialPlayTime(0);
    setSheet('none');
  };

  const handlePrevEpisode = () => {
    if (currentEpisode > 0) {
      setCurrentEpisode(currentEpisode - 1);
      setInitialPlayTime(0);
    }
  };

  const handleNextEpisode = () => {
    if (currentEpisode < currentEpisodes.length - 1) {
      setCurrentEpisode(currentEpisode + 1);
      setInitialPlayTime(0);
    }
  };

  const handleSaveCollector = () => {
    const url = collectorInput.trim();
    if (!url) {
      toast.error('请输入采集站地址');
      return;
    }
    setCollectorUrl(url);
    setShowSettings(false);
    toast.success('采集站已更新，正在刷新数据');
    setCategories([]);
    setMovies([]);
    setPage(1);
    setSearchKeyword('');
    setSearchInput('');
    setActiveCategory(0);
    setTimeout(() => {
      fetchCategories();
      fetchMovies();
    }, 300);
  };

  // 筛选 + 排序：对当前页数据生效，不改变分页请求
  const filteredMovies = useMemo(() => {
    const list = movies.filter((v) => matchType(v, typeFilter) && matchYear(v, yearFilter));
    if (sortKey === 'score') {
      list.sort((a, b) => (parseFloat(String(b.vod_score ?? 0)) || 0) - (parseFloat(String(a.vod_score ?? 0)) || 0));
    } else if (sortKey === 'year') {
      list.sort((a, b) => String(b.vod_year ?? '').localeCompare(String(a.vod_year ?? '')));
    } else if (sortKey === 'name') {
      list.sort((a, b) => a.vod_name.localeCompare(b.vod_name, 'zh-CN'));
    }
    return list;
  }, [movies, sortKey, typeFilter, yearFilter]);

  // ============ 渲染 ============
  const anyFilter = sortKey !== 'default' || typeFilter !== 'all' || yearFilter !== 'all';
  const resetFilter = () => { setSortKey('default'); setTypeFilter('all'); setYearFilter('all'); };
  const closeSheet = () => setSheet('none');
  const clearSearch = () => { setSearchKeyword(''); setSearchInput(''); setPage(1); };
  const clearAllHistory = () => { setHistory([]); writeHistory([]); toast.success('已清空观看历史'); };
  const dismissFsPrompt = () => { silenceFsPrompt(); setShowFsPrompt(false); };
  const openFullscreen = () => {
    setShowFsPrompt(false);
    void enterFullscreen().then((ok) => {
      if (!ok) toast.error('没能全屏，可以在浏览器的菜单里手动点「全屏」');
    });
  };
  /** 空状态里的「搜索影片」：电脑上把光标放进搜索框，手机上去搜索页 */
  const focusSearchInput = () => {
    if (phoneRef.current) selectPhoneTab('search');
    else document.querySelector<HTMLInputElement>('input[placeholder="搜索电影、电视剧..."]')?.focus();
  };
  const currentPreset = COLLECTOR_PRESETS.find((p) => p.url === getCollectorUrl());
  const currentLatency = lineLatency[currentLineId];

  /** 手机上点底坞的页签 */
  const selectPhoneTab = (tab: PhoneTab) => {
    // 首页、分类只看片库：要是正带着搜索结果，先把搜索清掉
    if ((tab === 'home' || tab === 'category') && searchKeyword) clearSearch();
    // 再点一次当前页签：回到顶上
    window.scrollTo({ top: 0, behavior: tab === phoneTab ? 'smooth' : 'auto' });
    setPhoneTab(tab);
    if (tab === 'search') window.setTimeout(() => phoneSearchRef.current?.focus(), 80);
  };

  /** 分类页里点一个分类：回到首页看这个分类的片 */
  const pickCategory = (catId: number) => {
    handleCategoryClick(catId);
    setPhoneTab('home');
  };

  /** 从观看历史接着看 */
  const playFromHistory = (h: WatchHistory) => {
    historyTargetRef.current = { vodId: h.vodId, epIndex: h.epIndex, seconds: h.seconds };
    void fetchDetail(h.vodId);
  };

  /** 播放进度写进本地观看历史 */
  const reportProgress = (seconds: number) => {
    if (detail) saveHistory({
      vodId: detail.vod_id, name: detail.vod_name, pic: detail.vod_pic || '',
      epIndex: currentEpisode, epName: currentEpisodes[currentEpisode]?.name || '',
      seconds,
    });
  };

  /** 迷你播放条上那一行小字：第几集 · 哪条线路 · 放着还是停了 */
  const miniSub = [currentEpisodes[currentEpisode]?.name, currentLine.name, miniPlaying ? '' : '已暂停'].filter(Boolean).join(' · ');

  /** 影片清单：加载中 / 空状态 / 网格 + 翻页。电脑上、手机首页和搜索页用的都是这一份（翻页那块手机上换成「加载更多」） */
  const listBlock = (
    <>
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-10 h-10 border-2 border-white/30 border-t-amber-500 rounded-full animate-spin"></div>
          <p className="text-white/60 text-sm">加载中...</p>
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="movie-empty mx-auto max-w-xl rounded-2xl px-6 py-12 text-center">
          <div className="movie-empty-icon mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
            <i className={`fa-solid ${searchKeyword ? 'fa-magnifying-glass' : activeCategory > 0 ? 'fa-folder-open' : 'fa-satellite-dish'} text-xl`} />
          </div>
          {searchKeyword ? (
            <>
              <p className="text-base font-semibold text-slate-200">没有搜到「{searchKeyword}」</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                这个采集站可能没有这部影片，换个关键词，或到设置里换一个采集站再搜。
              </p>
              <button onClick={() => { setSearchKeyword(''); setSearchInput(''); }} className="movie-empty-cta mt-5 rounded-lg px-4 py-2 text-sm">
                清除搜索，回到首页推荐
              </button>
            </>
          ) : activeCategory > 0 ? (
            <>
              <p className="text-base font-semibold text-slate-200">这个分类暂时没有内容</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                <strong className="text-slate-300">多半是这个分类本身没东西，不是采集站不能用。</strong>
                同一个站的其他分类或搜索通常还有片——试试切换分类，或直接搜索片名。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button onClick={() => setActiveCategory(0)} className="movie-empty-cta rounded-lg px-4 py-2 text-sm">
                  回到首页推荐
                </button>
                <button onClick={focusSearchInput} className="movie-empty-ghost rounded-lg px-4 py-2 text-sm">
                  搜索影片
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-base font-semibold text-slate-200">这个采集站暂时没有返回内容</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                可能是站点临时维护或接口受限，并不代表本站不可用。可以先在设置里看每个节点的实时延迟，挑一个能用的站。
              </p>
              <button onClick={() => setShowSettings(true)} className="movie-empty-cta mt-5 rounded-lg px-4 py-2 text-sm">
                打开设置，换个采集站
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="movie-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filteredMovies.map((movie, idx) => (
              <motion.div
                key={movie.vod_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.5) }}
                whileHover={{ y: -6, scale: 1.02 }}
                onClick={() => handleMovieClick(movie.vod_id)}
                className="movie-card cursor-pointer group"
              >
                <div className="movie-card-cover aspect-[2/3] rounded-xl overflow-hidden bg-white/5 border border-white/10 group-hover:border-amber-500/50 transition-all duration-300 relative">
                  {movie.vod_pic ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={movie.vod_pic}
                      alt={movie.vod_name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <i className="fa-solid fa-image text-3xl text-white/20"></i>
                    </div>
                  )}
                  <div className="movie-card-play absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-center pb-4">
                    <div className="movie-card-play-dot w-12 h-12 bg-amber-500/90 rounded-full flex items-center justify-center">
                      <i className="fa-solid fa-play text-white text-lg ml-1"></i>
                    </div>
                  </div>
                  {movie.vod_remarks && (
                    <div className="movie-card-note absolute top-2 right-2 px-2 py-0.5 bg-black/70 backdrop-blur-sm rounded text-xs text-amber-400">
                      {movie.vod_remarks}
                    </div>
                  )}
                </div>
                <div className="mt-2 px-1">
                  <h3 className="text-sm font-medium text-white/90 truncate group-hover:text-amber-400 transition-colors">
                    {movie.vod_name}
                  </h3>
                  {movie.vod_year && (
                    <p className="text-xs text-white/40 mt-0.5">{movie.vod_year}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
          {phone ? (
            pageCount > 1 && page < pageCount ? (
              <button type="button" className="mv-loadmore" disabled={loadingMore} onClick={() => setPage(page + 1)}>
                {loadingMore ? (
                  <><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> 正在加载…</>
                ) : (
                  <>加载更多<span className="mv-loadmore-n">第 {page} / {pageCount} 页</span></>
                )}
              </button>
            ) : (
              <p className="mv-listend">已经到底啦</p>
            )
          ) : (
            <>
          {/* 分页 */}
          {pageCount > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg text-white/80 text-sm transition-all"
              >
                <i className="fa-solid fa-chevron-left mr-1"></i> 上一页
              </button>
              <span className="px-4 py-2 text-white/60 text-sm">
                {page} / {pageCount}
              </span>
              <button
                onClick={() => setPage(Math.min(pageCount, page + 1))}
                disabled={page >= pageCount}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg text-white/80 text-sm transition-all"
              >
                下一页 <i className="fa-solid fa-chevron-right ml-1"></i>
              </button>
            </div>
          )}
            </>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="movie-site relative min-h-screen overflow-hidden">
      <div className="movie-site-bg" aria-hidden="true" />
      <Background />
      <div className="relative z-10 container mx-auto px-4 py-8 max-w-7xl">
        {phone ? (
          <>
            {/* 标题栏：名字和返回。搜索、历史、设置都搬到底下的页签里了 */}
            <header className="mv-topbar">
              <h1 className="mv-brand"><i className="fa-solid fa-film" aria-hidden="true" />LYJY 影视</h1>
              <Link href="/" className="mv-back" aria-label="返回首页">
                <i className="fa-solid fa-arrow-left" aria-hidden="true" />返回
              </Link>
            </header>

            {/* 首页：搜索条（点一下去搜索页）、分类横滑、筛选、三列海报 */}
            {phoneTab === 'home' ? (
              <>
                <button type="button" className="mv-searchbar" onClick={() => selectPhoneTab('search')}>
                  <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                  <span>搜索电影、电视剧…</span>
                </button>
                <div className="movie-categories mv-cats">
                  <button
                    onClick={() => handleCategoryClick(0)}
                    className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all ${
                      activeCategory === 0 && !searchKeyword
                        ? 'bg-amber-500 text-white'
                        : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    首页推荐
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.type_id}
                      onClick={() => handleCategoryClick(cat.type_id)}
                      className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all ${
                        activeCategory === cat.type_id && !searchKeyword
                          ? 'bg-amber-500 text-white'
                          : 'bg-white/10 text-white/70 hover:bg-white/20'
                      }`}
                    >
                      {cat.type_name}
                    </button>
                  ))}
                </div>
                {!loading && movies.length > 0 ? (
                  <div className="mv-filterbar" role="group" aria-label="筛选">
                    <button type="button" className="mv-chip" data-on={sortKey !== 'default'} onClick={() => setSheet('sort')}>
                      {SORT_LABELS[sortKey]}<i className="fa-solid fa-chevron-down" aria-hidden="true" />
                    </button>
                    <button type="button" className="mv-chip" data-on={typeFilter !== 'all'} onClick={() => setSheet('type')}>
                      {TYPE_LABELS[typeFilter]}<i className="fa-solid fa-chevron-down" aria-hidden="true" />
                    </button>
                    <button type="button" className="mv-chip" data-on={yearFilter !== 'all'} onClick={() => setSheet('year')}>
                      {YEAR_LABELS[yearFilter]}<i className="fa-solid fa-chevron-down" aria-hidden="true" />
                    </button>
                    {anyFilter ? (
                      <button type="button" className="mv-chip mv-chip--reset" onClick={resetFilter}>
                        <i className="fa-solid fa-rotate-left" aria-hidden="true" />重置
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {searchKeyword ? (
                  <div className="mv-status">
                    <span>「{searchKeyword}」的结果</span>
                    <button type="button" className="mv-linkbtn" onClick={clearSearch}>清除搜索</button>
                  </div>
                ) : null}
                {listBlock}
              </>
            ) : null}

            {/* 分类：所有分类一屏铺开，点一个回首页看片 */}
            {phoneTab === 'category' ? (
              <section className="mv-page">
                <div className="mv-pagehead">
                  <h2 className="mv-h2">分类</h2>
                  <span className="mv-pagenote">{categories.length ? `${categories.length} 个分类` : ''}</span>
                </div>
                <div className="mv-catgrid">
                  <button type="button" className="mv-catcard" data-on={activeCategory === 0} onClick={() => pickCategory(0)}>
                    首页推荐
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.type_id}
                      type="button"
                      className="mv-catcard"
                      data-on={activeCategory === cat.type_id}
                      onClick={() => pickCategory(cat.type_id)}
                    >
                      {cat.type_name}
                    </button>
                  ))}
                </div>
                {categories.length === 0 ? (
                  <p className="mv-hint">
                    分类没加载出来，可能是这个采集站暂时连不上。
                    <button
                      type="button"
                      className="mv-linkbtn"
                      onClick={() => { setCollectorInput(getCollectorUrl()); setShowSettings(true); }}
                    >
                      换个采集站
                    </button>
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* 搜索：输入框在顶上吸住，下面是最近搜索、正在热更；搜了以后是结果 */}
            {phoneTab === 'search' ? (
              <section className="mv-page">
                <form onSubmit={handleSearch} className="mv-searchform" role="search">
                  <div className="mv-searchfield">
                    <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                    <input
                      ref={phoneSearchRef}
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="搜索电影、电视剧…"
                      enterKeyHint="search"
                      autoCapitalize="off"
                      autoCorrect="off"
                      aria-label="搜索电影、电视剧"
                      className="mv-searchinput"
                    />
                    {searchInput ? (
                      <button
                        type="button"
                        className="mv-searchclear"
                        aria-label="清除"
                        onClick={() => { setSearchInput(''); phoneSearchRef.current?.focus(); }}
                      >
                        <i className="fa-solid fa-circle-xmark" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <button type="submit" className="mv-searchgo">搜索</button>
                </form>
                {searchKeyword ? (
                  <>
                    <div className="mv-status">
                      <span>「{searchKeyword}」的结果</span>
                      <button type="button" className="mv-linkbtn" onClick={clearSearch}>清除搜索</button>
                    </div>
                    {listBlock}
                  </>
                ) : (
                  <div className="mv-suggest">
                    {searchHistory.length > 0 ? (
                      <section className="mv-suggest-sec">
                        <h3 className="mv-h3">
                          最近搜索
                          <button
                            type="button"
                            className="mv-linkbtn"
                            onClick={() => { setSearchHistory([]); writeSearchHistory([]); }}
                          >
                            清空
                          </button>
                        </h3>
                        <div className="mv-tags">
                          {searchHistory.map((k) => (
                            <button key={k} type="button" className="mv-tag" onClick={() => runSearch(k)}>{k}</button>
                          ))}
                        </div>
                      </section>
                    ) : null}
                    <section className="mv-suggest-sec">
                      <h3 className="mv-h3">正在热更</h3>
                      {hotKeywords.length ? (
                        <div className="mv-tags">
                          {hotKeywords.map((k) => (
                            <button key={k} type="button" className="mv-tag" onClick={() => runSearch(k)}>{k}</button>
                          ))}
                        </div>
                      ) : (
                        <p className="mv-hint">片库还没加载出来，稍等一下再回来看看。</p>
                      )}
                    </section>
                  </div>
                )}
              </section>
            ) : null}

            {/* 历史：看过的影片、放到第几集，点一下接着播。只存在这台设备 */}
            {phoneTab === 'history' ? (
              <section className="mv-page mv-history">
                <div className="mv-pagehead">
                  <h2 className="mv-h2">观看历史</h2>
                  <span className="mv-pagenote">只存在这台设备</span>
                </div>
                {history.length === 0 ? (
                  <div className="movie-empty mv-empty-s rounded-2xl px-6 py-12 text-center">
                    <div className="movie-empty-icon mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
                      <i className="fa-solid fa-clock-rotate-left text-xl" />
                    </div>
                    <p className="text-base font-semibold text-slate-200">还没有观看记录</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      打开一部影片后会自动记下放到第几集、第几分钟，下次点一下接着播。
                    </p>
                    <button type="button" onClick={() => selectPhoneTab('home')} className="movie-empty-cta mt-5 rounded-lg px-4 py-2 text-sm">
                      去找一部看看
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="mv-hislist">
                      <div className="space-y-2 pb-4">
                        {history.map((h) => (
                          <div key={h.vodId} className="his-row flex items-center gap-3 rounded-xl px-3 py-2.5">
                            {h.pic ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={h.pic} alt="" className="h-14 w-10 flex-shrink-0 rounded-md object-cover" />
                            ) : (
                              <div className="flex h-14 w-10 flex-shrink-0 items-center justify-center rounded-md bg-white/5"><i className="fa-solid fa-film text-slate-600" /></div>
                            )}
                            <button className="min-w-0 flex-1 text-left" onClick={() => { historyTargetRef.current = { vodId: h.vodId, epIndex: h.epIndex, seconds: h.seconds }; fetchDetail(h.vodId); setShowHistory(false); }}>
                              <p className="truncate text-sm font-medium text-slate-100">{h.name}</p>
                              <p className="mt-1 text-[11px] text-slate-400">
                                {h.epName ? `看到 ${h.epName}` : '尚未选择剧集'} · 播放到 {fmtSeconds(h.seconds)}
                              </p>
                              <p className="mt-0.5 text-[10px] text-slate-500">{new Date(h.updatedAt).toLocaleString('zh-CN')}</p>
                            </button>
                            <button
                              onClick={() => {
                                const next = history.filter((x) => x.vodId !== h.vodId);
                                setHistory(next); writeHistory(next);
                              }}
                              className="his-del flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg"
                              aria-label="删除这条记录"
                            >
                              <i className="fa-solid fa-trash text-xs" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <button type="button" className="mv-dangerbtn" onClick={clearAllHistory}>
                      <i className="fa-solid fa-trash-can" aria-hidden="true" />清空全部历史
                    </button>
                  </>
                )}
              </section>
            ) : null}

            {/* 设置：采集站、极简模式、全屏、更新记录、免责声明 */}
            {phoneTab === 'settings' ? (
              <section className="mv-page">
                <div className="mv-pagehead">
                  <h2 className="mv-h2">设置</h2>
                </div>
                <div className="mv-setgroup">
                  <button
                    type="button"
                    className="mv-setrow"
                    onClick={() => { setCollectorInput(getCollectorUrl()); setShowSettings(true); }}
                  >
                    <span className="mv-seticon"><i className="fa-solid fa-satellite-dish" aria-hidden="true" /></span>
                    <span className="mv-setlabel">
                      采集站
                      <small>{currentPreset ? currentPreset.name.replace('（默认）', '') : '自定义地址'}</small>
                    </span>
                    <i className="fa-solid fa-chevron-right mv-setgo" aria-hidden="true" />
                  </button>
                  <button type="button" className="mv-setrow" role="switch" aria-checked={minimalMode} onClick={toggleMinimalMode}>
                    <span className="mv-seticon"><i className="fa-solid fa-compress" aria-hidden="true" /></span>
                    <span className="mv-setlabel">
                      极简模式
                      <small>播放页只留播放器、选集和线路</small>
                    </span>
                    <span className="mv-switch" data-on={minimalMode} aria-hidden="true"><i /></span>
                  </button>
                  {fullscreenSupported() ? (
                    <button
                      type="button"
                      className="mv-setrow"
                      role="switch"
                      aria-checked={fullscreen}
                      onClick={() => void (fullscreen ? exitFullscreen() : enterFullscreen())}
                    >
                      <span className="mv-seticon"><i className="fa-solid fa-expand" aria-hidden="true" /></span>
                      <span className="mv-setlabel">
                        全屏浏览
                        <small>没有地址栏，整块屏幕都是影视</small>
                      </span>
                      <span className="mv-switch" data-on={fullscreen} aria-hidden="true"><i /></span>
                    </button>
                  ) : null}
                  <button type="button" className="mv-setrow" onClick={() => setShowUpdateLog(true)}>
                    <span className="mv-seticon"><i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /></span>
                    <span className="mv-setlabel">
                      更新记录
                      <small>现在是 {MOVIE_RELEASES[0].version}</small>
                    </span>
                    <i className="fa-solid fa-chevron-right mv-setgo" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mv-setrow"
                    onClick={() => { setReadToEnd(false); setAgreed(false); setShowDisclaimer(true); }}
                  >
                    <span className="mv-seticon"><i className="fa-solid fa-shield-halved" aria-hidden="true" /></span>
                    <span className="mv-setlabel">
                      免责声明
                      <small>资源都来自第三方采集站</small>
                    </span>
                    <i className="fa-solid fa-chevron-right mv-setgo" aria-hidden="true" />
                  </button>
                </div>
                <p className="mv-footnote">本站不存储任何视频内容，所有资源来自第三方采集站 · 仅供学习交流</p>
              </section>
            ) : null}
          </>
        ) : (
          <>
            {/* 顶部导航栏 */}
            <div className="movie-topbar flex items-center justify-between mb-6 flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <Link
                  href="/"
                  className="movie-icon-btn w-10 h-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-all duration-300 group"
                  aria-label="返回首页"
                >
                  <i className="fa-solid fa-arrow-left text-white/80 group-hover:text-white"></i>
                </Link>
                <motion.h1
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="movie-title text-3xl md:text-4xl font-bold tracking-tight inline-flex items-center gap-2"
                  style={{
                    backgroundImage: 'linear-gradient(90deg, #7dd3fc, #c4b5fd 55%, #f0abfc)',
                    backgroundSize: '200% 100%',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  <i className="fa-solid fa-film mr-3"></i>
                  LYJY 影视
                </motion.h1>
              </div>

              <div className="movie-topbar-actions flex items-center gap-3 flex-wrap">
                <form onSubmit={handleSearch} className="movie-search relative">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="搜索电影、电视剧..."
                    className="movie-search-input w-64 md:w-80 pl-10 pr-16 py-2.5 bg-white/10 backdrop-blur-md border border-white/20 rounded-xl text-white placeholder-white/40 focus:outline-none focus:border-amber-500/50 focus:bg-white/15 transition-all duration-300"
                  />
                  <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-white/50"></i>
                  <button
                    type="submit"
                    className="movie-search-btn absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 bg-amber-500/80 hover:bg-amber-500 text-white text-sm rounded-lg transition-all"
                  >
                    搜索
                  </button>
                </form>

                <button
                  onClick={() => setShowHistory(true)}
                  className="movie-icon-btn w-10 h-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-all group"
                  aria-label="观看历史"
                  title="观看历史"
                >
                  <i className="fa-solid fa-clock-rotate-left text-white/80 group-hover:text-white"></i>
                </button>
                <button
                  onClick={() => {
                    setCollectorInput(getCollectorUrl());
                    setShowSettings(true);
                  }}
                  className="movie-icon-btn w-10 h-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-all group"
                  aria-label="设置"
                  title="采集站设置"
                >
                  <i className="fa-solid fa-gear text-white/80 group-hover:text-white"></i>
                </button>
              </div>
            </div>
            <div className="movie-categories flex items-center gap-2 mb-6 overflow-x-auto pb-2">
              <button
                onClick={() => handleCategoryClick(0)}
                className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all ${
                  activeCategory === 0 && !searchKeyword
                    ? 'bg-amber-500 text-white'
                    : 'bg-white/10 text-white/70 hover:bg-white/20'
                }`}
              >
                首页推荐
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.type_id}
                  onClick={() => handleCategoryClick(cat.type_id)}
                  className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all ${
                    activeCategory === cat.type_id && !searchKeyword
                      ? 'bg-amber-500 text-white'
                      : 'bg-white/10 text-white/70 hover:bg-white/20'
                  }`}
                >
                  {cat.type_name}
                </button>
              ))}
            </div>
            {/* 筛选栏：排序 / 类型 / 年份（对当前页数据生效） */}
            {!loading && movies.length > 0 && (
              <div className="movie-filter mb-4 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2.5">
                <i className="fa-solid fa-sliders text-sky-400 text-xs mr-0.5" aria-hidden="true" />
                <FilterSelect label="排序方式" value={sortKey} options={SORT_LABELS} onChange={setSortKey} />
                <FilterSelect label="类型筛选" value={typeFilter} options={TYPE_LABELS} onChange={setTypeFilter} />
                <FilterSelect label="年份筛选" value={yearFilter} options={YEAR_LABELS} onChange={setYearFilter} />
                {(sortKey !== 'default' || typeFilter !== 'all' || yearFilter !== 'all') && (
                  <button
                    onClick={() => { setSortKey('default'); setTypeFilter('all'); setYearFilter('all'); }}
                    className="movie-filter-reset"
                  >
                    <i className="fa-solid fa-rotate-left text-[10px]" /> 重置
                  </button>
                )}
                <span className="ml-auto text-[10px] text-slate-500">对当前页生效</span>
              </div>
            )}
            {/* 当前状态提示 */}
            {searchKeyword && (
              <div className="mb-4 text-white/60 text-sm">
                搜索「<span className="text-amber-400">{searchKeyword}</span>」的结果：
                <button
                  onClick={() => {
                    setSearchKeyword('');
                    setSearchInput('');
                    setPage(1);
                  }}
                  className="ml-3 text-amber-400 hover:underline"
                >
                  清除搜索
                </button>
              </div>
            )}
            {listBlock}
          </>
        )}
      </div>


      {/* 详情 & 播放弹窗（电脑上是一张居中的卡片） */}
      {!phone ? (
        <>
        {/* 详情 & 播放弹窗 */}
        <AnimatePresence>
          {detail && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="movie-detail-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
            >
              <div
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                onClick={handleCloseDetail}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ duration: 0.4 }}
                className="movie-detail-modal relative w-full max-w-5xl max-h-[90vh] bg-gradient-to-br from-slate-900/90 to-black/90 backdrop-blur-xl rounded-2xl border border-white/20 shadow-2xl overflow-hidden flex flex-col"
              >
                {/* 弹窗头：片名 + 极简模式开关 + 关闭 */}
                <div className="movie-detail-head sticky top-0 z-20 bg-black/40 backdrop-blur-md border-b border-white/10 px-4 py-3 flex items-center gap-2">
                  <h2 className="text-lg md:text-xl font-bold text-white truncate flex items-center gap-2 min-w-0 flex-1">
                    <i className="fa-solid fa-circle-play text-amber-400 flex-shrink-0"></i>
                    <span className="truncate">{detail.vod_name}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={toggleMinimalMode}
                    aria-pressed={minimalMode}
                    title={minimalMode ? '关闭极简模式，恢复影片介绍' : '开启极简模式，只保留换源与选集'}
                    className={`movie-minimal-btn flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      minimalMode
                        ? 'bg-amber-500 text-white'
                        : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    <i className={`fa-solid ${minimalMode ? 'fa-compress' : 'fa-expand'}`}></i>
                    <span className="hidden sm:inline">极简模式</span>
                    {minimalMode && <span className="hidden sm:inline">· 开</span>}
                  </button>
                  <button
                    onClick={handleCloseDetail}
                    className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-all flex-shrink-0"
                    aria-label="关闭"
                  >
                    <i className="fa-solid fa-times text-white/80"></i>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                  {/* ① 播放器：所有线路都直接播 m3u8，不再有 iframe 嵌入分支 */}
                  {currentPlayUrl ? (
                    <CustomVideoPlayer
                      src={currentPlayUrl}
                      onPrevEpisode={currentEpisode > 0 ? handlePrevEpisode : undefined}
                      onNextEpisode={currentEpisode < currentEpisodes.length - 1 ? handleNextEpisode : undefined}
                      initialTime={initialPlayTime}
                      onProgress={(seconds) => {
                        if (detail) saveHistory({
                          vodId: detail.vod_id, name: detail.vod_name, pic: detail.vod_pic || '',
                          epIndex: currentEpisode, epName: currentEpisodes[currentEpisode]?.name || '',
                          seconds,
                        });
                      }}
                    />
                  ) : lineLoading ? (
                    <div className="bg-black aspect-video flex items-center justify-center px-6">
                      <div className="text-center max-w-md">
                        <i className="fa-solid fa-spinner fa-spin text-4xl text-amber-400 mb-3"></i>
                        <p className="text-white/80 text-sm mb-2">正在从「{currentLine.name}」搜索片源…</p>
                        <p className="text-white/50 text-xs leading-relaxed">
                          正在从第三方获取资源，通常需要 10 秒左右，可能根据网络环境会受到影响。若超过 30 秒无反应，则建议您切换线路。
                        </p>
                      </div>
                    </div>
                  ) : lineError ? (
                    <div className="bg-black aspect-video flex items-center justify-center px-6">
                      <div className="text-center max-w-sm">
                        <i className="fa-solid fa-circle-exclamation text-4xl text-red-400 mb-3"></i>
                        <p className="text-white/80 text-sm mb-1">{lineError}</p>
                        <p className="text-white/50 text-xs">请尝试切换其他播放线路</p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-black aspect-video flex items-center justify-center">
                      <div className="text-center">
                        <i className="fa-solid fa-circle-play text-5xl text-white/30 mb-3"></i>
                        <p className="text-white/50 text-sm">请从下方选择剧集开始播放</p>
                      </div>
                    </div>
                  )}

                  {/* ② 换源：每条线路自动显示实时延迟，当前源单独标注 */}
                  <div className="px-4 pt-4">
                    <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <i className="fa-solid fa-shuffle text-amber-400 text-sm"></i>
                          <span className="text-sm text-white/70">播放线路</span>
                          <span className={`inline-flex items-center gap-1 rounded-full bg-black/30 px-2 py-0.5 text-[11px] ${latencyTone(lineLatency[currentLineId])}`}>
                            <i className="fa-solid fa-bolt text-[9px]"></i>
                            当前源 {currentLine.name} · {latencyLabel(lineLatency[currentLineId], latencyLoading)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void measureLines(true)}
                          disabled={latencyLoading}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs text-white/70 transition-all"
                          title="重新测量所有线路延迟"
                        >
                          <i className={`fa-solid fa-rotate-right text-[10px] ${latencyLoading ? 'fa-spin' : ''}`}></i>
                          刷新测速
                        </button>
                      </div>
                      <div className="movie-line-grid flex flex-wrap gap-2">
                        {PLAY_LINES.map((line) => {
                          const lat = lineLatency[line.id];
                          return (
                            <button
                              key={line.id}
                              type="button"
                              onClick={() => handleSwitchLine(line.id)}
                              className={`movie-line-btn min-w-[5.5rem] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-all ${
                                currentLineId === line.id
                                  ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
                                  : 'bg-white/10 text-white/70 hover:bg-white/20'
                              }`}
                            >
                              <span className="flex items-center gap-1 whitespace-nowrap">
                                <i className={`fa-solid ${line.type === 'hls' ? 'fa-bolt' : 'fa-server'} text-[10px]`}></i>
                                {line.name}
                              </span>
                              <span className={`block text-[10px] font-normal mt-0.5 ${currentLineId === line.id ? 'text-white/90' : latencyTone(lat)}`}>
                                {latencyLabel(lat, latencyLoading)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* ③ 选集：只保留剧集网格，去掉缩放 / 全屏 / 当前集文字等冗余控件 */}
                  {currentEpisodes.length > 0 && (
                    <div className="px-4 pt-4">
                      <div className="flex items-center gap-2 mb-2">
                        <i className="fa-solid fa-list-ol text-amber-400 text-sm"></i>
                        <span className="text-sm text-white/70">选集</span>
                        <span className="text-xs text-white/40">共 {currentEpisodes.length} 集</span>
                      </div>
                      <div className={`movie-episode-grid grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 overflow-y-auto pr-1 ${minimalMode ? 'max-h-[42vh]' : 'max-h-52'}`}>
                        {currentEpisodes.map((ep, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleEpisodeClick(idx)}
                            className={`movie-episode-btn px-2 py-2 rounded-lg text-sm transition-all truncate ${
                              currentEpisode === idx
                                ? 'bg-amber-500 text-white font-medium'
                                : 'bg-white/10 text-white/70 hover:bg-white/20'
                            }`}
                            title={ep.name}
                          >
                            {ep.name || `第${idx + 1}集`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ④ 影片介绍与免责声明：极简模式下完全不显示 */}
                  {!minimalMode && (
                    <>
                      <div className="px-4 pt-5 pb-4">
                        <div className="flex flex-col md:flex-row gap-5">
                          <div className="flex-shrink-0 mx-auto md:mx-0">
                            <div className="w-32 md:w-40 aspect-[2/3] rounded-lg overflow-hidden bg-white/5 border border-white/10">
                              {detail.vod_pic ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={detail.vod_pic} alt={detail.vod_name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <i className="fa-solid fa-image text-3xl text-white/20"></i>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-3">
                              {detail.vod_year && (
                                <span className="px-2 py-0.5 bg-white/10 rounded text-xs text-white/70">{detail.vod_year}</span>
                              )}
                              {detail.vod_class && (
                                <span className="px-2 py-0.5 bg-amber-500/20 rounded text-xs text-amber-400">{detail.vod_class}</span>
                              )}
                              {detail.vod_remarks && (
                                <span className="px-2 py-0.5 bg-white/10 rounded text-xs text-white/70">{detail.vod_remarks}</span>
                              )}
                              {detail.vod_score && (
                                <span className="px-2 py-0.5 bg-yellow-500/20 rounded text-xs text-yellow-400">
                                  <i className="fa-solid fa-star mr-1"></i>{detail.vod_score}
                                </span>
                              )}
                            </div>
                            {detail.vod_director && (
                              <p className="text-sm text-white/70 mb-2">
                                <span className="text-white/40">导演：</span>{detail.vod_director}
                              </p>
                            )}
                            {detail.vod_actor && (
                              <p className="text-sm text-white/70 mb-2 line-clamp-2">
                                <span className="text-white/40">主演：</span>{detail.vod_actor}
                              </p>
                            )}
                            {detail.vod_content && (
                              <p className="text-sm text-white/60 line-clamp-4 leading-relaxed">
                                <span className="text-white/40">简介：</span>
                                {detail.vod_content.replace(/<[^>]+>/g, '')}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="px-5 py-3 bg-amber-500/5 border-t border-amber-500/20">
                        <p className="text-xs text-amber-200/80 leading-relaxed">
                          <i className="fa-solid fa-shield-halved mr-1.5 text-amber-400"></i>
                          <span className="font-medium text-amber-300">免责声明：</span>
                          {DISCLAIMER_MAIN}
                        </p>
                        <p className="text-xs text-white/40 mt-1 ml-5">
                          <i className="fa-solid fa-circle-info mr-1"></i>
                          {DISCLAIMER_SUB}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* 详情加载中 */}
          {detailLoading && !detail && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-2 border-white/30 border-t-amber-500 rounded-full animate-spin"></div>
                <p className="text-white/70 text-sm">加载影片详情...</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </>
      ) : null}

      {/* 手机上的播放页：整屏一页，左上角返回。关掉它视频不卸载，缩成一条迷你播放条接着放 */}
      {phone && detail ? (
        <div
          className={`mv-play${detailOpen ? '' : ' is-mini'}`}
          role="dialog"
          aria-modal={detailOpen ? true : undefined}
          aria-label={detail.vod_name}
        >
          <div className="mv-play-backdrop" onClick={handleCloseDetail} />
          <div className="mv-play-page">
            <header className="mv-play-head">
              <button type="button" className="mv-play-close" aria-label="返回" title="返回" onClick={handleCloseDetail}>
                <i className="fa-solid fa-arrow-left" aria-hidden="true" />
              </button>
              <h2 className="mv-play-title" title={detail.vod_name}>{detail.vod_name}</h2>
              <button
                type="button"
                className="mv-play-tool"
                aria-pressed={minimalMode}
                aria-label="极简模式"
                title={minimalMode ? '关闭极简模式，显示影片介绍' : '开启极简模式，只留播放器、选集和线路'}
                onClick={toggleMinimalMode}
              >
                <i className={`fa-solid ${minimalMode ? 'fa-compress' : 'fa-expand'}`} aria-hidden="true" />
              </button>
            </header>
            <div className="mv-play-body">
              <div className="mv-player-slot">
                <div className="mv-player-box">
                  {currentPlayUrl ? (
                    <CustomVideoPlayer
                      src={currentPlayUrl}
                      apiRef={playerApiRef}
                      onPlayingChange={setMiniPlaying}
                      onPrevEpisode={currentEpisode > 0 ? handlePrevEpisode : undefined}
                      onNextEpisode={currentEpisode < currentEpisodes.length - 1 ? handleNextEpisode : undefined}
                      initialTime={initialPlayTime}
                      onProgress={reportProgress}
                    />
                  ) : lineLoading ? (
                    <div className="mv-player-msg">
                      <i className="fa-solid fa-spinner fa-spin mv-player-msg-icon" aria-hidden="true" />
                      <p>正在从「{currentLine.name}」找片源…</p>
                      <small>通常要 10 秒左右。超过 30 秒没反应，就换一条线路。</small>
                    </div>
                  ) : lineError ? (
                    <div className="mv-player-msg">
                      <i className="fa-solid fa-circle-exclamation mv-player-msg-icon" aria-hidden="true" />
                      <p>{lineError}</p>
                      <button type="button" className="mv-player-cta" onClick={() => setSheet('lines')}>换一条线路</button>
                    </div>
                  ) : (
                    <div className="mv-player-msg">
                      <i className="fa-solid fa-circle-play mv-player-msg-icon" aria-hidden="true" />
                      <p>这条线路还没有可播放的片源</p>
                    </div>
                  )}
                </div>
                {detailOpen ? null : (
                  <>
                    <button type="button" className="mv-mini-open" onClick={() => setDetailOpen(true)}>
                      <span className="mv-mini-title">{detail.vod_name}</span>
                      <span className="mv-mini-sub">{miniSub}</span>
                    </button>
                    {currentPlayUrl ? (
                      <button
                        type="button"
                        className="mv-mini-btn"
                        aria-label={miniPlaying ? '暂停' : '播放'}
                        onClick={() => playerApiRef.current?.toggle()}
                      >
                        <i className={`fa-solid ${miniPlaying ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
                      </button>
                    ) : null}
                    <button type="button" className="mv-mini-btn" aria-label="关闭" title="停止播放" onClick={handleStopDetail}>
                      <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              {detailOpen ? (
                <>
                  {currentEpisodes.length > 0 ? (
                    <button type="button" className="mv-bar" onClick={() => setSheet('episodes')}>
                      <span className="mv-bar-icon"><i className="fa-solid fa-list-ol" aria-hidden="true" /></span>
                      <span className="mv-bar-text">
                        <strong>选集</strong>
                        <small>共 {currentEpisodes.length} 集{currentEp ? ` · ${currentEp.name}` : ''}</small>
                      </span>
                      <i className="fa-solid fa-chevron-right mv-bar-go" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button type="button" className="mv-bar" onClick={() => setSheet('lines')}>
                    <span className="mv-bar-icon"><i className="fa-solid fa-shuffle" aria-hidden="true" /></span>
                    <span className="mv-bar-text">
                      <strong>
                        播放线路
                        <span className={`mv-bar-lat ${latencyTone(currentLatency)}`}>{latencyLabel(currentLatency, latencyLoading)}</span>
                      </strong>
                      <small>{currentLine.name}{lineLoading ? ' · 正在找片源…' : lineError ? ` · ${lineError}` : ''}</small>
                    </span>
                    <i className="fa-solid fa-chevron-right mv-bar-go" aria-hidden="true" />
                  </button>
                  <div className="mv-intro">
                    {/* ④ 影片介绍与免责声明：极简模式下完全不显示 */}
                    {!minimalMode && (
                      <>
                        <div className="px-4 pt-5 pb-4">
                          <div className="flex flex-col md:flex-row gap-5">
                            <div className="flex-shrink-0 mx-auto md:mx-0">
                              <div className="w-32 md:w-40 aspect-[2/3] rounded-lg overflow-hidden bg-white/5 border border-white/10">
                                {detail.vod_pic ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={detail.vod_pic} alt={detail.vod_name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <i className="fa-solid fa-image text-3xl text-white/20"></i>
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-3">
                                {detail.vod_year && (
                                  <span className="px-2 py-0.5 bg-white/10 rounded text-xs text-white/70">{detail.vod_year}</span>
                                )}
                                {detail.vod_class && (
                                  <span className="px-2 py-0.5 bg-amber-500/20 rounded text-xs text-amber-400">{detail.vod_class}</span>
                                )}
                                {detail.vod_remarks && (
                                  <span className="px-2 py-0.5 bg-white/10 rounded text-xs text-white/70">{detail.vod_remarks}</span>
                                )}
                                {detail.vod_score && (
                                  <span className="px-2 py-0.5 bg-yellow-500/20 rounded text-xs text-yellow-400">
                                    <i className="fa-solid fa-star mr-1"></i>{detail.vod_score}
                                  </span>
                                )}
                              </div>
                              {detail.vod_director && (
                                <p className="text-sm text-white/70 mb-2">
                                  <span className="text-white/40">导演：</span>{detail.vod_director}
                                </p>
                              )}
                              {detail.vod_actor && (
                                <p className="text-sm text-white/70 mb-2 line-clamp-2">
                                  <span className="text-white/40">主演：</span>{detail.vod_actor}
                                </p>
                              )}
                              {detail.vod_content && (
                                <p className="text-sm text-white/60 line-clamp-4 leading-relaxed">
                                  <span className="text-white/40">简介：</span>
                                  {detail.vod_content.replace(/<[^>]+>/g, '')}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="px-5 py-3 bg-amber-500/5 border-t border-amber-500/20">
                          <p className="text-xs text-amber-200/80 leading-relaxed">
                            <i className="fa-solid fa-shield-halved mr-1.5 text-amber-400"></i>
                            <span className="font-medium text-amber-300">免责声明：</span>
                            {DISCLAIMER_MAIN}
                          </p>
                          <p className="text-xs text-white/40 mt-1 ml-5">
                            <i className="fa-solid fa-circle-info mr-1"></i>
                            {DISCLAIMER_SUB}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 手机上点开一部影片：详情还没回来之前先盖一层 */}
      {phone && detailLoading && !detail ? (
        <div className="mv-loading" role="status" aria-live="polite">
          <div className="w-10 h-10 border-2 border-white/30 border-t-amber-500 rounded-full animate-spin" />
          <p>加载影片详情...</p>
        </div>
      ) : null}

      {/* 观看历史：电脑上是一张弹窗（手机上在「历史」页签里） */}
      {!phone ? (
        <>
        {/* 观看历史：仅本地数据 */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="movie-sub-overlay fixed inset-0 z-50 flex items-center justify-center bg-[#05070d]/85 p-4 backdrop-blur-md"
              onClick={() => setShowHistory(false)}
            >
              <motion.div
                initial={{ scale: 0.96, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 16 }}
                transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                className="movie-sub-window set-window relative flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl"
                role="dialog" aria-modal="true" aria-label="观看历史"
              >
                <div className="ds-rule" aria-hidden="true" />
                <button onClick={() => setShowHistory(false)} className="ds-close absolute right-5 top-5 z-10 flex h-8 w-8 items-center justify-center rounded-full transition-colors" aria-label="关闭">
                  <i className="fa-solid fa-xmark text-sm" />
                </button>
                <header className="flex-shrink-0 px-7 pb-5 pt-7">
                  <div className="flex items-center gap-3">
                    <div className="ds-seal flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl">
                      <i className="fa-solid fa-clock-rotate-left text-base" />
                    </div>
                    <div>
                      <p className="ds-eyebrow">WATCH HISTORY · 仅存本机</p>
                      <h3 className="mt-1 text-xl font-bold tracking-tight text-white">观看历史</h3>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-400">
                    记录你看过的影片、播放到的集数与时长。数据只保存在这台设备，不会上传。
                  </p>
                </header>
                <div className="set-body flex-1 overflow-y-auto px-7">
                  {history.length === 0 ? (
                    <div className="py-16 text-center">
                      <i className="fa-solid fa-clock-rotate-left text-4xl text-slate-600" />
                      <p className="mt-4 text-sm text-slate-400">还没有观看记录</p>
                      <p className="mt-1 text-xs text-slate-500">打开一部影片后会自动记录</p>
                    </div>
                  ) : (
                    <div className="space-y-2 pb-4">
                      {history.map((h) => (
                        <div key={h.vodId} className="his-row flex items-center gap-3 rounded-xl px-3 py-2.5">
                          {h.pic ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={h.pic} alt="" className="h-14 w-10 flex-shrink-0 rounded-md object-cover" />
                          ) : (
                            <div className="flex h-14 w-10 flex-shrink-0 items-center justify-center rounded-md bg-white/5"><i className="fa-solid fa-film text-slate-600" /></div>
                          )}
                          <button className="min-w-0 flex-1 text-left" onClick={() => { historyTargetRef.current = { vodId: h.vodId, epIndex: h.epIndex, seconds: h.seconds }; fetchDetail(h.vodId); setShowHistory(false); }}>
                            <p className="truncate text-sm font-medium text-slate-100">{h.name}</p>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {h.epName ? `看到 ${h.epName}` : '尚未选择剧集'} · 播放到 {fmtSeconds(h.seconds)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">{new Date(h.updatedAt).toLocaleString('zh-CN')}</p>
                          </button>
                          <button
                            onClick={() => {
                              const next = history.filter((x) => x.vodId !== h.vodId);
                              setHistory(next); writeHistory(next);
                            }}
                            className="his-del flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg"
                            aria-label="删除这条记录"
                          >
                            <i className="fa-solid fa-trash text-xs" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {history.length > 0 && (
                  <footer className="flex-shrink-0 border-t border-slate-700/40 bg-black/20 px-7 py-4">
                    <button
                      onClick={() => { setHistory([]); writeHistory([]); }}
                      className="set-ghost w-full rounded-lg py-2 text-sm"
                    >
                      清空全部历史
                    </button>
                  </footer>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        </>
      ) : null}

      {/* 采集站设置：电脑上是一张弹窗，手机上是一块底部面板 */}
      {!phone ? (
        <>
        {/* 采集站设置弹窗：深色玻璃 + 每个节点实时延迟 */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="movie-sub-overlay fixed inset-0 z-50 flex items-center justify-center bg-[#05070d]/85 p-4 backdrop-blur-md"
              onClick={() => setShowSettings(false)}
            >
              <motion.div
                initial={{ scale: 0.96, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 16 }}
                transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                className="movie-sub-window set-window relative flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl"
                role="dialog"
                aria-modal="true"
                aria-label="采集站设置"
              >
                <div className="ds-rule" aria-hidden="true" />
                <button
                  onClick={() => setShowSettings(false)}
                  className="ds-close absolute right-5 top-5 z-10 flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  aria-label="关闭"
                >
                  <i className="fa-solid fa-xmark text-sm" />
                </button>

                {/* 头部 */}
                <header className="flex-shrink-0 px-7 pb-5 pt-7">
                  <div className="flex items-center gap-3">
                    <div className="ds-seal flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl">
                      <i className="fa-solid fa-satellite-dish text-base" />
                    </div>
                    <div>
                      <p className="ds-eyebrow">SOURCE SETTINGS · 节点管理</p>
                      <h3 className="mt-1 text-xl font-bold tracking-tight text-white">采集站设置</h3>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-400">
                    本站通过苹果 CMS V10 标准接口从第三方采集站获取影片数据。下方延迟为实时测得，数值越低越好；播放异常时可切换其他线路。
                  </p>
                  <div className="set-legend mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-[11px]">
                    <span className="text-slate-300"><i className="fa-solid fa-circle-info text-sky-400 mr-1.5" />站主实测：</span>
                    <span className="flex items-center gap-1"><span className="set-badge is-fast">快</span><span className="text-slate-400">① ② ⑥</span></span>
                    <span className="flex items-center gap-1"><span className="set-badge is-ad">有广告</span><span className="text-slate-400">② ⑥</span></span>
                    <span className="flex items-center gap-1"><span className="set-badge is-clean">无广告</span><span className="text-slate-400">①</span></span>
                    <span className="text-slate-500">其余较慢 · 播放页已自动解析</span>
                  </div>
                </header>

                {/* 节点列表（可滚动） */}
                <div className="set-body flex-1 overflow-y-auto px-7">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <i className="fa-solid fa-list text-sky-400 text-[10px]" />
                      可用节点 · {COLLECTOR_PRESETS.length} 个
                    </p>
                    <button
                      onClick={() => void measurePresets()}
                      disabled={presetLoading}
                      className="set-refresh inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] disabled:opacity-50"
                    >
                      <i className={`fa-solid fa-rotate-right text-[10px] ${presetLoading ? 'fa-spin' : ''}`} />
                      {presetLoading ? '测速中' : '重新测速'}
                    </button>
                  </div>
                  <div className="space-y-2 pb-4">
                    {COLLECTOR_PRESETS.map((preset, pidx) => {
                      const isActive = collectorInput === preset.url;
                      const lat = presetLatency[preset.url];
                      return (
                        <button
                          key={preset.url}
                          onClick={() => setCollectorInput(preset.url)}
                          title={preset.url}
                          className={`set-node flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-all ${isActive ? 'is-active' : ''}`}
                        >
                          <span className={`set-dot flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${lat?.ok ? 'is-ok' : lat ? 'is-bad' : ''}`}>
                            {['①','②','③','④','⑤','⑥','⑦','⑧','⑨'][pidx] ?? pidx + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-slate-100">{preset.name}</span>
                              <span className={`set-badge ${preset.speed === 'fast' ? 'is-fast' : 'is-slow'}`}>{preset.speed === 'fast' ? '快' : '慢'}</span>
                              {preset.ads !== 'unknown' && (
                                <span className={`set-badge ${preset.ads === 'yes' ? 'is-ad' : 'is-clean'}`}>{preset.ads === 'yes' ? '有广告' : '无广告'}</span>
                              )}
                              {isActive && <span className="set-tag">当前</span>}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-slate-400">{preset.feature}</span>
                          </span>
                          <span className="flex flex-shrink-0 flex-col items-end gap-0.5">
                            <span className={`set-lat ${lat ? (lat.ok ? 'is-ok' : 'is-bad') : ''}`}>
                              {presetLoading && !lat ? '测速中…' : lat ? (lat.ok ? `${lat.ms} ms` : '不可用') : '未测速'}
                            </span>
                            <span className="text-[10px] text-slate-500">{lat && !lat.ok && lat.error ? lat.error : preset.note}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 底部：自定义 + 操作 */}
                <footer className="flex-shrink-0 space-y-3 border-t border-slate-700/40 bg-black/20 px-7 py-5">
                  <div>
                    <label className="mb-1.5 block text-[11px] text-slate-400 flex items-center gap-1.5">
                      <i className="fa-solid fa-pen-to-square text-sky-400 text-[10px]" />
                      自定义地址（同格式采集站）
                    </label>
                    <input
                      type="text"
                      value={collectorInput}
                      onChange={(e) => setCollectorInput(e.target.value)}
                      placeholder="https://example.com/api.php/provide/vod/"
                      className="set-input w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setCollectorInput(DEFAULT_COLLECTOR)} className="set-ghost flex-1 rounded-lg py-2 text-sm">
                      恢复默认
                    </button>
                    <button onClick={handleSaveCollector} className="ds-accept flex-[2] justify-center rounded-lg py-2 text-sm">
                      保存并刷新
                      <i className="fa-solid fa-arrow-right text-xs" />
                    </button>
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    <i className="fa-solid fa-circle-info mr-1" />
                    延迟为服务端到该节点的实测耗时，仅作参考；节点可用性随时间变化，建议保存前先重新测速。
                  </p>
                </footer>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        </>
      ) : null}
      {phone ? (
        <BottomSheet
          mountSelector=".movie-site"
          open={showSettings}
          title="采集站设置"
          onClose={() => setShowSettings(false)}
          head={
            <div className="mv-sheet-title">
              采集站
              <small>{COLLECTOR_PRESETS.length} 个节点 · 延迟越低越好</small>
            </div>
          }
          foot={<div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-[11px] text-slate-400 flex items-center gap-1.5">
                <i className="fa-solid fa-pen-to-square text-sky-400 text-[10px]" />
                自定义地址（同格式采集站）
              </label>
              <input
                type="text"
                value={collectorInput}
                onChange={(e) => setCollectorInput(e.target.value)}
                placeholder="https://example.com/api.php/provide/vod/"
                className="set-input w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setCollectorInput(DEFAULT_COLLECTOR)} className="set-ghost flex-1 rounded-lg py-2 text-sm">
                恢复默认
              </button>
              <button onClick={handleSaveCollector} className="ds-accept flex-[2] justify-center rounded-lg py-2 text-sm">
                保存并刷新
                <i className="fa-solid fa-arrow-right text-xs" />
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500">
              <i className="fa-solid fa-circle-info mr-1" />
              延迟为服务端到该节点的实测耗时，仅作参考；节点可用性随时间变化，建议保存前先重新测速。
            </p>
          </div>}
        >
          <p className="mv-sheet-note">
            本站从第三方采集站获取影片数据。下面的延迟是实时测的；播放不正常时，换一个能用的站。
          </p>
          <div className="set-legend mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-[11px]">
            <span className="text-slate-300"><i className="fa-solid fa-circle-info text-sky-400 mr-1.5" />站主实测：</span>
            <span className="flex items-center gap-1"><span className="set-badge is-fast">快</span><span className="text-slate-400">① ② ⑥</span></span>
            <span className="flex items-center gap-1"><span className="set-badge is-ad">有广告</span><span className="text-slate-400">② ⑥</span></span>
            <span className="flex items-center gap-1"><span className="set-badge is-clean">无广告</span><span className="text-slate-400">①</span></span>
            <span className="text-slate-500">其余较慢 · 播放页已自动解析</span>
          </div>
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <i className="fa-solid fa-list text-sky-400 text-[10px]" />
              可用节点 · {COLLECTOR_PRESETS.length} 个
            </p>
            <button
              onClick={() => void measurePresets()}
              disabled={presetLoading}
              className="set-refresh inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] disabled:opacity-50"
            >
              <i className={`fa-solid fa-rotate-right text-[10px] ${presetLoading ? 'fa-spin' : ''}`} />
              {presetLoading ? '测速中' : '重新测速'}
            </button>
          </div>
          <div className="space-y-2 pb-4">
            {COLLECTOR_PRESETS.map((preset, pidx) => {
              const isActive = collectorInput === preset.url;
              const lat = presetLatency[preset.url];
              return (
                <button
                  key={preset.url}
                  onClick={() => setCollectorInput(preset.url)}
                  title={preset.url}
                  className={`set-node flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-all ${isActive ? 'is-active' : ''}`}
                >
                  <span className={`set-dot flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${lat?.ok ? 'is-ok' : lat ? 'is-bad' : ''}`}>
                    {['①','②','③','④','⑤','⑥','⑦','⑧','⑨'][pidx] ?? pidx + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-slate-100">{preset.name}</span>
                      <span className={`set-badge ${preset.speed === 'fast' ? 'is-fast' : 'is-slow'}`}>{preset.speed === 'fast' ? '快' : '慢'}</span>
                      {preset.ads !== 'unknown' && (
                        <span className={`set-badge ${preset.ads === 'yes' ? 'is-ad' : 'is-clean'}`}>{preset.ads === 'yes' ? '有广告' : '无广告'}</span>
                      )}
                      {isActive && <span className="set-tag">当前</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-400">{preset.feature}</span>
                  </span>
                  <span className="flex flex-shrink-0 flex-col items-end gap-0.5">
                    <span className={`set-lat ${lat ? (lat.ok ? 'is-ok' : 'is-bad') : ''}`}>
                      {presetLoading && !lat ? '测速中…' : lat ? (lat.ok ? `${lat.ms} ms` : '不可用') : '未测速'}
                    </span>
                    <span className="text-[10px] text-slate-500">{lat && !lat.ok && lat.error ? lat.error : preset.note}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      ) : null}

      {/* 手机：底坞（五个页签）。电脑上：底部版权 + 右下角的更新记录按钮 */}
      {phone ? (
        <nav className="mv-dock" data-phone-dock aria-label="主导航">
          {PHONE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="mv-tab"
              data-active={phoneTab === tab.id}
              aria-current={phoneTab === tab.id ? 'page' : undefined}
              onClick={() => selectPhoneTab(tab.id)}
            >
              <span className="mv-tab-icon"><i className={`fa-solid ${tab.icon}`} aria-hidden="true" /></span>
              <span className="mv-tab-label">{tab.label}</span>
            </button>
          ))}
        </nav>
      ) : (
        <>
        {/* 底部版权 */}
        <div className="relative z-10 text-center py-6 text-xs text-white/30">
          <p>本站不存储任何视频内容，所有资源来自第三方采集站 · 仅供学习交流</p>
        </div>

        {/* 右下角更新记录按钮 */}
        <button
          onClick={() => setShowUpdateLog(true)}
          className="movie-update-fab fixed bottom-4 right-4 z-40 w-12 h-12 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/30 hover:scale-110 transition-transform group"
          aria-label="更新记录"
          title="更新记录"
        >
          <i className="fa-solid fa-clock-rotate-left text-white text-lg group-hover:rotate-12 transition-transform"></i>
        </button>
        </>
      )}

      {/* 更新记录：电脑上是弹窗，手机上是底部面板 */}
      {!phone ? (
        <>
        {/* 更新记录弹窗 */}
        <AnimatePresence>
          {showUpdateLog && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center px-4"
              onClick={() => setShowUpdateLog(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl max-h-[80vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
                      <i className="fa-solid fa-clock-rotate-left text-white text-sm"></i>
                    </div>
                    <h3 className="text-lg font-bold text-white">更新记录</h3>
                  </div>
                  <button
                    onClick={() => setShowUpdateLog(false)}
                    className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/50 hover:text-white transition-all"
                  >
                    <i className="fa-solid fa-times"></i>
                  </button>
                </div>

                <UpdateTimeline releases={MOVIE_RELEASES} />

                <button
                  onClick={() => setShowUpdateLog(false)}
                  className="w-full mt-5 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm rounded-lg transition-all font-medium"
                >
                  我知道了
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        </>
      ) : null}
      {phone ? (
        <BottomSheet
          mountSelector=".movie-site"
          open={showUpdateLog}
          title="更新记录"
          onClose={() => setShowUpdateLog(false)}
          foot={
            <button type="button" className="mv-sheet-primary" onClick={() => setShowUpdateLog(false)}>
              我知道了
            </button>
          }
        >
          <ol className="mv-rels">
            {MOVIE_RELEASES.map((r) => (
              <li key={`${r.version}-${r.date}`} className="mv-rel" data-latest={r.latest ? 'true' : undefined}>
                <div className="mv-rel-head">
                  <strong>{r.version}</strong>
                  <span>{r.date}</span>
                  {r.latest ? <em>最新</em> : null}
                </div>
                <ul>
                  {r.items.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </li>
            ))}
          </ol>
        </BottomSheet>
      ) : null}

      {/* 免责声明：长文条款 + 深色玻璃质感窗口 */}
      {/* 免责声明：长文条款 + 深色玻璃质感窗口 */}
      <AnimatePresence>
        {showDisclaimer && (
          <motion.div
            className="movie-sub-overlay fixed inset-0 z-[100] flex items-center justify-center bg-[#05070d]/85 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="ds-window relative w-full max-w-2xl overflow-hidden rounded-2xl"
              initial={{ scale: 0.96, opacity: 0, y: 18 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 18 }}
              transition={{ type: 'spring', stiffness: 180, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="免责声明"
            >
              {/* 顶部一道光带 */}
              <div className="ds-rule" aria-hidden="true" />


              {/* 头部 */}
              <header className="ds-head px-8 pb-6 pt-8">
                <div className="flex items-center gap-4">
                  <div className="ds-seal flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl">
                    <i className="fa-solid fa-shield-halved text-lg" />
                  </div>
                  <div>
                    <p className="ds-eyebrow">LEGAL NOTICE · 使用前请阅读</p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight">免责声明</h2>
                  </div>
                </div>
                <p className="ds-lead mt-5">
                  这是一个聚合第三方播放接口的影视入口。为了让每一次点开都清楚边界在哪里，请花一点时间读完下面的条款。
                </p>
              </header>

              {/* 条款正文：长内容，独立滚动 */}
              <div
                className="ds-body px-8"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReadToEnd(true);
                }}
              >
                <section className="ds-clause">
                  <span className="ds-num">01</span>
                  <div>
                    <h3>资源来源与存储</h3>
                    <p>本站不上传、不存储、不缓存任何影视文件内容，也不提供资源下载服务。所有影片信息、封面与播放地址均来自第三方公开采集接口，由对应资源方独立维护。本站仅对这些公开接口做聚合展示与线路测速，不参与内容的制作、上传、托管或分发。</p>
                  </div>
                </section>
                <section className="ds-clause">
                  <span className="ds-num">02</span>
                  <div>
                    <h3>内容与广告归属</h3>
                    <p>播放过程中出现的贴片广告、弹窗、跳转、会员引导及影片内嵌的各类信息，均由第三方平台自行投放与管理，与本站无关。影片的画质、片源完整性、字幕语言、更新进度也由资源方决定，本站无法保证其准确性、连续性或可用性。</p>
                  </div>
                </section>
                <section className="ds-clause">
                  <span className="ds-num">03</span>
                  <div>
                    <h3>版权与知识产权</h3>
                    <p>影片版权归原权利人所有。本站不主张任何内容所有权，也不从中获利。若你是权利人，且认为某部作品通过本站入口侵害了你的合法权益，请直接联系对应的第三方资源方处理下架事宜；也可通过下方邮箱告知，我们会尽力协助定位来源，但无法代替资源方作出版权处置。</p>
                  </div>
                </section>
                <section className="ds-clause">
                  <span className="ds-num">04</span>
                  <div>
                    <h3>线路测速与播放稳定性</h3>
                    <p>{DISCLAIMER_SUB} 延迟数据为抽样测得，仅作参考，不代表实际观看体验。测试阶段部分线路可能失效、限速或返回错误，切换线路通常可以解决；若全部线路异常，请稍后再试。本站不对播放成功率作任何承诺。</p>
                  </div>
                </section>
                <section className="ds-clause">
                  <span className="ds-num">05</span>
                  <div>
                    <h3>使用行为与个人信息</h3>
                    <p>请勿将本站用于任何违反法律法规、侵犯他人权益或破坏第三方服务正常运行的用途。你通过第三方页面产生的浏览、播放与交互行为，受该第三方自身的隐私政策与使用条款约束。本站不收集你的播放记录，也不要求你在此页面提交任何个人敏感信息。</p>
                  </div>
                </section>
                <section className="ds-clause">
                  <span className="ds-num">06</span>
                  <div>
                    <h3>条款变更与效力</h3>
                    <p>本站可能随功能调整更新本声明，更新后会在你下次进入时重新提示。继续使用即视为你已阅读并理解当时的最新条款。若你不同意上述任何内容，请停止使用本站及其提供的第三方入口。</p>
                  </div>
                </section>
              </div>

              {/* 底部：滚到底 + 勾选同意后，一次点击即可进入 */}
              <footer className="ds-foot px-8 py-6">
                <label className="ds-agree">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                  <span>我已阅读并同意以上全部条款</span>
                </label>
                <button
                  disabled={!readToEnd || !agreed}
                  onClick={() => {
                    localStorage.setItem('movie_disclaimer_agreed', '1');
                    setShowDisclaimer(false);
                  }}
                  className="ds-accept"
                >
                  我已阅读并理解
                  <i className="fa-solid fa-arrow-right text-xs" />
                </button>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 手机上的几块底部面板：筛选、选集、线路、进页面那句「要不要全屏」 */}
      {phone ? (
        <>
          <BottomSheet mountSelector=".movie-site" open={sheet === 'sort'} title="排序方式" onClose={closeSheet}>
            <SheetOptions options={SORT_LABELS} value={sortKey} onPick={(v) => { setSortKey(v); closeSheet(); }} />
          </BottomSheet>
          <BottomSheet mountSelector=".movie-site" open={sheet === 'type'} title="类型筛选" onClose={closeSheet}>
            <SheetOptions options={TYPE_LABELS} value={typeFilter} onPick={(v) => { setTypeFilter(v); closeSheet(); }} />
          </BottomSheet>
          <BottomSheet mountSelector=".movie-site" open={sheet === 'year'} title="年份筛选" onClose={closeSheet}>
            <SheetOptions options={YEAR_LABELS} value={yearFilter} onPick={(v) => { setYearFilter(v); closeSheet(); }} />
          </BottomSheet>
          <BottomSheet
          mountSelector=".movie-site"
            open={sheet === 'episodes' && Boolean(detail)}
            title="选集"
            onClose={closeSheet}
            head={<div className="mv-sheet-title">选集<small>共 {currentEpisodes.length} 集</small></div>}
          >
            <div className={`movie-episode-grid grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 overflow-y-auto pr-1 ${minimalMode ? 'max-h-[42vh]' : 'max-h-52'}`}>
              {currentEpisodes.map((ep, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleEpisodeClick(idx)}
                  className={`movie-episode-btn px-2 py-2 rounded-lg text-sm transition-all truncate ${
                    currentEpisode === idx
                      ? 'bg-amber-500 text-white font-medium'
                      : 'bg-white/10 text-white/70 hover:bg-white/20'
                  }`}
                  title={ep.name}
                >
                  {ep.name || `第${idx + 1}集`}
                </button>
              ))}
            </div>
          </BottomSheet>
          <BottomSheet
          mountSelector=".movie-site"
            open={sheet === 'lines' && Boolean(detail)}
            title="播放线路"
            onClose={closeSheet}
            head={
              <div className="mv-sheet-title">
                播放线路
                <small>{currentLine.name}</small>
                <button
                  type="button"
                  className="mv-sheet-act"
                  disabled={latencyLoading}
                  onClick={() => void measureLines(true)}
                >
                  <i className={`fa-solid fa-rotate-right ${latencyLoading ? 'fa-spin' : ''}`} aria-hidden="true" />刷新测速
                </button>
              </div>
            }
          >
            <div className="movie-line-grid mv-linesheet-grid flex flex-wrap gap-2">
              {PLAY_LINES.map((line) => {
                const lat = lineLatency[line.id];
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => handleSwitchLine(line.id)}
                    className={`movie-line-btn min-w-[5.5rem] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-all ${
                      currentLineId === line.id
                        ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
                        : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      <i className={`fa-solid ${line.type === 'hls' ? 'fa-bolt' : 'fa-server'} text-[10px]`}></i>
                      {line.name}
                    </span>
                    <span className={`block text-[10px] font-normal mt-0.5 ${currentLineId === line.id ? 'text-white/90' : latencyTone(lat)}`}>
                      {latencyLabel(lat, latencyLoading)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mv-sheet-note">每条线路会自动测速并显示延迟。播放不正常时，换一条延迟更低的。</p>
          </BottomSheet>
          <BottomSheet mountSelector=".movie-site" open={showFsPrompt} title="全屏浏览" onClose={dismissFsPrompt} head={<></>}>
            <div className="mv-fs">
              <span className="mv-fs-icon" aria-hidden="true"><i className="fa-solid fa-expand" /></span>
              <h3 className="mv-fs-title">全屏看更舒服</h3>
              <p className="mv-fs-text">
                全屏以后没有地址栏和按钮，整块屏幕都是影视。想退出时按手机的返回键，或者从屏幕边上滑一下。
              </p>
              <button type="button" className="mv-fs-go" onClick={openFullscreen}>
                <i className="fa-solid fa-expand" aria-hidden="true" />全屏打开
              </button>
              <button type="button" className="mv-fs-later" onClick={dismissFsPrompt}>暂不用</button>
            </div>
          </BottomSheet>
        </>
      ) : null}
    </div>
  );
}

