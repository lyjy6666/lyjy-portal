'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChartLine, Compass, Headset, List, Sparkles } from 'lucide-react';
import { servicesFor, type ServiceItem } from '@/data/services';
import { useIsMobile } from './useIsMobile';
import { isMobileLimited, mobileLimitText, notifyMobileBlocked } from './mobileGuard';
import { isNavigable } from '@/lib/serviceNav';
import { ServiceAction, ServiceBadges, ServiceIcon, accentStyle } from './shared';
import { useServiceNav } from './useServiceNav';
import { useAlertSeen } from './useAlertSeen';
import { markAlertSeen } from '@/lib/portalAlert';
import { CURRENT_VERSION } from '@/components/home/VersionDialog';
import AnniversaryCountdown from './AnniversaryCountdown';
import AuthEntry from './AuthEntry';

import MoeIcpBadge from '../../components/MoeIcpBadge';

type ListLayoutProps = {
  dynamicNumber: number;
  onOpenStats: () => void;
  onOpenVersion: () => void;
  onSwitchLayout: () => void;
  onOpenNextPreview: () => void;
  onOpenGuide: () => void;
};

const colorClasses: Record<string, { bg: string; border: string; text: string; from: string; btn: string; hover: string }> = {
  blue: { bg: 'from-blue-600/20 to-blue-600/10', border: 'border-blue-500/30', text: 'text-blue-400', from: 'bg-blue-500/20', btn: 'bg-blue-600', hover: 'rgba(59, 130, 246, 0.6)' },
  purple: { bg: 'from-purple-600/20 to-purple-600/10', border: 'border-purple-500/30', text: 'text-purple-400', from: 'bg-purple-500/20', btn: 'bg-purple-600', hover: 'rgba(139, 92, 246, 0.6)' },
  indigo: { bg: 'from-indigo-600/20 to-indigo-600/10', border: 'border-indigo-500/30', text: 'text-indigo-400', from: 'bg-indigo-500/20', btn: 'bg-indigo-600', hover: 'rgba(99, 102, 241, 0.6)' },
  cyan: { bg: 'from-cyan-600/20 to-cyan-600/10', border: 'border-cyan-500/30', text: 'text-cyan-400', from: 'bg-cyan-500/20', btn: 'bg-cyan-600', hover: 'rgba(6, 182, 212, 0.6)' },
  green: { bg: 'from-green-600/20 to-green-600/10', border: 'border-green-500/30', text: 'text-green-400', from: 'bg-green-500/20', btn: 'bg-green-600', hover: 'rgba(16, 185, 129, 0.6)' },
  orange: { bg: 'from-orange-600/20 to-orange-600/10', border: 'border-orange-500/30', text: 'text-orange-400', from: 'bg-orange-500/20', btn: 'bg-orange-600', hover: 'rgba(245, 158, 11, 0.6)' },
  pink: { bg: 'from-pink-600/20 to-pink-600/10', border: 'border-pink-500/30', text: 'text-pink-400', from: 'bg-pink-500/20', btn: 'bg-pink-600', hover: 'rgba(236, 72, 153, 0.6)' },
  red: { bg: 'from-red-600/20 to-red-600/10', border: 'border-red-500/30', text: 'text-red-400', from: 'bg-red-500/20', btn: 'bg-red-600', hover: 'rgba(239, 68, 68, 0.6)' },
  yellow: { bg: 'from-yellow-600/20 to-yellow-600/10', border: 'border-yellow-500/30', text: 'text-yellow-400', from: 'bg-yellow-500/20', btn: 'bg-yellow-600', hover: 'rgba(234, 179, 8, 0.6)' },
};

