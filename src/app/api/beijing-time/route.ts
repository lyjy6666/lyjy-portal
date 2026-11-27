import { NextResponse } from 'next/server';

/**
 * 北京时间四源对时接口。
 * 四个来源全部在服务端实时请求：NowAPI 国家授时中心（需 K780_APPKEY/K780_SIGN）、
 * TimeAPI.io、WorldTimeAPI、CurrentMillis。
 * 每个源独立超时；失败就如实返回 ok:false，**不填本地时间兜底**——
 * 页面据此提示用户手动刷新，绝不拿本机时间冒充网络时间。
 * 凭据只从环境变量读，绝不写进代码或提交到仓库。
 * no-store：每次都要真实网络结果，绝不缓存。
 */

const TIMEOUT_MS = 4000;

type TimeSource = {
  id: string;
  name: string;
  url: string;
  fetch: (signal: AbortSignal) => Promise<number>;
};

type SourceResult = {
  id: string;
  name: string;
  url: string;
  ok: boolean;
  ms: number | null;
  error?: string;
};

/** 从 timeapi.io 的 Asia/Shanghai 结构里取毫秒 */
async function fromTimeApi(signal: AbortSignal): Promise<number> {
  const res = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=Asia%2FShanghai', {
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (typeof d.year !== 'number' || typeof d.milliSeconds !== 'number') throw new Error('bad shape');
  return Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute, d.seconds) + d.milliSeconds - 8 * 60 * 60 * 1000;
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

/** NowAPI（k780）标准北京时间，接口 509 / life.time，与国家授时中心同步 */
async function fromK780(signal: AbortSignal): Promise<number> {
  const appkey = process.env.K780_APPKEY;
  const sign = process.env.K780_SIGN;
  if (!appkey || !sign) throw new Error('凭据未配置');
  const url = new URL('https://sapi.k780.com/');
  url.searchParams.set('app', 'life.time');
  url.searchParams.set('appkey', appkey);
  url.searchParams.set('sign', sign);
  url.searchParams.set('format', 'json');
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (d.success !== '1' || !d.result?.timestamp_ms) throw new Error(d.msg || 'bad response');
  const ms = Number(d.result.timestamp_ms);
  if (!Number.isFinite(ms)) throw new Error('bad timestamp_ms');
  return ms;
}

const SOURCES: TimeSource[] = [
  { id: 'k780', name: '国家授时中心', url: 'k780.com · life.time', fetch: fromK780 },
  { id: 'timeapi', name: 'TimeAPI.io', url: 'timeapi.io', fetch: fromTimeApi },
  { id: 'worldtime', name: 'WorldTimeAPI', url: 'worldtimeapi.org', fetch: fromWorldTimeApi },
  { id: 'currentmillis', name: 'CurrentMillis', url: 'currentmillis.com', fetch: fromCurrentMillis },
];

export async function GET() {
  const results: SourceResult[] = await Promise.all(
    SOURCES.map(async (source) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const ms = await source.fetch(controller.signal);
        return { id: source.id, name: source.name, url: source.url, ok: true, ms };
      } catch (e) {
        const message = e instanceof Error ? e.message : '请求失败';
        return { id: source.id, name: source.name, url: source.url, ok: false, ms: null, error: message };
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return NextResponse.json(
    {
      sources: results,
      checkedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
