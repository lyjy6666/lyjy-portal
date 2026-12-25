'use client';

/**
 * 右下角的「更新记录」按钮和弹窗：和影视站、工具箱一个位置、一个做法，列表用全站统一的版本时间轴。
 * 按钮在播放条的右边上方（播放条是贴底的，别和它叠在一起）；颜色跟着两套皮肤走。
 */
import { useEffect, useRef, useState } from 'react';
import { History, X } from 'lucide-react';
import UpdateTimeline, { type Release } from '@/components/UpdateTimeline';

/** LYJY 音乐的版本历史（越靠前越新） */
export const MUSIC_RELEASES: Release[] = [
  {
    version: 'V1.0',
    date: '2026-12-19',
    latest: true,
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

export default function UpdateFab() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    openerRef.current = document.activeElement as HTMLButtonElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      openerRef.current?.focus({ preventScroll: true });
    };
  }, [open]);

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

      {open ? (
        <div className="cl-music-log-scrim" onClick={() => setOpen(false)}>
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
              <button ref={closeRef} type="button" className="cl-music-iconbtn" aria-label="关闭" title="关闭" onClick={() => setOpen(false)}>
                <X size={16} />
              </button>
            </header>
            <div className="cl-music-log-body">
              <UpdateTimeline releases={MUSIC_RELEASES} tone="light" />
            </div>
            <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block cl-music-log-ok" onClick={() => setOpen(false)}>
              我知道了
            </button>
          </section>
        </div>
      ) : null}
    </>
  );
}
