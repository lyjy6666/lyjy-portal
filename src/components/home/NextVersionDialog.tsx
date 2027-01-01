'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Loader2,
  Newspaper,
  Rocket,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import styles from './NextVersionDialog.module.css';

/** 更新预告：顶部滑块切两页（V10.0 / 远期规划）；V9.5 已上线，不再出现在预告里 */

const PAGES = ['V10.0', '远期规划'];
const NUDGE_KEY = 'nudgeSentNext';

const AI_SYNONYMS = ['AI 资讯速递', '大模型动态', '行业观察', '新模型速览', '技术前沿', 'AI 工具速览'];

export default function NextVersionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`cs-dialog-pop ${styles.dialog}`}>
        <NextVersionPreview open={open} />
      </DialogContent>
    </Dialog>
  );
}

/** 预告内容本身，不含弹窗外壳；inSheet 时不画标题行，由手机底部面板自带标题 */
export function NextVersionPreview({ open = true, inSheet = false }: { open?: boolean; inSheet?: boolean }) {
  const [page, setPage] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  useEffect(() => {
    if (!open) return;
    setPage(0);
    scrollerRef.current?.scrollTo({ left: 0 });
    setNudge('idle');
    try {
      if (localStorage.getItem(NUDGE_KEY) === '1') setNudge('sent');
    } catch { /* 忽略 */ }
  }, [open]);

  const goTo = (i: number) => {
    const el = scrollerRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    setPage(Math.max(0, Math.min(PAGES.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };

  const handleNudge = async () => {
    if (nudge === 'sending' || nudge === 'sent') return;
    setNudge('sending');
    try {
      const res = await fetch('/api/nudge', { method: 'POST' });
      if (res.ok) {
        try { localStorage.setItem(NUDGE_KEY, '1'); } catch { /* 忽略 */ }
        setNudge('sent');
      } else setNudge('error');
    } catch { setNudge('error'); }
  };

  const nudgeLabel =
    nudge === 'sent' ? '已催更，谢谢你的支持！'
      : nudge === 'sending' ? '发送中…'
        : nudge === 'error' ? '催更失败，点击重试'
          : '催更一下 · 让 V10.0 早点来';
  const NudgeIcon = nudge === 'sending' ? Loader2 : nudge === 'sent' ? CheckCircle2 : nudge === 'error' ? RotateCcw : Bell;

  return (
    <div className={`${styles.preview} ${inSheet ? styles.sheet : ''}`}>
      <div className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.brandIcon} aria-hidden="true">
            <Rocket size={21} strokeWidth={1.9} />
          </div>
          <div>
            <p className={styles.eyebrow}>LYJY ROADMAP</p>
            {inSheet ? (
              <p className={styles.title}>下一步，正在发生</p>
            ) : (
              <DialogTitle className={styles.title}>更新预告</DialogTitle>
            )}
            <p className={styles.subtitle}>把下一步，提前给你看。</p>
          </div>
        </div>
        <span className={styles.versionBadge}>{PAGES[page]}</span>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="更新预告分类">
        {PAGES.map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={page === i}
            data-active={page === i}
            onClick={() => goTo(i)}
            className={styles.tab}
          >
            <span className={styles.tabIndex}>0{i + 1}</span>
            {label}
          </button>
        ))}
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className={styles.scroller}
      >
        <section className={styles.panel} role="tabpanel" aria-label={PAGES[0]}>
          <p className={styles.meta}>
            <Sparkles size={13} aria-hidden="true" />
            <span className={styles.metaStrong}>V10.0</span>
            <span className={styles.metaDot} aria-hidden="true" />
            <span>过年附近重磅上线</span>
          </p>

          <article className={`${styles.hero} ${styles['hero--future']}`}>
            <div className={styles.heroHead}>
              <div className={styles.heroIcon} aria-hidden="true">
                <Sparkles size={25} strokeWidth={1.9} />
              </div>
              <div className={styles.heroCopy}>
                <h3 className={styles.heroTitle}>LYJY 导航系统大焕新</h3>
                <div className={styles.tags}>
                  <span className={`${styles.tag} ${styles.tagStrong}`}>
                    <span className={styles.metaDot} aria-hidden="true" />
                    重磅上线
                  </span>
                  <span className={`${styles.tag} ${styles.tagMuted}`}>过年附近</span>
                </div>
              </div>
            </div>
            <p className={styles.heroDesc}>
              lyjy导航系统将迎来大焕新，部分内容将会有大变动，敬请期待！
            </p>
          </article>
        </section>

        <section className={styles.panel} role="tabpanel" aria-label={PAGES[1]}>
          <p className={styles.meta}>
            <Sparkles size={13} aria-hidden="true" />
            <span className={styles.metaStrong}>远期规划</span>
            <span className={styles.metaDot} aria-hidden="true" />
            <span>里程碑 · 持续探索中</span>
          </p>

          <article className={`${styles.hero} ${styles['hero--future']}`}>
            <div className={styles.heroHead}>
              <div className={styles.heroIcon} aria-hidden="true">
                <Newspaper size={25} strokeWidth={1.9} />
              </div>
              <div className={styles.heroCopy}>
                <h3 className={styles.heroTitle}>AI 资讯</h3>
                <div className={styles.tags}>
                  <span className={`${styles.tag} ${styles.tagStrong}`}>远期规划</span>
                  <span className={`${styles.tag} ${styles.tagMuted}`}>内容聚合</span>
                </div>
              </div>
            </div>
            <p className={styles.heroDesc}>
              聚合人工智能新闻、大模型发布与工具上新，把分散在各处的动态整理成一眼能看完的资讯流，不用到处翻也能跟上最新进展。
            </p>
            <div className={styles.chips}>
              {AI_SYNONYMS.map((word) => (
                <span key={word} className={styles.chip}>{word}</span>
              ))}
            </div>
          </article>
          <p className={styles.futureNote}>更多远期计划还在酝酿中，敬请期待。</p>
        </section>
      </div>

      <div className={styles.footer}>
        <p className={styles.note}>
          <Sparkles size={12} aria-hidden="true" />
          以上为开发计划，具体内容与时间以实际上线为准。
        </p>
        <button
          type="button"
          onClick={handleNudge}
          disabled={nudge === 'sending' || nudge === 'sent'}
          data-state={nudge}
          className={styles.nudge}
        >
          <NudgeIcon size={16} className={nudge === 'sending' ? styles.spin : ''} aria-hidden="true" />
          <span aria-live="polite">{nudgeLabel}</span>
        </button>
      </div>
    </div>
  );
}
