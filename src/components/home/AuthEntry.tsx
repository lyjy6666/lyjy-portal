'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getUnifiedUser, onAuthChange, type UnifiedUser } from '@/lib/unifiedAuth';
import styles from './AuthEntry.module.css';

/**
 * 导航首页的统一账号入口。
 * 未登录点「登录」跳到 /login，登录成功后回当前页面；
 * 已登录点头像进入 /profile 查看账号信息。
 */
export default function AuthEntry() {
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [next, setNext] = useState('/');

  useEffect(() => {
    setNext(encodeURIComponent(window.location.pathname + window.location.search));
    setUser(getUnifiedUser());
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  if (!user) {
    return (
      <Link href={`/login?next=${next}`} className={styles.btn}>
        登录
      </Link>
    );
  }

  const initials = (user.email ?? user.username).slice(0, 2).toUpperCase() || 'LY';
  return (
    <Link
      href="/profile"
      className={styles.avatar}
      title={user.email ?? user.username}
      aria-label="进入个人主页"
    >
      {initials}
    </Link>
  );
}
