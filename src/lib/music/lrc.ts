/**
 * 歌词（LRC）的解析与合并。纯函数，服务器和浏览器都能用。
 */
export interface LyricLine {
  /** 这一句开始的时间，秒 */
  time: number;
  text: string;
  /** 对应的翻译，没有就不带 */
  sub?: string;
}

/** 行首的时间标签：[mm:ss]、[mm:ss.xx]、[mm:ss.xxx] */
const TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/y;

function stampOf(match: RegExpExecArray): number {
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  // 小数部分按毫秒补齐：.5 → 500ms，.50 → 500ms，.512 → 512ms
  const fraction = Number((match[3] ?? '0').padEnd(3, '0')) / 1000;
  return minutes * 60 + seconds + fraction;
}

/** 把 LRC 原文拆成带时间的行。元信息行（[ar:…]）和没有时间的文字都不算 */
export function parseLrc(raw: string | null | undefined): LyricLine[] {
  if (!raw) return [];
  const lines: LyricLine[] = [];
  for (const row of raw.split(/\r?\n/)) {
    const times: number[] = [];
    let textFrom = 0;
    TAG_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    // 粘性匹配：只吃行首连着的时间标签，一行带多个时间就拆成多句
    while ((match = TAG_RE.exec(row)) !== null) {
      times.push(stampOf(match));
      textFrom = TAG_RE.lastIndex;
    }
    if (times.length === 0) continue;
    const text = row.slice(textFrom).trim();
    for (const time of times) lines.push({ time, text });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

/** 把翻译并进原文：时间对得上（差 0.3 秒以内）的句子放到 sub 里 */
export function mergeTranslation(lines: LyricLine[], translation: string | null | undefined): LyricLine[] {
  const trans = parseLrc(translation);
  if (!lines.length || !trans.length) return lines;
  let cursor = 0;
  return lines.map((line) => {
    while (cursor < trans.length && trans[cursor].time < line.time - 0.3) cursor += 1;
    const candidate = trans[cursor];
    if (candidate && Math.abs(candidate.time - line.time) <= 0.3) {
      return candidate.text ? { ...line, sub: candidate.text } : line;
    }
    return line;
  });
}

/** 由「时间 + 文字」拼出 LRC 原文（酷我是按行给时间的，要先拼成 LRC 再走同一套解析） */
export function lrcFromPairs(pairs: Array<{ time: number; text: string }>): string {
  return pairs
    .filter((pair) => Number.isFinite(pair.time) && pair.time >= 0)
    .map((pair) => {
      const total = Math.floor(pair.time);
      const cents = Math.round((pair.time - total) * 100);
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      return `[${mm}:${ss}.${String(Math.min(cents, 99)).padStart(2, '0')}]${pair.text}`;
    })
    .join('\n');
}

/** 现在放到第几句了：返回时间不晚于 time 的最后一句，还没开始唱返回 -1 */
export function currentLineIndex(lines: LyricLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let answer = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time) {
      answer = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return answer;
}

/** 269 → "4:29" */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 毫秒时间戳 → 「2003-07-31」。平台给的是北京时间，就按北京时间算日期 */
export function ymdFromMs(ms: number | undefined): string | undefined {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return undefined;
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
