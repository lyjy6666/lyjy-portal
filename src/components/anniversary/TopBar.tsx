'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MusicToggle } from './Music';
import VideoTeaser from './VideoTeaser';
import styles from './TopBar.module.css';

/**
 * 纪念日各页面共用的顶栏：刚进页面是透明的，往下滚才浮出一层玻璃。
 * 右上角的 SYS 0500 呼应首页的 SYS 0677 编号；最右边是背景音乐的开关。
 */
export default function TopBar({
  title,
  back = { href: '/', label: '回到门户' },
  links = [],
}: {
  title: string;
  back?: { href: string; label: string };
  links?: { href: string; label: string; current?: boolean }[];
}) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const sync = () => setOn(window.scrollY > 40);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);

  return (
    <header className={`${styles.bar} ${on ? styles.on : ''}`}>
      <Link href={back.href} className={styles.back}>
        <span aria-hidden="true">←</span> {back.label}
      </Link>
      <span className={styles.brand}>
        <i className={styles.mark} aria-hidden="true" />
        500 · {title}
      </span>
      <span className={styles.right}>
        <span className={styles.sys} title="纪念日专属编号">
          <i aria-hidden="true" />
          SYS 0500
        </span>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`${styles.pill} ${link.current ? styles.pillOn : ''}`}
            aria-current={link.current ? 'page' : undefined}
          >
            {link.label}
          </Link>
        ))}
        <VideoTeaser />
        <MusicToggle />
      </span>
    </header>
  );
}
