'use client';

import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, BookOpen, ChartLine, ChevronLeft, Compass, Headset, History, LayoutGrid, Monitor, Search, Sparkles, TriangleAlert, UserRound } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import MoeIcpBadge from '@/components/MoeIcpBadge';
import { CURRENT_DATE, CURRENT_VERSION, SiteUpdateLog } from '@/components/home/VersionDialog';
import { NextVersionPreview } from '@/components/home/NextVersionDialog';
import { getAnniversaryPhase } from './anniversaryPhase';
import { isMobileLimited, mobileLimitText, notifyMobileBlocked } from './mobileGuard';
import { accents, ServiceIcon } from './shared';
import { useServiceNav } from './useServiceNav';
import { isMobileDevice } from './useIsMobile';
import { servicesFor, type ServiceItem } from '@/data/services';
import { markAlertSeen } from '@/lib/portalAlert';
import { resolveService } from '@/lib/serviceNav';
import { isSunset, sunsetDateLabel } from '@/lib/sunset';
import { getUnifiedUser, onAuthChange, type UnifiedUser } from '@/lib/unifiedAuth';

type PhoneHomeProps = {
  dynamicNumber: number;
  /** 打开「网站访问统计」（那个弹窗本身在手机上就是满屏的，沿用电脑版那个） */
  onOpenStats: () => void;
  onOpenGuide: () => void;
};

type TileStatus = 'ok' | 'limited' | 'soon';

/** 底部面板当前开着的是哪一页 */
type SheetState = { kind: 'more' } | { kind: 'detail'; id: string; fromMore: boolean };

/** 详情面板底部的一个入口（主入口、原版、其它版本） */
type Entry = { label: string; href: string; hint?: string };

/** 进首页的那句提示，一次浏览器会话只说一次 */
const HELLO_KEY = 'lyjy_phone_home_hello';

/** 图标底色的渐变：比电脑版那套淡色更饱和一些，才像手机桌面上的 App */
const gradients: Record<string, [string, string]> = {
  blue: ['#60a5fa', '#2563eb'], purple: ['#c084fc', '#7e22ce'], indigo: ['#818cf8', '#4f46e5'], cyan: ['#22d3ee', '#0891b2'],
  green: ['#4ade80', '#16a34a'], orange: ['#fb923c', '#ea580c'], pink: ['#f472b6', '#db2777'], red: ['#f87171', '#dc2626'],
  yellow: ['#facc15', '#d97706'],
};

const entryLabels: Record<string, string> = { external: '访问网站', download: '下载', internal: '打开', soon: '暂不可用' };
const entryNames: Record<string, string> = { external: '外部网站', download: '文件下载', internal: '站内页面', soon: '暂未开放' };

function statusOf(service: ServiceItem, mobile: boolean): TileStatus {
  if (service.soon || service.unavailable) return 'soon';
  return isMobileLimited(service, mobile) ? 'limited' : 'ok';
}

function badgesOf(service: ServiceItem): string[] {
  return service.badge ? (Array.isArray(service.badge) ? service.badge : [service.badge]) : [];
}

/** 文字宽度：汉字算 1，其它算 0.56（用来判断名字在图标下面放不放得下） */
function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 255 ? 1 : 0.56;
  return width;
}

function tileStyle(service: ServiceItem, index: number): CSSProperties {
  const [a, b] = gradients[service.color] ?? gradients.blue;
  return { '--tile-a': a, '--tile-b': b, '--tile-ink': accents[service.color] ?? accents.blue, '--i': index } as CSSProperties;
}

/** 详情面板里的入口，口径和电脑版「查看详情」抽屉一致：有 Pro 版时 Pro 版是主入口，其它版本并排放下面 */
function entriesOf(service: ServiceItem): Entry[] {
  const target = resolveService(service);
  const list: Entry[] = [];
  if (service.pro) {
    list.push({ label: service.pro.label, href: service.pro.href, hint: service.pro.hint });
    for (const version of service.versions ?? []) list.push({ label: version.label, href: version.href, hint: version.hint });
    // 没列 versions 的（搜索页、格式转换）：原版入口放这里，过了关停日期就不再给
    if (!service.versions?.length && !isSunset(service)) list.push({ label: '进入原版', href: service.oldUrl ?? service.url });
  } else if (target.mode !== 'soon') {
    list.push({ label: entryLabels[target.mode], href: target.href });
  }
  if (service.upgradeHref) list.push({ label: service.oldLabel ?? '返回旧版', href: service.upgradeHref });
  return list;
}

