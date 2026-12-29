'use client';

import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { Apple, ArrowDownToLine, ArrowRight, AudioLines, BookOpen, Boxes, Brain, Clapperboard, Compass, Copy, Dice5, FilePen, Gamepad2, GraduationCap, House, Music, PackageOpen, RadioTower, Search, ShieldCheck, Sparkles, Star, Timer, Video, Wrench, PanelsTopLeft, Clock, MessageCircle, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { ServiceItem } from '@/data/services';
import { isSunset, sunsetLabel } from '@/lib/sunset';
import { resolveService } from '@/lib/serviceNav';
import { useIsMobile } from './useIsMobile';
import { isMobileLimited, mobileLimitText, notifyMobileBlocked } from './mobileGuard';
import { useServiceNav } from './useServiceNav';
import { GD_ENGLISH_INVITE_EVENT } from './InviteCodeDialog';

const icons: Record<string, LucideIcon> = {
  'fa-house-signal': House, 'fa-magnifying-glass-chart': Search,
  'fa-screwdriver-wrench': Wrench, 'fa-graduation-cap': GraduationCap,
  'fa-stopwatch': Timer, 'fa-microphone-lines': AudioLines,
  'fa-clapperboard': Clapperboard, 'fa-tower-cell': RadioTower,
  'fa-photo-film': Video, 'fa-clone': Copy, 'fa-apple-whole': Apple,
  'fa-dice': Dice5, 'fa-brain': Brain, 'fa-shield-halved': ShieldCheck,
  'fa-box-open': PackageOpen, 'fa-cubes-stacked': Boxes,
  'fa-window-restore': PanelsTopLeft, 'fa-compass': Compass,
  'fa-play': Clapperboard, 'fa-gamepad': Gamepad2, 'fa-download': ArrowDownToLine,
  'fa-file-pen': FilePen,
  'fa-clock': Clock, 'fa-comments': MessageCircle,
  // 后来新加的服务（番茄钟、免费音乐、GitHub Picks）的图标名之前没登记，一直显示成兜底的指南针
  'fa-book-open-reader': BookOpen, 'fa-music': Music, 'fa-star': Star,
};

export const accents: Record<string, string> = {
  blue: '#9abafa', purple: '#c4b5fd', indigo: '#a5b4fc', cyan: '#93c5da',
  green: '#96c9ae', orange: '#e4bb8a', pink: '#deb1cd', red: '#e6a7ab', yellow: '#d9cd95',
};
export function accentStyle(color: string): CSSProperties {
  return { '--service-accent': accents[color] ?? accents.blue } as CSSProperties;
}
export function ServiceIcon({ icon, size = 22 }: { icon: string; size?: number }) {
  const Icon = icons[icon] ?? Compass;
  return <Icon size={size} strokeWidth={1.5} aria-hidden="true" />;
}
export function ServiceAction({
  service,
  className = 'portal-enter',
}: {
  service: ServiceItem;
  className?: string;
}) {
  // 与圆环节点、列表整行共用同一个跳转入口，保证行为完全一致
  const open = useServiceNav();
  const target = resolveService(service);
  const limited = isMobileLimited(service, useIsMobile());

  if (target.mode === 'soon') {
    if (service.id === 'gd-english-speaking') {
      return (
        <button
          type="button"
          className={className}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            window.dispatchEvent(new Event(GD_ENGLISH_INVITE_EVENT));
          }}
        >
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            输入邀请码
            <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
          </span>
        </button>
      );
    }
    return <span className="portal-unavailable">{target.message ?? '正在筹备中，敬请期待'}</span>;
  }

  // 箭头必须与文字同行，否则窄卡片里 → 会被挤到下一行
  const content = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {target.label}
      <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
    </span>
  );

  // 手机版受限项彻底封死：连 <a href> 都不渲染。
  // 只要留着 href，中键 / 长按「在新标签打开」/ 复制链接就能绕过 onClick 拦截。
  if (limited) {
    return (
      <button
        type="button"
        className={className}
        aria-disabled="true"
        data-mobile-limited="true"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          notifyMobileBlocked(service);
        }}
      >
        {content}
      </button>
    );
  }

  // 正常项保留真实 <a href>：中键新标签、复制链接仍然可用；
  // 普通左键点击则统一交给 open()（内部还有一层设备兜底拦截）。
  return (
    <a
      className={className}
      href={target.href}
      target={target.mode === 'external' ? '_blank' : undefined}
      rel={target.mode === 'external' ? 'noopener noreferrer' : undefined}
      download={target.mode === 'download' || undefined}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open(service);
      }}
    >
      {content}
    </a>
  );
}
export function ServiceBadges({ service }: { service: ServiceItem }) {
  const badges = service.badge ? (Array.isArray(service.badge) ? service.badge : [service.badge]) : [];
  return <div className="portal-badges">{badges.map((badge) => <span key={badge}>{badge}</span>)}</div>;
}

