/** 同一采集站内 vod_id 才唯一。旧版历史没有采集站地址和线路。 */
export interface WatchHistory {
  collectorUrl?: string;
  lineId?: string;
  vodId: number;
  name: string;
  pic: string;
  epIndex: number;
  epName: string;
  seconds: number;
  updatedAt: number;
}

export type HistoryPatch = Partial<WatchHistory> & Pick<WatchHistory, 'vodId' | 'name'>;

export function historyKey(entry: Pick<WatchHistory, 'vodId' | 'collectorUrl'>): string {
  return `${entry.collectorUrl ?? ''}#${entry.vodId}`;
}

export function updateHistory(history: WatchHistory[], patch: HistoryPatch): WatchHistory[] {
  const key = historyKey(patch);
  let index = history.findIndex((entry) => historyKey(entry) === key);
  if (index < 0) {
    // 旧记录只有编号和片名，不能只凭编号把另一站的进度带到这里。
    index = history.findIndex((entry) =>
      !entry.collectorUrl && String(entry.vodId) === String(patch.vodId) && entry.name === patch.name,
    );
  }
  const base = history[index] ?? { pic: '', epIndex: 0, epName: '', seconds: 0 };
  const updated = { ...base, ...patch, updatedAt: Date.now() };
  return [updated, ...history.filter((_, i) => i !== index)].slice(0, 50);
}

/** 网关错误有时只返回 HTML，避免把它当作「没有搜到影片」。 */
export async function requestCatalog<T>(
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 20_000);
  let response: Response;
  let data;
  try {
    if (signal.aborted) throw new Error('请求已取消');
    response = await fetch(`/api/movie?${new URLSearchParams(params)}`, { signal: controller.signal });
    data = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new Error('请求已取消');
  } catch (err) {
    if (controller.signal.aborted && !signal.aborted) throw new Error('采集站请求超时，请重试或更换采集站');
    throw err;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
  if (!response.ok || data?.error || Number(data?.code) === 0) {
    const reason = typeof data?.error === 'string' ? data.error : '';
    throw new Error(reason || (response.ok ? '采集站返回异常' : `采集站请求失败（HTTP ${response.status}）`));
  }
  if (!data || typeof data !== 'object') throw new Error('采集站未返回有效数据');
  return data;
}

export type Episode = { name: string; url: string };
export type PlaybackPosition = Pick<WatchHistory, 'epIndex' | 'epName' | 'seconds'> & { single?: boolean };
type Film = { vod_name: string; vod_year?: string; vod_id: number };
type PlayData = { vod_play_from?: string; vod_play_url?: string };

export function parseEpisodes(data: PlayData): Episode[] {
  // 有些站把网页播放链接放在第一组，真正的媒体清单在后面。
  const names = String(data.vod_play_from || '').split('$$$');
  const groups = String(data.vod_play_url || '').split('$$$');
  let best: Episode[] = [];
  let score = 0;
  for (const [index, group] of groups.entries()) {
    const episodes: Episode[] = [];
    for (const part of group.split('#')) {
      const sep = /^https?:\/\//i.test(part.trim()) ? -1 : part.indexOf('$');
      const name = sep < 0 ? '' : part.slice(0, sep).trim();
      const raw = part.slice(sep + 1).trim();
      try {
        const url = new URL(raw.startsWith('//') ? 'https:' + raw : raw);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
        if (/\.(?:html?|php)$/i.test(url.pathname) && !/m3u8/i.test(names[index])) continue;
        episodes.push({ name: name || '第' + (episodes.length + 1) + '集', url: url.href });
      } catch { /* 跳过空白项和无效地址 */ }
    }
    if (!episodes.length) continue;
    const weight = episodes.some(ep => /\.(?:m3u8|mp4|webm|ogg|ogv|m4v|mov)$/i.test(new URL(ep.url).pathname))
      ? 3 : /m3u8/i.test(names[index]) ? 2 : 1;
    if (weight > score) {
      best = episodes;
      score = weight;
    }
  }
  return best;
}

function normalizeTitle(name: string) {
  return name.normalize('NFKC').trim().replace(/\s+AI$/i, '').replace(/\s+/g, '').toLowerCase();
}

export function matchFilm<T extends Film>(source: Film, films: T[]): T | undefined {
  const title = normalizeTitle(source.vod_name);
  const year = String(source.vod_year || '').trim();
  if (!title) return;
  const matches = films.filter(film => typeof film?.vod_name === 'string' && film.vod_id != null &&
    normalizeTitle(film.vod_name) === title && (!year || !film.vod_year || String(film.vod_year).trim() === year));
  const dated = year && matches.filter(film => String(film.vod_year).trim() === year);
  if (dated && dated.length === 1) return dated[0];
  // 同名且无法唯一确认时，让用户自行选片。
  return matches.length === 1 ? matches[0] : undefined;
}

export async function fetchLineEpisodes(source: Film, collector: string, signal: AbortSignal) {
  const result = await requestCatalog<{ list: Film[] }>({ collector, ac: 'list', wd: source.vod_name }, signal);
  const match = matchFilm(source, result.list ?? []);
  if (!match) throw new Error('这条线路未找到可确认的同名影片');
  const data = await requestCatalog<{ list: (Film & PlayData)[] }>(
    { collector, ac: 'detail', ids: String(match.vod_id) }, signal,
  );
  const item = matchFilm(source, (data.list ?? []).filter(v => String(v?.vod_id) === String(match.vod_id)));
  if (!item) throw new Error('这条线路返回的影片信息不匹配');
  return parseEpisodes(item);
}

function episodeKey(name: string) {
  const label = name.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const number = /^(?:第|ep)?0*(\d+)(?:集|话|期)?$/.exec(label);
  return number ? number[1] : label;
}

export function episodeIndex(episodes: Episode[], target?: PlaybackPosition) {
  if (!episodes.length) return -1;
  if (!target) return 0;
  if (!target.epName) return episodes[target.epIndex] ? target.epIndex : -1;
  const key = episodeKey(target.epName);
  // 单片常标为“正片”“高清”等，两个明确但不同的集号仍不可互换。
  if (target.single && episodes.length === 1 && !/^\d+$/.test(key) &&
      !/^\d+$/.test(episodeKey(episodes[0].name))) return 0;
  if (episodes[target.epIndex] && episodeKey(episodes[target.epIndex].name) === key) return target.epIndex;
  return episodes.findIndex(ep => episodeKey(ep.name) === key);
}
