'use client';

/**
 * 「更新记录」：和影视站、工具箱一个做法，列表用全站统一的版本时间轴。
 * 电脑上从右下角的按钮打开，是一张居中的卡片；
 * 手机上右下角是底坞的位置，改成从「我的」页的设置里打开，是一块从底下升上来的面板，里面是按手机排的那份列表。
 * 颜色跟着两套皮肤走。
 */
import { useEffect, useRef, useState } from 'react';
import { History, X } from 'lucide-react';
import UpdateTimeline, { type Release } from '@/components/UpdateTimeline';
import BottomSheet from './BottomSheet';
import { ReleaseList } from './PhoneViews';
import { useIsPhone } from './useIsPhone';

/** LYJY 音乐的版本历史（越靠前越新） */
export const MUSIC_RELEASES: Release[] = [
  {
    version: 'V2.1',
    date: '2026-12-30',
    latest: true,
    tag: '歌单导入',
    items: [
      '外部歌单导入：粘贴网易、QQ、酷狗、酷我、咪咕的歌单链接或搜关键词就能整单导入，可新建歌单或追加去重。',
      '网易云、QQ 音乐支持扫码登录（或粘贴 Cookie）直接导入「我喜欢的音乐」和个人歌单，24 小时加密凭证可随时退出清除。',
      '「我喜欢的音乐」和每张歌单支持一键复制歌名歌手，也能复制或下载 CSV 表格。',
      '播放提速与防卡死：多平台地址并行抢答（优先用搜索时已拿到的各平台 ID），缓冲不出声或连续 10 秒卡住会自动换地址重取、再不行自动切下一首。',
    ],
  },
  {
    version: 'V2.0',
    date: '2026-12-26',
    tag: '手机版',
    items: [
      'LYJY 音乐手机端重磅升级，界面完美适配，更加美观，操作简便轻快，原来已发现的显示 bug 全部修复。',
    ],
  },
  {
    version: 'V1.0',
    date: '2026-12-19',
    tag: '首发',
    items: [
      'LYJY 音乐上线：酷我、咪咕、网易、QQ、酷狗五个平台一起搜歌，同一首歌合成一条，哪个平台能放就自动从哪个平台放。',
      '搜不到播放地址的歌自动换平台找同一首；歌词跟着播放进度滚动。',
      '搜索框可以切换搜歌曲、搜歌手、搜专辑；点歌里的歌手名、专辑名能直接进去听热门歌曲和整张专辑。',
      'AI 帮你挑歌：五个平台的结果太杂时，把最像你要找的那条框出来放在最前面。',
      '沉浸播放界面：点播放栏左边的封面进入，唱片跟着转、歌词跟着走。',
      '音质可选标准 128k / 高品 320k，切换时不打断正在播放的歌。',
      '个人主页：登录之后，收藏和歌单跟着账号走，换一台设备也在。',
      '天光、曜石两套皮肤，自己选，会记住。',
    ],
  },
];

/** 弹窗本身：开着没有由调用方管 */
export function UpdateLog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const phone = useIsPhone();
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 电脑那张卡片：锁住页面滚动、焦点放到「关闭」上、Esc 关掉、关掉后焦点回到打开它的地方。
  // 手机上的面板这些事 BottomSheet 自己做
  useEffect(() => {
    if (!open || phone) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    openerRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      openerRef.current?.focus({ preventScroll: true });
    };
  }, [open, phone]);

  // 手机：底部面板。「我知道了」钉在面板最底下，上面那条更新内容再长也滚不到它
  if (phone) {
    return (
      <BottomSheet
        open={open}
        title="更新记录"
        onClose={onClose}
        foot={
          <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block cl-music-log-ok" onClick={onClose}>
            我知道了
          </button>
        }
      >
        <div className="cl-music-log cl-music-log--sheet">
          <ReleaseList releases={MUSIC_RELEASES} />
        </div>
      </BottomSheet>
    );
  }

  if (!open) return null;

  return (
    <div className="cl-music-log-scrim" onClick={onClose}>
      <section
        className="cl-music-log"
        role="dialog"
        aria-modal="true"
        aria-label="更新记录"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="cl-music-log-head">
          <span className="cl-music-log-icon" aria-hidden>
            <History size={15} />
          </span>
          <h2>更新记录</h2>
          <button ref={closeRef} type="button" className="cl-music-iconbtn" aria-label="关闭" title="关闭" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="cl-music-log-body">
          <UpdateTimeline releases={MUSIC_RELEASES} tone="light" />
        </div>
        <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block cl-music-log-ok" onClick={onClose}>
          我知道了
        </button>
      </section>
    </div>
  );
}

/** 电脑右下角那个按钮 */
export default function UpdateFab() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="cl-music-fab"
        aria-label="更新记录"
        title="更新记录"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <History size={18} aria-hidden />
      </button>
      <UpdateLog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
