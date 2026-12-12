'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import '@fontsource-variable/noto-serif-sc';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { CURRENT_VERSION } from '@/components/home/VersionDialog';
import { ARCHIVE, PORTAL_VERSIONS, SITE_START } from '@/data/anniversary';
import { ANNIVERSARY_DAY, ANNIVERSARY_OPEN_AT } from '@/data/anniversaryDates';
import { formatDate } from '@/data/anniversaryDates';
import { anniversaryFontVars } from '@/components/anniversary/fonts';
import shellStyles from '@/components/anniversary/Shell.module.css';
import ui from '@/components/anniversary/ui.module.css';
import styles from './AnniversarySplash.module.css';

/** 看过一次就不再自动弹出；键名里带着日期，换日子自然失效 */
const KEY = `lyjy_500_${ANNIVERSARY_DAY.replaceAll('-', '')}_seen`;

/**
 * 模拟模式：把今天当成 500 天（12-18 20:00 之后）。
 * 本地/预览环境设 NEXT_PUBLIC_ANNIVERSARY_SIMULATE=1 即可每次进站都弹，
 * 不走日期与 localStorage 判断——用来预演当天全站弹窗的效果。
 */
const SIMULATE = process.env.NEXT_PUBLIC_ANNIVERSARY_SIMULATE === '1';

/** 纪念日当天在首页弹出一次的全屏邀请，沿用纪念日页面的视觉 */
export default function AnniversarySplash() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // 模拟模式：每次进页面都弹，不看日期、不看「看过一次」
    if (!SIMULATE) {
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
      if (today !== ANNIVERSARY_DAY) return;
      // 20:00 开放之前不弹，免得引导用户进去看到筹备页
      if (Date.now() < new Date(ANNIVERSARY_OPEN_AT).getTime()) return;
      try {
        if (localStorage.getItem(KEY)) return;
      } catch {
        /* 无存储时本次仍可看 */
      }
    }
    // 手机说明先显示，避免两个全屏层互相争抢。模拟模式下得快一点，方便反复看。
    const timer = window.setTimeout(() => setOpen(true), SIMULATE ? 400 : 1800);
    return () => window.clearTimeout(timer);
  }, []);
  const close = () => {
    setOpen(false);
    if (SIMULATE) return; // 模拟模式下不记住，下次进站照常弹
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* 仍允许关闭 */
    }
  };
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) close(); }}>
      <DialogContent className={`${anniversaryFontVars} ${shellStyles.shell} ${styles.dialog}`}>
        <p className={styles.kicker}>
          <span aria-hidden="true">500</span> 天 · {formatDate(ANNIVERSARY_DAY)}
        </p>
        <span className={styles.num} aria-hidden="true">
          500
        </span>
        <DialogTitle className={styles.title}>500 天，回去看一眼。</DialogTitle>
        <DialogDescription className={styles.desc}>
          从 {formatDate(SITE_START)} 的第一张主页，到今天的 {CURRENT_VERSION}。{ARCHIVE.playable} 台旧机器都还能启动，
          另有 {PORTAL_VERSIONS.length} 个线上版本留了截图。
        </DialogDescription>
        <div className={styles.actions}>
          <Link href="/anniversary" onClick={close} className={`${ui.btn} ${ui.gold}`}>
            进入 500 天星轨
            <span className={ui.arrow} aria-hidden="true">→</span>
          </Link>
          <button type="button" onClick={close} className={styles.skip}>
            这次先跳过
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