/** Pro 版主按钮：首页面板和「查看详情」底部共用同一个 */
function ProMainButton({ service, limited, onBlocked }: {
  service: ServiceItem;
  limited: boolean;
  onBlocked: (e: ReactMouseEvent) => void;
}) {
  const pro = service.pro;
  if (!pro) return null;
  return limited ? (
    <button type="button" className="portal-pro-main" aria-disabled="true" data-mobile-limited="true" title={pro.hint ?? pro.label} onClick={onBlocked}>
      <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
      {pro.label}
    </button>
  ) : (
    <a className="portal-pro-main" href={pro.href} title={pro.hint ?? pro.label}>
      <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
      {pro.label}
    </a>
  );
}

/**
 * 服务入口组。
 *
 * 有 Pro 版时：Pro 版做成最醒目的主按钮，原版退到下方做次级入口，并标注关停日期；
 * 一旦过了 sunset 日期，原版自动停用（按钮保留、置灰、不可进入），只留 Pro 版。
 * 没有 Pro 版时退化为普通主入口，保持原样。
 *
 * 例外：pro.note 有值的服务（作业系统）首页面板上只留主按钮 + 这行小字，
 * 其它版本不在这里摆，统一收进「查看详情」抽屉（见 ServiceVersions）。
 *
 * inDetail：这份入口组在「查看详情」抽屉里。原版已关停的提示只在那里出现，
 * 首页面板上不留（搜索页、格式转换工具箱）。
 */
