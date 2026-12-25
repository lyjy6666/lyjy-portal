/**
 * 免费音乐：服务器和浏览器共用的类型。
 *
 * 音源都走服务器转发（/api/music/*），浏览器只拿到最终的播放地址直接放。
 * 这里的类型不依赖 Node，页面和接口都用它。
 */

/** 音源。数组的顺序就是「同一首歌默认先从哪个平台放」：酷我和咪咕匿名也能拿到地址，排前面 */
export const SOURCES = ['kuwo', 'migu', 'netease', 'qq', 'kugou'] as const;

export type SourceId = (typeof SOURCES)[number];

/** standard ≈ 128k；high ≈ 320k（只有酷我给得了，其它平台会自动退回 standard） */
export type Quality = 'standard' | 'high';

export const QUALITY_LABELS: Record<Quality, string> = {
  standard: '标准音质',
  high: '高品音质',
};

/**
 * 一首歌在某个平台上的“坐标”。
 * 收藏和歌单里存的就是它：平台 + 平台内的 id，再加上显示用的信息。
 */
export interface TrackRef {
  source: SourceId;
  id: string;
  title: string;
  artist: string;
  album?: string;
  /** 秒 */
  duration?: number;
  cover?: string;
  /** 这个平台取地址/歌词时还要用到的东西（酷狗的 hash、咪咕的版权 id 和歌词地址……），原样带着走 */
  extra?: Record<string, string>;
}

export interface SearchResult {
  items: TrackRef[];
  total: number | null;
}

export interface LyricResult {
  /** LRC 原文 */
  lrc: string;
  /** 翻译的 LRC 原文，没有就不带 */
  translation?: string;
}

export interface ResolvedUrl {
  url: string;
  /** 这个地址大概什么时候失效（毫秒时间戳）；平台没说的话为 null */
  expiresAt: number | null;
  quality: Quality;
  /** 实际是从哪个平台的哪条路拿到的，例如 "kuwo:mobi"；换过平台的话是 "fallback→kuwo:mobi" */
  via: string;
  /** 实际出这首歌的平台（换平台时会和原平台不同），没有就是原平台 */
  servedBy?: SourceId;
}

/** 一个歌手在某个平台上的坐标 */
export interface ArtistRef {
  source: SourceId;
  id: string;
  name: string;
  /** 别名、英文名 */
  alias?: string;
  cover?: string;
  /** 平台收录了多少首歌 / 多少张专辑；平台没说就不带 */
  songCount?: number;
  albumCount?: number;
}

/** 一张专辑在某个平台上的坐标 */
export interface AlbumRef {
  source: SourceId;
  id: string;
  name: string;
  artist: string;
  cover?: string;
  trackCount?: number;
  /** 发行日期，平台原样给的，例如 "2003-07-31" */
  publishDate?: string;
}

/** 一个音源要会三件事，会搜歌手/专辑的再多两样 */
export interface SourceAdapter {
  id: SourceId;
  search(keyword: string, page: number): Promise<SearchResult>;
  /** 匿名拿不到就抛错，由上层决定换不换平台 */
  getUrl(track: TrackRef, quality: Quality): Promise<ResolvedUrl>;
  getLyric(track: TrackRef): Promise<LyricResult | null>;
  /** 下面四个都不是必须的：没有的话上层用搜歌名的办法顶上 */
  searchArtists?(keyword: string, page: number): Promise<ArtistRef[]>;
  searchAlbums?(keyword: string, page: number): Promise<AlbumRef[]>;
  /** 这个歌手的热门歌曲 */
  artistTracks?(artist: ArtistRef): Promise<TrackRef[]>;
  /** 这张专辑的曲目，按专辑里的顺序 */
  albumTracks?(album: AlbumRef): Promise<TrackRef[]>;
}

export const SOURCE_LABELS: Record<SourceId, string> = {
  kuwo: '酷我',
  migu: '咪咕',
  netease: '网易',
  qq: 'QQ',
  kugou: '酷狗',
};

export function isSourceId(value: unknown): value is SourceId {
  return typeof value === 'string' && (SOURCES as readonly string[]).includes(value);
}