function Tile({ service, mobile, index, onTap }: {
  service: ServiceItem;
  mobile: boolean;
  index: number;
  onTap: (service: ServiceItem) => void;
}) {
  const status = statusOf(service, mobile);
  const name = service.shortName ?? service.name;
  // 图标下面那行小字：能用的是「标签，没有标签就写分类」；用不了的直接写原因
  const badge = status === 'ok' ? badgesOf(service)[0] : undefined;
  const sub = status === 'limited'
    ? '仅电脑版'
    : service.unavailable
      ? '已下线'
      : status === 'soon'
        ? '筹备中'
        : (badge ?? service.categoryName ?? '');
  const tone = status === 'limited' ? 'warn' : badge ? 'accent' : undefined;

  return (
    <button
      type="button"
      className={status === 'ok' ? 'ph-tile' : `ph-tile ph-tile--${status}`}
      style={tileStyle(service, index)}
      data-guide-target={service.id}
      onClick={() => onTap(service)}
      onContextMenu={(event: ReactMouseEvent<HTMLButtonElement>) => event.preventDefault()}
    >
      <span className="ph-icon" aria-hidden="true">
        <ServiceIcon icon={service.icon} size={27} />
        {status === 'limited' && (
          <span className="ph-flag">
            <Monitor size={10} strokeWidth={2.4} />
          </span>
        )}
      </span>
      <span className="ph-name" data-long={textWidth(name) > 6.2 ? 'true' : undefined}>{name}</span>
      <span className="ph-sub" data-tone={tone}>{sub}</span>
    </button>
  );
}

/** 「更多服务」：像桌面上的文件夹。点开是一个面板，里面是手机上用不了的、还没开放的服务 */
function MoreTile({ count, index, onOpen }: { count: number; index: number; onOpen: () => void }) {
  return (
    <button type="button" className="ph-tile ph-tile--more" style={{ '--i': index } as CSSProperties} onClick={onOpen}>
      <span className="ph-icon" aria-hidden="true"><LayoutGrid size={26} strokeWidth={1.9} /></span>
      <span className="ph-name">更多服务</span>
      <span className="ph-sub">{count} 个</span>
    </button>
  );
}

function DetailBody({ service }: { service: ServiceItem }) {
  const target = resolveService(service);
  const paragraphs = service.details?.length ? service.details : [service.desc];
  const badges = badgesOf(service);
  const status = service.unavailable ? '已下线' : service.soon ? '筹备中' : '正常运行';
  const sunsetNote = service.sunset
    ? isSunset(service)
      ? `原版已于${sunsetDateLabel(service.sunset)}关停，请使用 Pro 版`
      : `原版将于${sunsetDateLabel(service.sunset)}关停，请提前迁移到 Pro 版`
    : '';

  return (
    <div>
      <p className="ph-d-desc">{service.desc}</p>
      {badges.length > 0 && (
        <div className="ph-d-badges">
          {badges.map((badge) => <span key={badge} className="ph-d-badge">{badge}</span>)}
        </div>
      )}
      {service.alert && (
        <p className="ph-d-alert" role="note">
          <TriangleAlert size={15} className="shrink-0" aria-hidden="true" />
          <span>{service.alert}</span>
        </p>
      )}

      <h3 className="ph-d-label">服务介绍</h3>
      {paragraphs.map((text) => <p key={text} className="ph-d-para">{text}</p>)}

      <h3 className="ph-d-label">基本信息</h3>
      <dl className="ph-d-meta">
        <div><dt>分类</dt><dd>{service.categoryName ?? '未分类'}</dd></div>
        <div><dt>入口方式</dt><dd>{entryNames[target.mode] ?? '站内页面'}</dd></div>
        <div><dt>当前状态</dt><dd data-status={service.unavailable ? 'off' : service.soon ? 'soon' : 'on'}>{status}</dd></div>
        {badges.length > 0 && <div><dt>标签</dt><dd>{badges.join(' · ')}</dd></div>}
      </dl>

      {(service.pro || sunsetNote) && (
        <>
          <h3 className="ph-d-label">版本说明</h3>
          {service.pro && (
            <p className="ph-d-note ph-d-note--pro">
              <Sparkles size={14} className="shrink-0" aria-hidden="true" />
              {service.pro.label}
              <span>{service.pro.hint ?? '当前推荐使用的版本。'}</span>
            </p>
          )}
          {sunsetNote && <p className="ph-d-note">{sunsetNote}</p>}
          {!service.sunset && service.oldNote && <p className="ph-d-note">{service.oldNote}</p>}
        </>
      )}
    </div>
  );
}

