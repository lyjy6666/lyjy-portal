/**
 * AI 帮用户从一堆搜索结果里挑出真正想找的那首。
 * 这里是不联网的部分：先按规则粗排、拼给模型看的候选清单、读模型回的话。模型调用在 aiPick.ts。
 *
 * 模型只做一件事：从规则挑出来的候选里选一条最匹配的。「也可能是」那几条不交给模型 ——
 * 实测它会把「晴天－Jay」这种选进来；备选由规则定：同名、在各个平台同样热门、换了一位歌手的版本。
 */
import { artistKey, titleKey, titleLoose, type MergedItem } from './track';
import { formatClock } from './lrc';
import { SOURCE_LABELS, SOURCES, type SourceId } from './types';

/** 给模型看这么多条：再多又慢又费字数 */
export const PICK_CANDIDATES = 24;
/** 再差也得给模型几条挑 */
const PICK_MIN = 6;
/** 和最像的那条差这么多分以外的，不给模型看 */
const PICK_SLACK = 24;
/** 一共挑出几条（一条最匹配 + 几条备选） */
export const PICK_MAX = 3;

/** 这些版本多半不是用户想找的，除非关键词里写明了 */
const OFF_VERSION =
  /\blive\b|现场|演唱会|伴奏|karaoke|\bdj\b|remix|翻唱|\bcover\b|片段|铃声|纯音乐|\binst\b|instrumental|加速|降调|升调|0\.8x|1\.2x|1\.5x|slowed|sped\s?up|教程|吉他谱|钢琴谱|指弹|串烧|\bmedley\b|试听|抖音|短视频|\b8d\b|钢琴版|吉他版|萨克斯|二胡|古筝|小提琴|电子琴|葫芦丝|口琴|\bbox\b/i;

/** 匿名就能放出声音的平台：只有 QQ / 酷狗的话，得靠换平台碰运气 */
const DIRECT: SourceId[] = ['kuwo', 'migu', 'netease'];

/** 歌名带没带括号：括号里多半是「Live」「DJ版」「唢呐新娘版」这类版本说明 */
const BRACKETED = /[（(【\[][^）)】\]]*[）)】\]]/;

/**
 * 这条是不是「某个特别版本」：歌名带括号后缀，或者带 Live / DJ / 伴奏这类字样。
 * 括号里是别的东西（合唱歌手、电影名）的也算：用户没写括号时，要找的多半是没有括号的那条。
 */
export function isOffVersion(title: string): boolean {
  return OFF_VERSION.test(title) || BRACKETED.test(title);
}

/** 歌名和关键词一字不差（忽略大小写、标点），没带任何版本后缀 */
export function isCleanTitle(item: MergedItem, keyword: string): boolean {
  return titleKey(item.title) === titleKey(keyword) && !isOffVersion(item.title);
}

function tokensOf(keyword: string): string[] {
  return keyword.split(/\s+/).map(titleKey).filter(Boolean);
}

/**
 * 一条结果和关键词有多像。只是粗排：把明显不对的（翻唱、铃声、只有单一平台）往后放，
 * 最后挑哪条交给模型。
 */
export function scoreCandidate(item: MergedItem, keyword: string): number {
  const kw = titleKey(keyword);
  const title = titleKey(item.title);
  const loose = titleLoose(item.title);
  const artist = artistKey(item.artist);
  const album = titleKey(item.album ?? '');
  let score = 0;

  if (loose === kw) {
    // 歌名和关键词对得上。一字不差、没带「DJ版」「唢呐新娘版」这类括号后缀的，比带后缀的更可能是要找的那首
    const bracketed = title !== kw;
    score += bracketed ? 50 : 78;
  }
  else if (loose && kw.includes(loose)) score += 40;
  else if (kw && title.includes(kw)) score += 28;
  else {
    // 「晴天 周杰伦」这种拆开写的：看每一部分落在了歌名、歌手还是专辑上
    const tokens = tokensOf(keyword);
    let hit = 0;
    for (const token of tokens) {
      if (!token) continue;
      const inTitle = loose.includes(token) || (album && album.includes(token));
      const inArtist = artist && (artist.includes(token) || token.includes(artist));
      if (inTitle || inArtist) hit += 1;
    }
    if (tokens.length) score += Math.round((34 * hit) / tokens.length);
  }
  if (artist && (kw.includes(artist) || artist.includes(kw))) score += 30;

  const sources = Object.keys(item.sources) as SourceId[];
  score += sources.length * 3;
  if (sources.some((source) => DIRECT.includes(source))) score += 8;
  else score -= 12;

  // 要哪个版本：关键词里写了 live / 伴奏 / dj，带后缀的才是要找的；没写，带后缀的就往后排
  const wantsOff = OFF_VERSION.test(keyword);
  const wrongVersion = wantsOff !== isOffVersion(item.title);
  if (wrongVersion) score -= 45;
  // 各平台把它排得越靠前，越是大家搜这个词时要找的那首。
  // 版本不对的那条（演唱会版往往在各个平台都排得很靠前）热度只算不到一半
  score += Math.min(90, item.rank) * (wrongVersion ? 0.2 : 0.5);
  return score;
}