function ServiceRow({ service, categoryId, mobile }: { service: ServiceItem; categoryId?: string; mobile: boolean }) {
  const c = colorClasses[service.color] ?? colorClasses.blue;
  // 手机版受限：趣味应用全部置灰；产品下载里除「有安卓版」的 AI 聊天外，Windows 程序全部置灰
  const limited = isMobileLimited(service, mobile, categoryId);
  const limitText = mobileLimitText(service);
  const open = useServiceNav();
  const navigable = isNavigable(service);
  const { mounted, seen } = useAlertSeen(service.id, Boolean(service.alert));
  // 灰显项封死：整行点击、键盘、右侧按钮都只弹说明，不跳转
  const block = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    notifyMobileBlocked(service);
  };

  return (
    <motion.div whileHover={{ scale: 1.02, borderColor: c.hover }} whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}>
      <div
        // 整行都可点击，和圆环「点圆圈即进入」保持一致。
        // 行内已有按钮/链接时让它们自己处理，避免双跳转。
        role={navigable ? 'button' : undefined}
        tabIndex={navigable ? 0 : undefined}
        data-guide-target={service.id}
        onClick={(e) => {
          if (!navigable) return;
          if ((e.target as HTMLElement).closest('a, button')) return;
          if (limited) { notifyMobileBlocked(service); return; }
          if (service.alert) markAlertSeen(service.id);
          open(service);
        }}
        onKeyDown={(e) => {
          if (!navigable) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (limited) { notifyMobileBlocked(service); return; }
            open(service);
          }
        }}
        className={`flex h-full w-full flex-col items-stretch gap-2 py-3.5 px-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 bg-gradient-to-r ${c.bg} border ${c.border} rounded-lg overflow-hidden backdrop-blur-sm ${
          navigable ? 'cursor-pointer' : ''
        }`}
      >
        <div className="flex w-full min-w-0 flex-1 items-center gap-2.5 sm:w-auto">
          <div className={`relative w-9 h-9 rounded-full ${c.from} flex items-center justify-center ${c.text} flex-shrink-0`}>
            <ServiceIcon icon={service.icon} size={16} />
            {service.alert && mounted && !seen && (
              <span className="portal-node-alert" title={service.alert} aria-label={service.alert}>
                !
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="line-clamp-2 break-words text-base font-medium text-white">{service.name}</span>
              <ServiceBadges service={service} />
            </div>
            <span className="mt-0.5 line-clamp-2 break-words text-sm leading-relaxed text-slate-400/90 sm:text-xs">{service.desc}</span>
            {limited && <span className="mt-0.5 text-[10px] leading-tight text-amber-300/90">{limitText}</span>}
          </div>
        </div>
        <div className="ml-1 flex w-full shrink-0 flex-row justify-end gap-1 sm:w-auto sm:flex-col sm:items-end">
          {service.soon || service.unavailable ? (
            <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${limited ? "bg-slate-600/70 text-slate-300" : "bg-slate-500/60 text-slate-300"}`}>
              {service.unavailable ? '已下线' : '筹备中'}
            </span>
          ) : service.pro ? (
            <a
              href={limited ? undefined : service.pro.href}
              aria-disabled={limited || undefined}
              data-mobile-limited={limited || undefined}
              onClick={limited ? block : undefined}
              className={`${c.btn} inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs text-white`}
            >
              <Sparkles size={12} /> {service.pro.label}
            </a>
          ) : (
            <ServiceAction service={service} className={`${limited ? "bg-slate-600/80 text-slate-300" : `${c.btn} text-white`} inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs`} />
          )}
          {service.upgradeHref && (
            <a
              href={limited ? undefined : service.upgradeHref}
              aria-disabled={limited || undefined}
              data-mobile-limited={limited || undefined}
              onClick={limited ? block : undefined}
              className="text-[10px] text-slate-500 hover:text-slate-300"
            >
              {service.oldLabel ?? '返回旧版'}
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export default function ListLayout({ dynamicNumber, onOpenStats, onOpenVersion, onSwitchLayout, onOpenNextPreview, onOpenGuide }: ListLayoutProps) {
  const mobile = useIsMobile();
  const { categories } = useMemo(() => servicesFor(), []);
  const [decorationChars, setDecorationChars] = useState<string[]>([]);
  const [decorationStyles, setDecorationStyles] = useState<{ delay: string; duration: string; transform: string }[]>([]);

  useEffect(() => {
    // 装饰栏随机数据仅在客户端生成，避免 hydration 文本不匹配（React #418）
    const chars = Array.from({ length: 20 }, () => Math.random().toString(36).substring(2, 10));
    const styles = Array.from({ length: 20 }, (_, i) => ({
      delay: `${i * 0.1}s`,
      duration: `${5 + Math.random() * 3}s`,
      transform: `translateY(${Math.random() * 500}px)`,
    }));
    setDecorationChars(chars);
    setDecorationStyles(styles);
  }, []);

  // 内容**不能依赖入场动画才可见**：手机上 framer-motion 若因省电/低性能/reduced-motion
  // 没能跑完，opacity:0 会让整块服务卡片变成一片空白。这里只做位移+缩放滑入，
  // opacity 始终为 1；动画跑了有动感，没跑也照常显示。
  const fadeInUpVariant = {
    hidden: { opacity: 1, y: 20, scale: 0.95 },
    visible: (i: number) => ({ opacity: 1, y: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 100 + i * 20, damping: 10 - i * 0.5, delay: 0.2 + i * 0.1, duration: 0.5 } }),
  };

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen px-3 py-10 pb-16 z-10 sm:px-4 sm:py-12 [@media(max-height:559px)]:py-4!">
      <motion.div className="portal-top-badge hidden sm:flex [@media(max-height:559px)]:hidden! absolute top-8 right-8 bg-black/40 backdrop-blur-md px-4 py-2 rounded-lg border border-blue-500/50 text-blue-400 items-center gap-2" custom={1} initial="hidden" animate="visible" variants={fadeInUpVariant}>
        <span className="text-sm">系统运行中: {dynamicNumber}</span>
        <span aria-hidden="true" style={{ width: 12 }} />
        <span data-guide-target="auth" className="inline-flex"><AuthEntry /></span>
      </motion.div>

      <motion.div className="mb-12 text-center [@media(max-height:559px)]:mb-3!" custom={0} initial="hidden" animate="visible" variants={fadeInUpVariant}>
        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tighter text-white [@media(max-height:559px)]:text-2xl!">LYJY导航系统</h1>
        <motion.div className="mt-4 h-1 w-32 md:w-48 mx-auto bg-gradient-to-r from-blue-500 to-transparent rounded-full" initial={{ width: 0 }} animate={{ width: '12rem' }} transition={{ duration: 1, delay: 0.7 }} />
      </motion.div>

      <motion.div className="mb-8 w-full max-w-xl px-4 text-center [@media(max-height:559px)]:mb-3!" custom={2} initial="hidden" animate="visible" variants={fadeInUpVariant}>
        <div className="bg-black/30 backdrop-blur-sm border border-blue-500/30 rounded-lg p-4 shadow-lg shadow-blue-500/10 [@media(max-height:559px)]:p-2!">
          <p className="text-blue-100 text-base sm:text-lg font-light leading-relaxed">欢迎使用LYJY导航系统，请选择您需要访问的服务</p>
          <button type="button" onClick={onOpenGuide} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20">
            <Compass size={14} aria-hidden="true" />第一次来？30 秒新手引导
          </button>
        </div>
      </motion.div>

      <motion.div className="absolute -left-20 top-1/3 hidden lg:block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 1 }}>
        <div className="w-32 h-64 bg-gradient-to-b from-blue-500/10 to-transparent overflow-hidden">
          {decorationChars.map((char, i) => (
            <div key={i} className="portal-deco-char text-xs text-blue-400/30 font-mono whitespace-nowrap"
              style={{ animationDelay: decorationStyles[i]?.delay, animationDuration: decorationStyles[i]?.duration, transform: decorationStyles[i]?.transform }}>
              {char}
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div className="relative w-full min-w-0 max-w-4xl bg-gradient-to-br from-black/60 to-slate-900/60 backdrop-blur-lg rounded-2xl p-4 sm:p-6 md:p-8 [@media(max-height:559px)]:p-3! shadow-2xl border border-blue-500/30" custom={5} initial="hidden" animate="visible" variants={fadeInUpVariant}>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1IiBoZWlnaHQ9IjUiPgo8cmVjdCB3aWR0aD0iNSIgaGVpZ2h0PSI1IiBmaWxsPSIjMzY1YTg1MjAiPjwvcmVjdD4KPHBhdGggZD0iTTAgNUw1IDBaTTYgNEw0IDZaTS0xIDFMMSAtMVoiIHN0cm9rZT0iIzMwN2Y5ZDEwIiBzdHJva2Utd2lkdGg9IjEiPjwvcGF0aD4KPC9zdmc+')] opacity-30" />
        </div>
        <div className="space-y-6 relative">
          {categories.map((category, catIndex) => {
            const catColor = colorClasses[category.color] ?? colorClasses.blue;
            return (
              <motion.div key={category.id} custom={catIndex} initial="hidden" animate="visible" variants={fadeInUpVariant}>
                <div className="flex items-center gap-2 mb-3">
                  <div className={`w-7 h-7 rounded-lg ${catColor.from} flex items-center justify-center ${catColor.text}`}>
                    <ServiceIcon icon={category.icon} size={14} />
                  </div>
                  <h2 className={`text-sm font-semibold ${catColor.text} tracking-wide`}>{category.name}</h2>
                  <div className={`flex-1 h-px bg-gradient-to-r ${catColor.bg} opacity-50`}></div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {category.services.map((service) => (
                    <ServiceRow key={service.id} service={service} categoryId={category.id} mobile={mobile} />
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      <motion.div className="mt-16 mb-8 text-center [@media(max-height:559px)]:mt-6!" custom={6} initial="hidden" animate="visible" variants={fadeInUpVariant}>
        <button type="button" onClick={onOpenNextPreview} className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600/40 to-purple-600/40 backdrop-blur-md rounded-full shadow-lg border border-blue-500/30 text-white font-medium text-lg">
          <Sparkles size={18} />敬请期待更多功能
        </button>
        <div className="mt-3 [@media(max-height:559px)]:hidden!">
          <AnniversaryCountdown />
        </div>
      </motion.div>

      <footer className="relative mt-8 mb-20 text-center sm:mb-8">
        <div className="text-gray-400 text-sm bg-black/30 backdrop-blur-sm px-4 py-2 rounded-full border border-blue-500/20">
          <p>© 2026 LYJY导航系统 <span className="mx-2">|</span>{' '}
            <button type="button" onClick={onOpenVersion} className="relative text-blue-400 text-xs hover:text-blue-300 transition-colors underline-offset-2 hover:underline">
              {CURRENT_VERSION}
            </button>
            <MoeIcpBadge separator />
          </p>
        </div>
        {/* 手机端右上角徽标是 hidden sm:flex，登录入口在这里补一份 */}
        <div className="sm:hidden mt-4 flex justify-center">
          <span data-guide-target="auth" className="inline-flex"><AuthEntry /></span>
        </div>
      </footer>

      <div className="portal-fabs fixed bottom-4 left-4 right-4 z-40 flex flex-row justify-center gap-2 sm:left-auto sm:right-6 sm:flex-col [@media(max-height:559px)]:left-4! [@media(max-height:559px)]:right-4! [@media(max-height:559px)]:flex-row!" style={accentStyle('blue')}>
        <button type="button" onClick={onOpenStats} className="portal-fab" aria-label="查看网站统计数据"><ChartLine size={20} /></button>
        <button type="button" data-guide-target="help" onClick={() => window.open('/cs', '_blank')} className="portal-fab" aria-label="智能客服"><Headset size={20} /></button>
        <button type="button" data-guide-target="updates" onClick={onOpenVersion} className="portal-fab" aria-label="更新记录"><Sparkles size={20} /></button>
        <button type="button" onClick={onSwitchLayout} className="portal-fab" aria-label="切换圆环布局"><List size={20} /></button>
      </div>

      <div className="portal-online hidden sm:flex [@media(max-height:559px)]:hidden! fixed bottom-20 left-6 bg-black/30 backdrop-blur-sm px-3 py-1.5 rounded-full border border-blue-500/30 text-xs text-blue-400 flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
        <span>系统在线</span>
      </div>
    </div>
  );
}
