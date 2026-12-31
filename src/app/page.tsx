'use client';

import { useEffect, useRef, useState } from 'react';
import Background from '@/components/Background';
import StatisticsModal from '@/components/StatisticsModal';
import ListLayout from '@/components/home/ListLayout';
import RingLayout from '@/components/home/RingLayout';
import VersionDialog from '@/components/home/VersionDialog';
import NextVersionDialog from '@/components/home/NextVersionDialog';
import MobileDesktopHint from '@/components/home/MobileDesktopHint';
import MobileNoticeDialog from '@/components/home/MobileNoticeDialog';
import MobileBlockNotice from '@/components/home/MobileBlockNotice';
import ChristmasTree from '@/components/home/ChristmasTree';
import PhoneHome from '@/components/home/PhoneHome';
import NewUserGuide, { NEW_USER_GUIDE_KEY } from '@/components/home/NewUserGuide';
import { useIsPhone } from '@/features/music/useIsPhone';
import { PHONE_RULE } from '@/features/music/phone';
import './home-phone.css';
import { isMobileDevice } from '@/components/home/useIsMobile';
import { generateRandomStatsData, type WebsiteStats } from '@/lib/utils';
import { toast } from 'sonner';
import { caringNote, fetchWeather, getLocation } from '@/lib/weather';

type LayoutMode = 'ring' | 'list';

