import { NextResponse } from 'next/server';

/**
 * 北京时间多源对时接口。
 * 服务端实时请求多个来源，全部来自网络：NowAPI 国家授时中心（需 K780 凭据）、
 * TimeAPI.io、UapiPro（uapis.cn）、接口盒子（apihz.cn）。
 * 各源独立超时；失败如实返回 ok:false，**不填本地时间兜底**——
 * 页面据此提示用户手动刷新，绝不拿本机时间冒充网络时间。
 * 凭据只从环境变量读，绝不写进代码或提交到仓库。
 * no-store：每次都要真实网络结果，绝不缓存。
 *
 * 精度说明：K780 / TimeAPI.io 提供毫秒；UapiPro / apihz 只到秒，
 * 用 precision:'s' 标注，由前端如实展示，不伪造毫秒位。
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
  /** 时间精度：ms = 精确到毫秒，s = 只到秒 */
  precision?: 'ms' | 's';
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

/**
 * UapiPro（uapis.cn）世界时间，完整地址 https://uapis.cn/api/v1/misc/worldtime
 * city 必填，固定 Asia/Shanghai。KEY 可选：未配置时不带 Authorization 走访客额度；
 * 配置了则按文档用 Authorization: Bearer uapi-... 鉴权。返回 timestamp_unix 只到秒。
 */
async function fromUapis(signal: AbortSignal): Promise<number> {
  const url = new URL('https://uapis.cn/api/v1/misc/worldtime');
  url.searchParams.set('city', 'Asia/Shanghai');
  const key = process.env.UAPI_KEY;
  const headers: Record<string, string> = {};
  // 仅在配置了有效 KEY 时才加鉴权头，否则按访客模式调用
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(url, { signal, cache: 'no-store', headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (d.code) throw new Error(d.message || d.code);
  const ts = Number(d.timestamp_unix);
  if (!Number.isFinite(ts)) throw new Error('bad timestamp_unix');
  return ts * 1000;
}

/**
 * 接口盒子（apihz.cn）北京时间，type=1 返回 Unix 秒级时间戳。
 * 文档标注公共 ID/KEY 免费无上限，允许直接用公共值；可用环境变量覆盖。
 */
async function fromApihz(signal: AbortSignal): Promise<number> {
  const url = new URL('https://cn.apihz.cn/api/time/getapi.php');
  url.searchParams.set('id', process.env.APIHZ_ID || '88888888');
  url.searchParams.set('key', process.env.APIHZ_KEY || '88888888');
  url.searchParams.set('type', '1');
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  if (d.code !== 200) throw new Error(d.msg || 'bad response');
  const ts = Number(d.msg);
  if (!Number.isFinite(ts)) throw new Error('bad timestamp');
  return ts * 1000;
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

type TimedSource = TimeSource & { precision: 'ms' | 's' };

const SOURCES: TimedSource[] = [
  { id: 'k780', name: '国家授时中心', url: 'k780.com · life.time', precision: 'ms', fetch: fromK780 },
  { id: 'timeapi', name: 'TimeAPI.io', url: 'timeapi.io', precision: 'ms', fetch: fromTimeApi },
  { id: 'uapis', name: 'UapiPro', url: 'uapis.cn · worldtime', precision: 's', fetch: fromUapis },
  { id: 'apihz', name: '接口盒子', url: 'apihz.cn · getapi', precision: 's', fetch: fromApihz },
];

export async function GET() {
  const results: SourceResult[] = await Promise.all(
    SOURCES.map(async (source) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const ms = await source.fetch(controller.signal);
        return { id: source.id, name: source.name, url: source.url, ok: true, ms, precision: source.precision };
      } catch (e) {
        const message = e instanceof Error ? e.message : '请求失败';
        return { id: source.id, name: source.name, url: source.url, ok: false, ms: null, precision: source.precision, error: message };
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