export function ServiceEntries({ service, inline = false, hideOriginal = false, inDetail = false }: {
  service: ServiceItem;
  inline?: boolean;
  hideOriginal?: boolean;
  inDetail?: boolean;
}) {
  const pro = service.pro;
  const limited = isMobileLimited(service, useIsMobile());

  // 中心详情面板里的入口同样不能留 href，否则长按/中键能绕过点击拦截。
  const onBlocked = (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    notifyMobileBlocked(service);
  };

  if (!pro) {
    return (
      <div className="portal-entries">
        <ServiceAction service={service} className={limited ? 'portal-enter bg-slate-600! text-slate-300!' : undefined} />
        {limited && <span className="mt-1 max-w-[14rem] text-center text-[10px] leading-tight text-amber-300/90">{mobileLimitText(service)}</span>}
      </div>
    );
  }

  const sunset = isSunset(service);
  const soon = Boolean(service.soon || service.unavailable);
  const oldHref = service.oldUrl ?? service.url;
  // 已关停的服务只保留「原版已关停」这一个置灰入口，不再叠一行「请使用 Pro 版」；
  // 两版并存的服务（作业系统）才显示 oldNote。
  const metaNote = sunset ? '' : (service.oldNote ?? sunsetLabel(service));
  const cls = `portal-entries ${inline ? 'portal-entries--inline' : ''}`;

  // 首页面板上只留主按钮 + 一行小字：其它版本在「查看详情」里选
  if (pro.note) {
    return (
      <div className={cls}>
        <ProMainButton service={service} limited={limited} onBlocked={onBlocked} />
        <p className="portal-old-note portal-entry-note">{pro.note}</p>
      </div>
    );
  }

  // 首页圆环的「隐藏已关停/筹备中」开关开启时，只保留 Pro 版主按钮，
  // 把已关停原版的入口（「进入原版」/「原版已关停」）收起来，但不影响 Pro 版本身。
  if (hideOriginal) {
    return (
      <div className={cls}>
        <ProMainButton service={service} limited={limited} onBlocked={onBlocked} />
      </div>
    );
  }

  return (
    <div className={cls}>
      {/* 第一层：Pro 版主按钮，唯一醒目元素 */}
      <ProMainButton service={service} limited={limited} onBlocked={onBlocked} />

      {/* 第二层：原版入口与说明合并成同一行，不再各占一行把面板撑高。
          原版已关停的整个第二层只在「查看详情」里出现 */}
      {(inDetail || !sunset) && (
        <div className="portal-entries-meta">
          {!soon && (sunset ? (
            <span className="portal-old-entry is-off" aria-disabled="true">原版已关停</span>
          ) : limited ? (
            <button type="button" className="portal-old-entry" aria-disabled="true" data-mobile-limited="true" onClick={onBlocked}>进入原版</button>
          ) : (
            <a className="portal-old-entry" href={oldHref}>进入原版</a>
          ))}
          {!soon && metaNote && (
            <>
              <span className="portal-meta-sep" aria-hidden="true">·</span>
              <span className="portal-old-note" data-warn={sunset ? 'true' : undefined}>{metaNote}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 「查看详情」抽屉底部的入口。
 * 首页面板上只留主按钮的服务（作业系统）：主入口单独一行，其它版本并排放第二行。
 */
export function ServiceVersions({ service }: { service: ServiceItem }) {
  const pro = service.pro;
  const versions = service.versions;
  const limited = isMobileLimited(service, useIsMobile());

  // 没有收起来的版本：和首页面板上一样，另外带上「原版已关停」的提示
  if (!pro || !versions?.length) return <ServiceEntries service={service} inDetail />;

  const onBlocked = (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    notifyMobileBlocked(service);
  };

  return (
    <div className="portal-entries portal-entries--detail">
      <ProMainButton service={service} limited={limited} onBlocked={onBlocked} />
      <div className="portal-versions">
        {versions.map((v) => limited ? (
          <button key={v.href} type="button" className="portal-old-entry portal-version-btn" aria-disabled="true" data-mobile-limited="true" title={v.hint ?? v.label} onClick={onBlocked}>
            {v.label}
          </button>
        ) : (
          <a key={v.href} className="portal-old-entry portal-version-btn" href={v.href} title={v.hint ?? v.label}>{v.label}</a>
        ))}
      </div>
    </div>
  );
}
export function readPreference(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writePreference(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
// Local acknowledgement only: no claim that a request was sent to a server.
let fallbackTimes: number[] = [];
let fallbackCount = 0;
export function handleNudge() {
  const now = Date.now();
  let timestamps = fallbackTimes;
  try {
    const parsed: unknown = JSON.parse(readPreference('nudgeLimit') ?? '[]');
    if (Array.isArray(parsed)) timestamps = parsed.filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  } catch { /* A corrupt preference must not break navigation. */ }
  timestamps = timestamps.filter((t) => now - t < 60_000 && now >= t);
  if (timestamps.length >= 10) { toast('催更太频繁了，请稍后再试'); return; }
  fallbackTimes = [...timestamps, now];
  writePreference('nudgeLimit', JSON.stringify(fallbackTimes));
  const savedCount = Number(readPreference('nudgeCount') ?? fallbackCount);
  fallbackCount = (Number.isFinite(savedCount) && savedCount >= 0 ? savedCount : 0) + 1;
  writePreference('nudgeCount', String(fallbackCount));
  toast(`已在本机记录，本次累计催更 ${fallbackCount} 次`);
}
