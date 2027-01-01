'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, TriangleAlert, X } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { ServiceItem } from '@/data/services';
import { resolveService } from '@/lib/serviceNav';
import { isSunset, sunsetDateLabel } from '@/lib/sunset';
import { accentStyle, ServiceAction, ServiceBadges, ServiceIcon, ServiceVersions } from './shared';
import { GD_ENGLISH_INVITE_EVENT } from './InviteCodeDialog';

/**
 * 「查看详情」抽屉。
 *
 * 圆环中心面板只能塞下名字、一句简介和入口按钮，更多介绍会把它撑爆。
 * 所以详情统一放到右侧抽屉里：不打断当前页面，也不会让悬停面板忽大忽小。
 * 内容全部来自 data/services.ts，缺 details 时回退到 desc。
 */
type ServiceDetailDrawerProps = {
  service: ServiceItem | null;
  onClose: () => void;
};

const entryText: Record<string, string> = {
  external: '外部网站',
  download: '文件下载',
  internal: '站内页面',
  soon: '暂未开放',
};

export default function ServiceDetailDrawer({ service, onClose }: ServiceDetailDrawerProps) {
  // 关闭时保留上一个服务，让抽屉的滑出动画里仍有内容，而不是瞬间变空
  const [shown, setShown] = useState<ServiceItem | null>(service);
  useEffect(() => {
    if (service) setShown(service);
  }, [service]);

  const open = Boolean(service);
  const target = shown ? resolveService(shown) : null;
  const paragraphs = shown ? (shown.details?.length ? shown.details : [shown.desc]) : [];
  const badges = shown?.badge ? (Array.isArray(shown.badge) ? shown.badge : [shown.badge]) : [];
  const isInviteBeta = shown?.badge === '邀请码内测' || (Array.isArray(shown?.badge) && shown.badge.includes('邀请码内测'));
  const status = isInviteBeta ? '邀请码内测' : shown?.unavailable ? '已下线' : shown?.soon ? '筹备中' : '正常运行';
  const sunsetNote = shown?.sunset
    ? isSunset(shown)
      ? `原版已于${sunsetDateLabel(shown.sunset)}关停，请使用 Pro 版`
      : `原版将于${sunsetDateLabel(shown.sunset)}关停，请提前迁移到 Pro 版`
    : '';

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="portal-detail-sheet w-full gap-0 border-l border-white/10 bg-[#04060a]/95 p-0 text-zinc-100 shadow-[0_0_80px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:max-w-[28rem]"
        style={shown ? accentStyle(shown.color) : undefined}
      >
        {shown && (
          <div className="flex h-full min-h-0 flex-col">
            <header className="portal-detail-head relative shrink-0 overflow-hidden px-6 pb-5 pt-7">
              <span className="portal-detail-glow" aria-hidden="true" />
              <SheetClose className="portal-detail-close" aria-label="关闭详情">
                <X size={16} aria-hidden="true" />
              </SheetClose>
              <p className="relative pr-12 font-mono text-[11px] uppercase tracking-[0.22em] text-sky-400">
                {shown.categoryName ?? 'LYJY SERVICE'}
              </p>
              <div className="relative mt-3 flex items-start gap-3.5">
                <span className="portal-detail-icon">
                  <ServiceIcon icon={shown.icon} size={24} />
                </span>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="text-[1.35rem] font-semibold leading-tight tracking-tight text-zinc-50">
                    {shown.name}
                  </SheetTitle>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{shown.desc}</p>
                  <ServiceBadges service={shown} />
                </div>
              </div>
              <SheetDescription className="sr-only">
                {shown.name}的详细介绍与访问入口
              </SheetDescription>
            </header>

            <div className="portal-detail-body min-h-0 flex-1 overflow-y-auto px-6 pb-7 pt-5">
              <section>
                <h3 className="portal-detail-label">服务介绍</h3>
                <div className="space-y-2.5 text-[13.5px] leading-7 text-zinc-300">
                  {paragraphs.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                </div>
              </section>

              {shown.alert && (
                <div className="portal-detail-alert" role="note">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{shown.alert}</span>
                </div>
              )}

              <section className="mt-6">
                <h3 className="portal-detail-label">基本信息</h3>
                <dl className="portal-detail-meta">
                  <div>
                    <dt>分类</dt>
                    <dd>{shown.categoryName ?? '未分类'}</dd>
                  </div>
                  <div>
                    <dt>入口方式</dt>
                    <dd>{target ? entryText[target.mode] ?? '站内页面' : '—'}</dd>
                  </div>
                  <div>
                    <dt>当前状态</dt>
                    <dd data-status={isInviteBeta ? 'soon' : shown.unavailable ? 'off' : shown.soon ? 'soon' : 'on'}>{status}</dd>
                  </div>
                  {badges.length > 0 && (
                    <div>
                      <dt>标签</dt>
                      <dd>{badges.join(' · ')}</dd>
                    </div>
                  )}
                </dl>
              </section>

              {(shown.pro || sunsetNote) && (
                <section className="mt-6">
                  <h3 className="portal-detail-label">版本说明</h3>
                  <div className="portal-detail-note">
                    {shown.pro && (
                      <div className="space-y-1">
                        <p className="flex items-center gap-1.5 font-semibold text-sky-200">
                          <Sparkles size={14} className="shrink-0 text-sky-300" aria-hidden="true" />
                          {shown.pro.label}
                        </p>
                        <p className="text-zinc-300">{shown.pro.hint ?? '当前推荐使用的版本。'}</p>
                      </div>
                    )}
                    {sunsetNote && <p className="text-zinc-400">{sunsetNote}</p>}
                    {!shown.sunset && shown.oldNote && <p className="text-zinc-400">{shown.oldNote}</p>}
                  </div>
                </section>
              )}
            </div>

            <footer className="portal-detail-foot shrink-0 border-t border-white/10 bg-black/40 px-6 py-4">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {/* 首页只留主入口的服务，其它版本在这里才选得到 */}
                {shown.pro ? <ServiceVersions service={shown} /> : <ServiceAction service={shown} />}
                {shown.id === 'gd-english-speaking' && (
                  <button
                    type="button"
                    className="portal-enter"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      window.dispatchEvent(new Event(GD_ENGLISH_INVITE_EVENT));
                    }}
                  >
                    输入邀请码
                  </button>
                )}
              </div>
              {shown.upgradeHref && (
                <Link
                  href={shown.upgradeHref}
                  className="mt-2.5 block text-center text-[11px] text-zinc-500 transition hover:text-sky-300"
                >
                  {shown.oldLabel ?? '返回旧版'}
                </Link>
              )}
            </footer>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
