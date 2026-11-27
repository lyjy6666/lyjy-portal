import { NextResponse } from 'next/server';

/**
 * 北京时间多源对时接口。
 * 服务端并行请求 4 个来源，各自带超时；任一失败都用服务器时间（UTC+8）兜底，
 * 并明确标注 fromFallback，前端据此如实展示，不假装都取到了实时结果。
 * 前端只请求本同源接口，避免浏览器直连外部 API 的 CORS / 混合内容问题。
 * no-store：对时接口每次都要最新值，绝不缓存。
 */

const TIMEOUT_MS = 4000;
const BEIJING_TZ = 'Asia/Shanghai';
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

type TimeSource = {
  id: string;
  name: string;
  url: string;
  fetch: (signal: AbortSignal) => Promise<number>;
};

/** 把毫秒时间戳格式化成北京时间 YYYY-MM-DD HH:mm:ss.SSS */
export function formatBeijing(ms: number): string {
  const shifted = new Date(ms + BEIJING_OFFSET_MS);
  const iso = shifted.toISOString(); // 已按 +8 平移，取 UTC 字段即北京时间
  const dot = iso.indexOf('.');
  const millis = dot >= 0 ? iso.slice(dot + 1, dot + 4) : '000';
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)}.${millis}`;
}

/** 从 timeapi.io 的 Asia/Shanghai 结构里取毫秒 */
async function fromTimeApi(signal: AbortSignal): Promise<number> {
  const res = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=Asia%2FShanghai', {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (typeof d.year !== 'number' || typeof d.milliSeconds !== 'number') throw new Error('bad shape');
  return Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute, d.seconds) - BEIJING_OFFSET_MS + d.milliSeconds;
}

/** worldtimeapi 直接给带时区的时间字符串 */
async function fromWorldTimeApi(signal: AbortSignal): Promise<number> {
  const res = await fetch('https://worldtimeapi.org/api/timezone/Asia/Shanghai', {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  const ms = Date.parse(d.datetime);
  if (!Number.isFinite(ms)) throw new Error('bad datetime');
  return ms;
}

/** currentmillis 给的是 Unix 毫秒数 */
async function fromCurrentMillis(signal: AbortSignal): Promise<number> {
  const res = await fetch('https://currentmillis.com/time/milliseconds-since-epoch.php', {
    signal,
    cache: 'no-store',
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  const match = text.match(/\b1\d{12}\b/);
  if (!match) throw new Error('no epoch in page');
  return Number(match[0]);
}

/** 第四源：UTC 时间 API，换算到北京时间 */
async function fromUtcApi(signal: AbortSignal): Promise<number> {
  const res = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=UTC', {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (typeof d.year !== 'number' || typeof d.milliSeconds !== 'number') throw new Error('bad shape');
  return Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute, d.seconds, d.milliSeconds);
}

const SOURCES: TimeSource[] = [
  { id: 'timeapi', name: 'TimeAPI.io', url: 'timeapi.io', fetch: fromTimeApi },
  { id: 'worldtime', name: 'WorldTimeAPI', url: 'worldtimeapi.org', fetch: fromWorldTimeApi },
  { id: 'currentmillis', name: 'CurrentMillis', url: 'currentmillis.com', fetch: fromCurrentMillis },
  { id: 'utc', name: 'UTC 标准时间', url: 'timeapi.io · UTC', fetch: fromUtcApi },
];

export async function GET() {
  const serverNow = Date.now();

  const results = await Promise.all(
    SOURCES.map(async (source) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const ms = await source.fetch(controller.signal);
        return {
          id: source.id,
          name: source.name,
          url: source.url,
          ms,
          time: formatBeijing(ms),
          fromFallback: false,
        };
      } catch {
        // 取不到就如实用服务器时间兜底，并标注，不冒充该源的实时结果
        return {
          id: source.id,
          name: source.name,
          url: source.url,
          ms: serverNow,
          time: formatBeijing(serverNow),
          fromFallback: true,
        };
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return NextResponse.json(
    {
      serverTime: formatBeijing(serverNow),
      sources: results,
      checkedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