/** 原列表里的下标，按像不像从高到低；差得太多的不留给模型看 */
export function shortlist(items: MergedItem[], keyword: string): number[] {
  const scored = items
    .map((item, index) => ({ index, score: scoreCandidate(item, keyword) }))
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  const top = scored[0].score;
  const kept = scored.filter((entry, order) => order < PICK_MIN || entry.score >= top - PICK_SLACK).slice(0, PICK_CANDIDATES);
  // 歌名干净、在各个平台最靠前的那一条排在候选表最上面：实测模型对排在前面的看得最仔细
  const clean = kept.filter((entry) => isCleanTitle(items[entry.index], keyword)).sort((a, b) => items[b.index].rank - items[a.index].rank);
  const cleanKeys = new Set(clean.map((entry) => entry.index));
  return [...clean, ...kept.filter((entry) => !cleanKeys.has(entry.index))].map((entry) => entry.index);
}

export interface PickPrompt {
  system: string;
  user: string;
  /** 候选在原列表里的下标：模型回的是「第几行」（从 1 数），要靠它换回去 */
  indices: number[];
}

/** 一行里只放歌名、歌手这些要紧的：换行和竖线会搅乱整张表，字太长也截掉 */
const cell = (value: string | undefined, max = 48): string => (value || '').replace(/[\r\n|]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max) || '—';

function candidateLine(item: MergedItem, row: number): string {
  const sources = SOURCES.filter((source) => item.sources[source]).map((source) => SOURCE_LABELS[source]);
  // 热度：五个平台各自把它排在第几位换算出来的，越高越是大家搜这个词时要找的那首
  return `${row}. ${cell(item.title)} | ${cell(item.artist, 32)} | ${cell(item.album)} | ${item.duration ? formatClock(item.duration) : '—'} | ${sources.join('、') || '—'} | 热度 ${Math.round(item.rank)}`;
}

const SYSTEM_PROMPT = `你在帮一个音乐站从搜索结果里挑出用户真正想找的那一条。
五个平台的搜索结果已经合并去重，候选每行一条：「序号. 歌名 | 歌手 | 专辑 | 时长 | 能播的平台 | 热度」，从 1 开始编号，已经按匹配度排过。

用户要找的几乎总是：歌名和关键词对得上的、原唱的、录音室版的那一条。判断规则：
1. 关键词里带歌手名时，歌手要对得上
2. 关键词只有歌名时，先看证据，再看常识：
   - 热度最高、平台最多、歌名干净（没有 Live / 伴奏 / DJ / 女声版 / 童声版这些后缀）的那条，通常就是大家搜这个词时要找的那首 —— 哪怕歌手你不认识
   - 你知道这首歌的原唱是谁时，优先原唱的录音室版；但不要因为某位歌手更有名气就改选他：翻唱的名气大不代表用户在找他
   - 热度明显更高的那条和你的印象冲突时，以热度为准
3. 同名的 Live、伴奏、加速版、DJ 版、某某版，除非关键词里写明了，否则不选
4. 关键词只有歌手名时，选这位歌手传唱度最高的那首

只输出一行 JSON，不要解释，不要代码块：
{"best": 序号, "why": "20 个字以内，说这一条为什么最匹配；不要写序号，不要提候选里没有的人名"}
best 只填一个序号。`;

export function pickPrompt(keyword: string, items: MergedItem[], indices: number[]): PickPrompt {
  // 候选表里的序号从 1 数：模型对「从 0 数」很容易错一位
  const lines = indices.map((index, row) => candidateLine(items[index], row + 1));
  return {
    system: SYSTEM_PROMPT,
    user: `用户搜索：${keyword.replace(/[\r\n]/g, ' ').trim()}\n\n候选：\n${lines.join('\n')}`,
    indices,
  };
}

export interface ParsedPick {
  /** 原列表里的下标（最多一条） */
  best: number[];
  why: string;
}

/** 读模型的回答。不是 JSON、没有序号、序号越界，都算没读懂 */
export function parsePickAnswer(text: string, prompt: PickPrompt): ParsedPick | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { best, why } = data as { best?: unknown; why?: unknown };
  // 模型偶尔会给一个数组：只认第一个
  const first = Array.isArray(best) ? best[0] : best;
  const row = Number(typeof first === 'string' ? first.replace(/[^\d]/g, '') : first);
  if (!Number.isInteger(row) || row < 1) return null;
  const index = prompt.indices[row - 1];
  if (index === undefined) return null;
  const reason = typeof why === 'string' ? why.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 30) : '';
  return { best: [index], why: reason };
}

/**
 * 「也可能是」：同一首歌、换了一位歌手、在各个平台上同样热门的版本。
 * 比如搜「起风了」，原唱之外吴青峰、周深的版本也可能是用户要找的；
 * 而「晴天 (女声独唱版)」这种在各平台都排在后面的，不进来。
 */
export function alternatesFor(items: MergedItem[], bestIndex: number): number[] {
  const best = items[bestIndex];
  if (!best) return [];
  const title = titleLoose(best.title);
  const artist = artistKey(best.artist);
  if (!title) return [];
  return items
    .map((item, index) => ({ item, index }))
    .filter(({ item, index }) => index !== bestIndex && titleLoose(item.title) === title && artistKey(item.artist) !== artist && item.rank >= best.rank * 0.55 && !OFF_VERSION.test(item.title))
    .sort((a, b) => b.item.rank - a.item.rank)
    .slice(0, PICK_MAX - 1)
    .map(({ index }) => index);
}