export default function PortalHome() {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('ring');
  const [ready, setReady] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  // 手机（和音乐、影视页用的是同一条判断）：换成手机桌面式的新布局，不再用列表
  const phone = useIsPhone();
  // 用户手动切过布局时尊重选择：手机默认列表，但点切换按钮仍能进圆环
  const [forceRing, setForceRing] = useState(false);
  const [ringWarnOpen, setRingWarnOpen] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [showNextModal, setShowNextModal] = useState(false);
  const [showNewUserGuide, setShowNewUserGuide] = useState(false);
  const [statsData, setStatsData] = useState<WebsiteStats[]>([]);
  const [dynamicNumber, setDynamicNumber] = useState(0);

  useEffect(() => {
    // 布局偏好与视口能力只能在客户端读取，避免 SSR/hydration 不一致
    const stored = localStorage.getItem('portalLayout');
    if (stored === 'list' || stored === 'ring') setLayoutMode(stored);

    // 圆环需要足够的宽与高：手机竖屏(<768 宽)和横屏/矮屏(<560 高)都退化成列表。
    // 节点最多 22 个，矮屏上弧长不足会压字（CSS 里那套间距是按 17 节点算的）。
    const query = window.matchMedia('(max-width: 767px), (max-height: 559px)');
    const syncViewport = () => setIsCompact(query.matches);
    syncViewport();
    query.addEventListener('change', syncViewport);

    setReady(true);
    return () => query.removeEventListener('change', syncViewport);
  }, []);

  useEffect(() => {
    // 生成统计数据并持久化
    localStorage.removeItem('websiteStatsData');
    const newData = generateRandomStatsData();
    localStorage.setItem('websiteStatsData', JSON.stringify(newData));
    setStatsData(newData);
  }, []);

  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(NEW_USER_GUIDE_KEY) === '1'; } catch { /* 隐私模式下忽略 */ }
    if (seen) return;

    let cancelled = false;
    let revealed = false;
    let timer = 0;
    let observer: MutationObserver | null = null;
    const reveal = () => {
      if (cancelled || revealed) return;
      try {
        if (localStorage.getItem(NEW_USER_GUIDE_KEY) === '1') {
          observer?.disconnect();
          return;
        }
      } catch { /* 隐私模式下忽略 */ }
      // 不让新手引导盖住手机说明、新年祝福等已经打开的弹窗。
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      revealed = true;
      observer?.disconnect();
      window.clearTimeout(timer);
      setShowNewUserGuide(true);
    };
    // 新年祝福等弹窗可能一直开着；等它真正关闭后再接新手引导，而不是几次重试后就放弃。
    observer = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reveal, 180);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    timer = window.setTimeout(reveal, 1400);
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // 每次进入导航系统首页弹一次天气提示（温度 + 关怀语 + 跳转天气页按钮），显示 5 秒
  const weatherToastFired = useRef(false);
  useEffect(() => {
    if (weatherToastFired.current) return;
    weatherToastFired.current = true;
    let cancelled = false;
    (async () => {
      try {
        const loc = await getLocation();
        const w = await fetchWeather(loc.lat, loc.lon, loc.place);
        if (cancelled) return;
        toast.custom(
          (id) => (
            <div className="relative flex w-[340px] max-w-[calc(100vw-2rem)] items-center gap-3 overflow-hidden rounded-xl border border-sky-400/30 bg-slate-900/95 px-4 py-3 pb-4 text-white shadow-2xl shadow-black/40 backdrop-blur-xl">
              <span className="text-3xl">🌤️</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-sky-100">
                  {w.place} · {w.current.temperature}°C
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-white/70">
                  {caringNote(w.current.temperature, w.current.weatherCode)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  toast.dismiss(id);
                  window.location.href = '/weather';
                }}
                className="shrink-0 rounded-lg border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/35"
              >
                查看天气
              </button>
              {/* 底部 5 秒倒计时进度条 */}
              <span className="weather-toast-countdown absolute bottom-0 left-0 h-[3px] w-full origin-left bg-gradient-to-r from-sky-400 to-cyan-300" />
            </div>
          ),
          // 手机版的顶上是标题栏和搜索条，天气卡放到下面、底坞的上方
          { duration: 5000, position: window.matchMedia(PHONE_RULE).matches ? 'bottom-center' : 'top-right' }
        );
      } catch {
        // 天气是附加提示，失败静默，不影响首页
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const duration = 2000;
    const targetNumber = Math.floor(Math.random() * 1000) + 500;
    const startTime = Date.now();
    let frame = 0;

    const updateNumber = () => {
      const progress = Math.min((Date.now() - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setDynamicNumber(Math.floor(easedProgress * targetNumber));
      if (progress < 1) frame = requestAnimationFrame(updateNumber);
    };

    updateNumber();
    return () => cancelAnimationFrame(frame);
  }, []);

  // 真正应用布局（跳过确认后调用）
  const applyLayout = (mode: LayoutMode) => {
    setLayoutMode(mode);
    setForceRing(mode === 'ring');
    localStorage.setItem('portalLayout', mode);
    // 切换提示改到左下角：顶部中央的 toast 会压住列表/圆环的大标题，
    // 右上角又是天气卡，只有左下角是空的。手机/矮屏仍不弹，免得挡住内容。
    if (!window.matchMedia('(max-width: 767px), (max-height: 559px)').matches) {
      toast(mode === 'list' ? '已切换到旧版列表布局，可在右下角切回' : '已切换到圆环布局，可在右下角切回', {
        position: 'bottom-left',
      });
    }
  };

  const switchLayout = (mode: LayoutMode) => {
    // 手机上切圆环前先警告：窗口偏差很大，建议电脑版 / 桌面版
    if (mode === 'ring' && isMobileDevice()) {
      setRingWarnOpen(true);
      return;
    }
    applyLayout(mode);
  };

  const sharedProps = {
    dynamicNumber,
    onOpenStats: () => setShowStatsModal(true),
    onOpenVersion: () => setShowVersionModal(true),
    onOpenNextPreview: () => setShowNextModal(true),
    onOpenGuide: () => setShowNewUserGuide(true),
  };

  // 窄屏/矮屏默认用列表；但用户手动切到圆环时以选择为准（刷新后回到默认列表）
  const renderRing = layoutMode === 'ring' && (!isCompact || forceRing);

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <Background />
      {/* 手机浏览器提示：可关闭；开启浏览器「访问桌面版」后 UA 变化，提示自动消失。
          手机版首页已经适配好，就不再劝人家去用电脑版了（受限的服务点的时候另有说明） */}
      {!phone && <MobileDesktopHint />}

      {phone ? (
        <PhoneHome dynamicNumber={dynamicNumber} onOpenStats={sharedProps.onOpenStats} onOpenGuide={sharedProps.onOpenGuide} />
      ) : !ready ? (
        // 布局偏好只能在客户端读取，先用静态骨架占位，避免首屏跳变
        <div className="portal-ring-page" aria-busy="true">
          <div className="portal-ring-stage">
            <span className="portal-orbit portal-orbit--track" aria-hidden="true" />
            <div className="portal-ring-core">
              <span className="portal-core-halo" aria-hidden="true" />
              <p className="portal-core-eyebrow">Unified Portal</p>
              <h1 className="portal-core-title">LYJY导航系统</h1>
              <span className="portal-core-rule" aria-hidden="true" />
              <p className="portal-core-desc">正在载入导航…</p>
            </div>
          </div>
          {/* 手机上脚本还没跑起来的时候，按手机桌面的样子占位；电脑上看不到这一块 */}
          <div className="ph-skel" aria-hidden="true">
            <div className="ph-skel-brand" />
            <div className="ph-skel-search" />
            <div className="ph-skel-grid">
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} className="ph-skel-tile" style={{ '--i': i } as React.CSSProperties}>
                  <i />
                  <b />
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : renderRing ? (
        <RingLayout {...sharedProps} onSwitchLayout={() => switchLayout('list')} />
      ) : (
        <ListLayout {...sharedProps} onSwitchLayout={() => switchLayout('ring')} />
      )}

      <StatisticsModal isOpen={showStatsModal} onClose={() => setShowStatsModal(false)} data={statsData} />
      <VersionDialog open={showVersionModal} onOpenChange={setShowVersionModal} />
      {/* 全站唯一的「仅电脑版可访问」提示：所有灰显入口被点中时统一弹这一个 */}
      <MobileBlockNotice />
      <MobileNoticeDialog
        open={ringWarnOpen}
        title="手机版圆环显示偏差"
        message="手机版访问圆环，窗口显示会出现严重偏差，强烈建议使用电脑版或访问桌面版。"
        primaryLabel="取消，继续用列表"
        onPrimary={() => setRingWarnOpen(false)}
        secondaryLabel="仍要切换圆环"
        onSecondary={() => { setRingWarnOpen(false); applyLayout('ring'); }}
        onClose={() => setRingWarnOpen(false)}
      />
      <NextVersionDialog open={showNextModal} onOpenChange={setShowNextModal} />
      <NewUserGuide open={showNewUserGuide} onOpenChange={setShowNewUserGuide} />
      <ChristmasTree />
    </div>
  );
}