function DetailFoot({ service, status, onGo }: { service: ServiceItem; status: TileStatus; onGo: (href: string) => void }) {
  const entries = entriesOf(service);
  const main = entries[0];
  if (!main) return null;
  const rest = entries.slice(1);

  return (
    <div className="ph-d-actions" style={tileStyle(service, 0)}>
      {status === 'limited' && <p className="ph-d-tip">{mobileLimitText(service)}</p>}
      {status === 'ok' ? (
        <button type="button" className="ph-d-main" onClick={() => onGo(main.href)}>
          {service.pro && <Sparkles size={17} aria-hidden="true" />}
          {main.label}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      ) : status === 'limited' ? (
        <button type="button" className="ph-d-main" data-blocked="true" onClick={() => notifyMobileBlocked(service)}>
          <Monitor size={17} aria-hidden="true" />
          仅电脑版可用
        </button>
      ) : (
        <button type="button" className="ph-d-main" data-off="true" disabled>
          {resolveService(service).message ?? '正在筹备中，敬请期待'}
        </button>
      )}
      {status === 'ok' && rest.length > 0 && (
        <div className="ph-d-row">
          {rest.map((entry) => (
            <button key={`${entry.label}:${entry.href}`} type="button" className="ph-d-alt" onClick={() => onGo(entry.href)}>
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 导航首页的手机版：像手机桌面。
 *
 * 电脑上是圆环（悬停看介绍）和列表，放到手机上都不合适：圆环挤不下，列表是一张四千多像素高的长纸，
 * 而且二十四项里有一多半在手机上点不了。所以手机上换成「桌面」：
 *   - 顶上是标题和搜索条，搜索条点一下直达搜索页 Pro
 *   - 手机能用的服务做成图标网格：点一下先弹出详情（介绍 + 所有版本的入口），在详情里点按钮才进入
 *   - 网格最后一个是「更多服务」文件夹，点开是只能在电脑上用的、筹备中和已下线的服务
 *   - 底下一排底坞：统计、客服、更新、我的（更新记录、更新预告在手机上是从底下升起来的面板）
 * 哪些服务在手机上受限仍然由 mobileGuard 说了算，这里只是换了一种摆法。
 */
export default function PhoneHome({ dynamicNumber, onOpenStats, onOpenGuide }: PhoneHomeProps) {
  const router = useRouter();
  const open = useServiceNav();
  // 首页是在浏览器里判断完「是不是手机」之后才渲染这个布局的，不会在服务器上输出，
  // 所以这里直接读 UA 就行，第一帧就是对的，不会先全亮再变灰
  const mobile = useMemo(() => isMobileDevice(), []);
  const bundle = useMemo(() => servicesFor(), []);
  const { apps, limited, soon } = useMemo(() => {
    const apps: ServiceItem[] = [];
    const limited: ServiceItem[] = [];
    const soon: ServiceItem[] = [];
    for (const service of bundle.flat) {
      const status = statusOf(service, mobile);
      if (status === 'ok') apps.push(service);
      else if (status === 'limited') limited.push(service);
      else soon.push(service);
    }
    return { apps, limited, soon };
  }, [bundle, mobile]);

  const [scrolled, setScrolled] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [nextOpen, setNextOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [phase] = useState(() => getAnniversaryPhase());
  const detail = sheet?.kind === 'detail' ? (bundle.flat.find((service) => service.id === sheet.id) ?? null) : null;
  const detailStatus = detail ? statusOf(detail, mobile) : 'ok';

  // 往上滑过一屏头以后，顶栏里的标题那一行收起来，只留搜索条
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setScrolled(window.scrollY > 36);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // 提醒条放在底坞上面（高度由 SiteToaster 读），不然会盖住顶上的标题和搜索条
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--lyjy-toast-bottom', 'calc(74px + env(safe-area-inset-bottom, 0px))');
    return () => {
      root.style.removeProperty('--lyjy-toast-bottom');
    };
  }, []);

  // 进首页先说一声：手机版已经全面适配了。一次浏览器会话只说一次，免得每次回到首页都弹。
  // 「已说过」要等真弹出来再记：开发模式下这段会先跑一遍再清掉重来，提前记的话第二遍就被自己挡住了
  useEffect(() => {
    try {
      if (sessionStorage.getItem(HELLO_KEY) === '1') return;
    } catch {
      /* 读不了就当没说过 */
    }
    // 等图标入场动画走完再出，别和它抢
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(HELLO_KEY, '1');
      } catch {
        /* 隐私模式下写不进去，那就每次都提示 */
      }
      toast.success('手机端已全面适配，尽情使用');
    }, 700);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    setUser(getUnifiedUser());
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  // 点图标：先看详情，不直接进
  const showDetail = (service: ServiceItem, fromMore: boolean) => setSheet({ kind: 'detail', id: service.id, fromMore });

  // 详情面板里的各个入口：主入口、原版、其它版本，地址各不一样，按地址走
  const go = (href: string) => {
    if (detail?.alert) markAlertSeen(detail.id);
    setSheet(null);
    if (/^https?:\/\//i.test(href)) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    // public/ 下的静态页面不是 App Router 的路由，要整页跳转
    if (/\.html?$/i.test(href)) {
      window.location.assign(href);
      return;
    }
    router.push(href);
  };

  const search = bundle.flat.find((service) => service.id === 'search');
  const openAccount = () => {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    router.push(user ? '/profile' : `/login?next=${next}`);
  };

  const rest = limited.length + soon.length;
  const initials = ((user?.email ?? user?.username) ?? '').slice(0, 2).toUpperCase() || 'LY';
  const annivText = phase ? `${phase.lead} ${phase.value} ${phase.tail}`.replace(/\s+/g, ' ').trim() : '打开 500 天纪念页';
  const code = String(dynamicNumber).padStart(4, '0');

  return (
    <div className={scrolled ? 'ph-home is-scrolled' : 'ph-home'}>
      <header className="ph-head">
        <div className="ph-head-inner">
          <div className="ph-brand">
            <h1 className="ph-title">
              <span className="ph-logo" aria-hidden="true"><Compass size={16} strokeWidth={2.2} /></span>
              LYJY导航系统
            </h1>
            <span className="ph-status" aria-label="系统在线"><i aria-hidden="true" />SYS {code}</span>
          </div>
          <button
            type="button"
            className="ph-search"
            onClick={() => (search ? open(search) : router.push('/search/pro'))}
          >
            <Search size={18} aria-hidden="true" />
            <span>搜索或输入网址</span>
          </button>
        </div>
      </header>

      <main className="ph-body">
        <div className="ph-sec">
          <h2 className="ph-sec-title">全部应用<span className="ph-sec-count">{apps.length}</span></h2>
          <button type="button" className="ph-guide-entry" onClick={onOpenGuide}><BookOpen size={13} aria-hidden="true" />新手引导</button>
        </div>
        <div className="ph-grid">
          {apps.map((service, index) => (
            <Tile key={service.id} service={service} mobile={mobile} index={index} onTap={(s) => showDetail(s, false)} />
          ))}
          {rest > 0 && <MoreTile count={rest} index={apps.length} onOpen={() => setSheet({ kind: 'more' })} />}
        </div>

        <div className="ph-promos">
          <Link href="/anniversary" className="ph-promo">
            <span className="ph-promo-kicker">500 天纪念日</span>
            <span className="ph-promo-text">{annivText}</span>
            <ArrowRight size={16} className="ph-promo-arrow" aria-hidden="true" />
          </Link>
          <button type="button" className="ph-promo ph-promo--next" onClick={() => setNextOpen(true)}>
            <span className="ph-promo-kicker"><Sparkles size={12} aria-hidden="true" />敬请期待</span>
            <span className="ph-promo-text">更多新功能正在路上</span>
            <ArrowRight size={16} className="ph-promo-arrow" aria-hidden="true" />
          </button>
        </div>

        <footer className="ph-foot">
          <p>© 2026 LYJY导航系统 · <button type="button" onClick={() => setVersionOpen(true)}>{CURRENT_VERSION}</button></p>
          <MoeIcpBadge />
        </footer>
      </main>

      <nav className="ph-dock" aria-label="快捷入口">
        <div className="ph-dock-inner">
          <button type="button" className="ph-tab" onClick={onOpenStats}><ChartLine size={22} aria-hidden="true" />统计</button>
          <button type="button" className="ph-tab" data-guide-target="help" onClick={() => router.push('/cs')}><Headset size={22} aria-hidden="true" />客服</button>
          <button type="button" className="ph-tab" data-guide-target="updates" onClick={() => setVersionOpen(true)}><History size={22} aria-hidden="true" />更新</button>
          <button type="button" className="ph-tab" data-guide-target="auth" onClick={openAccount} aria-label={user ? '进入个人主页' : '登录'}>
            {user ? <span className="ph-avatar">{initials}</span> : <UserRound size={22} aria-hidden="true" />}
            我的
          </button>
        </div>
      </nav>

      <BottomSheet open={versionOpen} title="更新记录" onClose={() => setVersionOpen(false)}>
        <p className="ph-sheet-note">LYJY导航系统 · 当前 {CURRENT_VERSION}（{CURRENT_DATE}）</p>
        <SiteUpdateLog />
      </BottomSheet>

      <BottomSheet open={nextOpen} title="更新预告" onClose={() => setNextOpen(false)}>
        <NextVersionPreview open={nextOpen} inSheet />
      </BottomSheet>

      {/* 「更多服务」文件夹：里面的图标点了也是先看详情 */}
      <BottomSheet open={sheet?.kind === 'more'} title="更多服务" onClose={() => setSheet(null)}>
        <p className="ph-sheet-note">这些服务要在电脑上打开，或者还没开放。点图标可以看说明。</p>
        {limited.length > 0 && (
          <>
            <div className="ph-more-sub">仅电脑版可用</div>
            <div className="ph-grid">
              {limited.map((service, index) => (
                <Tile key={service.id} service={service} mobile={mobile} index={index} onTap={(s) => showDetail(s, true)} />
              ))}
            </div>
          </>
        )}
        {soon.length > 0 && (
          <>
            <div className="ph-more-sub">暂未开放</div>
            <div className="ph-grid">
              {soon.map((service, index) => (
                <Tile key={service.id} service={service} mobile={mobile} index={index} onTap={(s) => showDetail(s, true)} />
              ))}
            </div>
          </>
        )}
      </BottomSheet>

      <BottomSheet
        open={Boolean(detail)}
        title={detail?.name ?? '服务详情'}
        onClose={() => setSheet(null)}
        head={detail && (
          <div className="ph-d-head" style={tileStyle(detail, 0)}>
            {sheet?.kind === 'detail' && sheet.fromMore && (
              <button type="button" className="ph-d-back" aria-label="返回更多服务" onClick={() => setSheet({ kind: 'more' })}>
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
            )}
            <span className="ph-icon" aria-hidden="true"><ServiceIcon icon={detail.icon} size={23} /></span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p className="ph-d-name">{detail.name}</p>
              <p className="ph-d-cat">{detail.categoryName ?? 'LYJY SERVICE'}</p>
            </div>
          </div>
        )}
        foot={detail && <DetailFoot service={detail} status={detailStatus} onGo={go} />}
      >
        {detail && (
          <div style={tileStyle(detail, 0)}>
            <DetailBody service={detail} />
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
