'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  caringNote,
  describeWeather,
  fetchWeather,
  getLocation,
  windDirectionText,
  type WeatherData,
} from '@/lib/weather';

export default function WeatherPage() {
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 来源为个人主页时返回 /home，其余（导航首页 / 直接访问）返回 /
  const [fromHome, setFromHome] = useState(false);
  const hourlyRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; scrollLeft: number } | null>(null);

  // 鼠标横向滚轮 → 转成逐小时条的横向滚动（触屏本身可滑）
  const handleHourlyWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const el = hourlyRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  }, []);

  // 拖拽滚动
  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hourlyRef.current;
    if (!el) return;
    dragRef.current = { startX: e.clientX, scrollLeft: el.scrollLeft };
    el.setPointerCapture(e.pointerId);
  };
  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hourlyRef.current;
    if (!el || !dragRef.current) return;
    el.scrollLeft = dragRef.current.scrollLeft - (e.clientX - dragRef.current.startX);
  };
  const handleDragEnd = () => { dragRef.current = null; };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loc = await getLocation();
      const w = await fetchWeather(loc.lat, loc.lon, loc.place);
      setData(w);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败，请重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 判断来源页面（客户端读取，避免 SSR 水合不一致）
  // 优先用 sessionStorage 标记（Next 客户端软导航时 document.referrer 不会更新），referrer 兜底
  useEffect(() => {
    try {
      const marked = sessionStorage.getItem('weatherFrom');
      if (marked) {
        setFromHome(marked === 'home');
        sessionStorage.removeItem('weatherFrom');
        return;
      }
    } catch {
      /* 忽略 */
    }
    try {
      const ref = document.referrer;
      if (ref) {
        const path = new URL(ref).pathname.replace(/\/$/, '');
        setFromHome(path === '/home');
      }
    } catch {
      /* 无效 referrer 默认返回导航首页 */
    }
  }, []);

  const now = data ? describeWeather(data.current.weatherCode) : null;
  const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 text-white px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl">
        {/* 顶部 */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href={fromHome ? '/home' : '/'}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-white/80 transition hover:border-sky-400/40 hover:text-white"
          >
            <i className={`fa-solid ${fromHome ? 'fa-user' : 'fa-house'}`} />
            {fromHome ? '返回个人主页' : '返回导航首页'}
          </Link>
          <button
            onClick={load}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-white/80 transition hover:border-sky-400/40 hover:text-white"
          >
            <i className={`fa-solid fa-rotate-right ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>

        {loading && !data && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center text-white/60">
            <i className="fa-solid fa-cloud-sun text-4xl animate-pulse" />
            <p className="mt-4">正在获取天气…</p>
          </div>
        )}

        {error && !data && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-10 text-center">
            <p className="text-rose-200">{error}</p>
            <button
              onClick={load}
              className="mt-4 rounded-lg border border-white/20 bg-white/10 px-5 py-2 text-sm hover:bg-white/20"
            >
              重试
            </button>
          </div>
        )}

        {data && now && (
          <div className="space-y-5">
            {/* 当前天气主卡 */}
            <section className="relative overflow-hidden rounded-3xl border border-white/15 bg-white/10 p-8 backdrop-blur-xl shadow-2xl">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-400/20 blur-3xl" />
              <div className="relative flex flex-wrap items-center justify-between gap-6">
                <div>
                  <p className="text-white/60 text-sm">
                    <i className="fa-solid fa-location-dot mr-1.5" />
                    {data.place}
                  </p>
                  <div className="mt-2 flex items-end gap-4">
                    <span className="text-7xl font-light leading-none">{data.current.temperature}°</span>
                    <span className="mb-2 text-2xl">{now.icon}</span>
                  </div>
                  <p className="mt-2 text-xl text-white/90">{now.text}</p>
                  <p className="mt-1 text-sm text-white/50">
                    体感 {data.current.apparentTemperature}° · 更新于 {data.current.time.slice(11, 16)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">体感温度</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.apparentTemperature}°</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">相对湿度</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.humidity}%</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">露点</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.dewPoint}°</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">降水量</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.precipitation} <span className="text-xs font-normal text-white/50">mm</span></p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">风速 / 风向</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.windSpeed} <span className="text-xs font-normal text-white/50">km/h · {windDirectionText(data.current.windDirection)}风</span></p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">阵风</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.windGusts} <span className="text-xs font-normal text-white/50">km/h</span></p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">气压</p>
                    <p className="mt-1 text-xl font-semibold">{data.current.pressure} <span className="text-xs font-normal text-white/50">hPa</span></p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-white/50 text-xs">能见度 / 云量</p>
                    <p className="mt-1 text-xl font-semibold">{(data.current.visibility / 1000).toFixed(1)} <span className="text-xs font-normal text-white/50">km · 云 {data.current.cloudCover}%</span></p>
                  </div>
                </div>
              </div>
            </section>

            {/* 逐小时 */}
            <section className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">
              <h2 className="mb-4 text-sm font-semibold text-white/70">
                <i className="fa-regular fa-clock mr-2" />
                未来 24 小时
              </h2>
              <div
                ref={hourlyRef}
                onWheel={handleHourlyWheel}
                onPointerDown={handleDragStart}
                onPointerMove={handleDragMove}
                onPointerUp={handleDragEnd}
                onPointerCancel={handleDragEnd}
                className="flex cursor-grab gap-3 overflow-x-auto pb-3 active:cursor-grabbing [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.25)_transparent] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/25"
              >
                {data.hourly.map((h, i) => {
                  const d = describeWeather(h.code);
                  return (
                    <div
                      key={`${h.time}-${i}`}
                      className="min-w-[76px] shrink-0 rounded-xl border border-white/10 bg-white/5 p-3 text-center"
                    >
                      <p className="text-xs text-white/50">{h.time}</p>
                      <p className="my-1.5 text-2xl">{d.icon}</p>
                      <p className="text-sm font-semibold">{h.temp}°</p>
                      <p className="mt-1 text-[10px] text-sky-300/80">
                        <i className="fa-solid fa-umbrella mr-0.5" />{h.rainChance}%
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 未来 7 天 */}
            <section className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">
              <h2 className="mb-4 text-sm font-semibold text-white/70">
                <i className="fa-regular fa-calendar mr-2" />
                未来 7 天
              </h2>
              <div className="space-y-1">
                {data.daily.map((d, i) => {
                  const w = describeWeather(d.code);
                  const date = new Date(d.date + 'T00:00:00');
                  const allMin = Math.min(...data.daily.map((x) => x.min));
                  const allMax = Math.max(...data.daily.map((x) => x.max));
                  const span = allMax - allMin || 1;
                  const left = ((d.min - allMin) / span) * 100;
                  const width = ((d.max - d.min) / span) * 100;
                  // 首屏可见的前两行直接展开；其余滚动进入视口时再渐显展开，避免首帧 IntersectionObserver 未触发导致空白
                  const barAnimation = i < 2
                    ? {
                        initial: { width: 0, opacity: 0 },
                        animate: { width: `${Math.max(width, 6)}%`, opacity: 1 },
                        transition: { duration: 0.7, delay: i * 0.08, ease: 'easeOut' as const },
                      }
                    : {
                        initial: { width: 0, opacity: 0 },
                        whileInView: { width: `${Math.max(width, 6)}%`, opacity: 1 },
                        viewport: { once: true, amount: 0.6 },
                        transition: { duration: 0.7, delay: i * 0.08, ease: 'easeOut' as const },
                      };
                  return (
                    <div
                      key={d.date}
                      className="rounded-lg px-3 py-2.5 transition hover:bg-white/5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="w-16 text-sm text-white/80">
                          {i === 0 ? '今天' : dayNames[date.getDay()]}
                        </span>
                        <span className="w-8 text-center text-xl">{w.icon}</span>
                        <span className="flex-1 px-3">
                          <span className="relative block h-1.5 rounded-full bg-white/10">
                            <motion.span
                              className="absolute top-0 h-1.5 rounded-full bg-gradient-to-r from-sky-400 to-orange-400"
                              style={{ left: `${left}%` }}
                              {...barAnimation}
                            />
                          </span>
                        </span>
                        <span className="w-24 text-right text-sm">
                          <span className="text-white/50">{d.min}°</span>
                          <span className="mx-1.5 text-white/30">/</span>
                          <span className="font-semibold">{d.max}°</span>
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-4 pl-16 text-[11px] text-white/40">
                        <span><i className="fa-solid fa-umbrella mr-1 text-sky-300/70" />{d.rainChance}%</span>
                        <span><i className="fa-solid fa-sun mr-1 text-amber-300/70" />UV {d.uvIndex}</span>
                        <span><i className="fa-solid fa-wind mr-1" />{d.windMax} km/h</span>
                        {i === 0 && d.sunrise && (
                          <span className="ml-auto">
                            <i className="fa-solid fa-arrow-up mr-1 text-orange-300/70" />{d.sunrise.slice(11, 16)}
                            <i className="fa-solid fa-arrow-down mx-1 text-indigo-300/70" />{d.sunset.slice(11, 16)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 生活提示 */}
            <section className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl">
              <h2 className="mb-4 text-sm font-semibold text-white/70">
                <i className="fa-solid fa-lightbulb mr-2 text-amber-300" />
                生活提示
              </h2>
              <p className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                <i className="fa-regular fa-heart text-rose-300" />
                {caringNote(data.current.temperature, data.current.weatherCode)}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50">穿衣建议</p>
                  <p className="mt-1 text-sm text-white/90">
                    {data.current.temperature >= 30
                      ? '天气炎热，建议短袖短裤，注意防暑补水。'
                      : data.current.temperature >= 22
                        ? '温暖舒适，一件短袖或薄长袖就够。'
                        : data.current.temperature >= 15
                          ? '微凉，建议加一件薄外套。'
                          : data.current.temperature >= 8
                            ? '偏冷，建议穿外套并注意保暖。'
                            : '很冷，记得穿厚外套、围巾和手套。'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50">紫外线</p>
                  <p className="mt-1 text-sm text-white/90">
                    {data.daily[0]?.uvIndex >= 8
                      ? '紫外线很强，外出务必涂防晒、戴帽子，尽量避免长时间暴晒。'
                      : data.daily[0]?.uvIndex >= 5
                        ? '紫外线较强，外出建议涂防晒或打遮阳伞。'
                        : '紫外线不强，正常户外活动即可。'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50">出行建议</p>
                  <p className="mt-1 text-sm text-white/90">
                    {data.current.precipitation > 0 || data.hourly.some((h) => h.rainChance >= 60)
                      ? '近期有降雨可能，出门记得带伞。'
                      : data.current.windSpeed >= 30
                        ? '风比较大，注意防风，骑行请放慢速度。'
                        : '天气状况良好，适合出门活动。'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-white/50">今日温差</p>
                  <p className="mt-1 text-sm text-white/90">
                    最低 {data.daily[0]?.min}°，最高 {data.daily[0]?.max}°，温差 {(data.daily[0]?.max ?? 0) - (data.daily[0]?.min ?? 0)}°。
                    {(data.daily[0]?.max ?? 0) - (data.daily[0]?.min ?? 0) >= 10
                      ? '早晚凉中午热，建议洋葱式穿衣方便增减。'
                      : '全天温度比较平稳。'}
                  </p>
                </div>
              </div>
            </section>

            <p className="text-center text-xs text-white/30">
              数据来源 Open-Meteo · 定位失败时显示深圳罗湖
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
