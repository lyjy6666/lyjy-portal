'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { getUnifiedUser, setUnifiedUser, clearUnifiedUser, onAuthChange, type UnifiedUser } from '@/lib/unifiedAuth';
import styles from './AuthEntry.module.css';

/**
 * 导航首页右上角的登录入口：未登录显示「登录」按钮，已登录显示邮箱头像点。
 * 点开是全站统一登录弹窗：邮箱密码登录 / 邮箱验证码注册 / 老账号绑定邮箱。
 * 登录态走 lyjy_user，作业、语音朗读等子站会自动识别。
 */
export default function AuthEntry() {
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState<'login' | 'register' | 'bind'>('login');
  const [account, setAccount] = useState(''); // 登录=邮箱，绑定=用户名
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [mailCode, setMailCode] = useState('');
  const [codeWait, setCodeWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setUser(getUnifiedUser());
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  const close = () => { setOpen(false); setError(''); };

  const sendCode = async (purpose: 'register' | 'bind') => {
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setError('请填写有效的邮箱地址'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', purpose, email: mail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '验证码发送失败');
      toast.success('验证码已发送，10 分钟内有效');
      setCodeWait(60);
      const timer = window.setInterval(() => {
        setCodeWait((n) => {
          if (n <= 1) { window.clearInterval(timer); return 0; }
          return n - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '验证码发送失败');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    const mail = email.trim().toLowerCase();
    if (mode === 'login') {
      if (!account.trim() || !password) { setError('请填写邮箱和密码'); return; }
      setBusy(true);
      try {
        const res = await fetch('/api/homework/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: account.trim().toLowerCase(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || '登录失败');
        setUnifiedUser({
          id: data.user.id,
          username: data.user.username,
          email: data.user.email ?? mail,
          token: data.token,
        });
        toast.success('登录成功，全站生效');
        close();
      } catch (err) {
        setError(err instanceof Error ? err.message : '登录失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'bind') {
      if (!account.trim() || !password || !mail || !/^\d{6}$/.test(mailCode.trim())) {
        setError('请填写用户名、密码、邮箱和 6 位验证码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/user/bind-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: account.trim(),
            password,
            email: mail,
            code: mailCode.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '绑定失败');
        toast.success('邮箱绑定成功，请用邮箱登录');
        // 绑定接口不返回登录态：切回登录并把邮箱预填好，用户直接登录
        setMode('login');
        setAccount(mail);
        setMailCode('');
        close();
      } catch (err) {
        setError(err instanceof Error ? err.message : '绑定失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 注册
    if (!account.trim() || !password || !mail || !/^\d{6}$/.test(mailCode.trim())) {
      setError('请填写用户名、密码、邮箱和 6 位验证码');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/homework/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: account.trim(),
          password,
          email: mail,
          code: mailCode.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || '注册失败');
      setUnifiedUser({
        id: data.user.id,
        username: data.user.username,
        email: data.user.email ?? mail,
        token: data.token,
      });
      toast.success('注册成功，全站生效');
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearUnifiedUser();
    setMenu(false);
    toast('已退出登录');
  };

  const emailPrefix = user?.email ? user.email.split('@')[0] : '';

  return (
    <>
      {user ? (
        <div className={styles.wrap}>
          <button
            type="button"
            className={styles.avatar}
            onClick={() => setMenu((v) => !v)}
            aria-label="账号菜单"
            title={user.email ?? user.username}
          >
            {emailPrefix.slice(0, 2).toUpperCase() || 'LY'}
          </button>
          {menu ? (
            <div className={styles.menu}>
              <p className={styles.menuName}>{user.email ?? user.username}</p>
              {user.isVip ? <p className={styles.menuVip}>永久会员</p> : null}
              <button type="button" className={styles.logout} onClick={logout}>退出登录</button>
            </div>
          ) : null}
        </div>
      ) : (
        <button type="button" className={styles.btn} onClick={() => setOpen(true)}>
          登录
        </button>
      )}

      {open ? createPortal(
        <div className={styles.mask} role="dialog" aria-modal="true" aria-label="登录" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className={styles.modal}>
            <div className={styles.head}>
              <h3>
                {mode === 'login' ? '登录 LYJY' : mode === 'register' ? '注册 LYJY 账号' : '老账号绑定邮箱'}
              </h3>
              <button type="button" className={styles.close} onClick={close} aria-label="关闭">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <p className={styles.lead}>
              {mode === 'login'
                ? '一个账号通全站：作业、语音朗读等子站自动同步。'
                : mode === 'register'
                  ? '注册必须用邮箱验证，一个邮箱只能注册一个账号。'
                  : '输入老账号的用户名和密码，验证邮箱后即可用邮箱登录。'}
            </p>

            <label className={styles.field}>
              <span>{mode === 'login' ? '邮箱' : mode === 'register' ? '用户名' : '用户名（老账号）'}</span>
              <input
                type={mode === 'login' ? 'email' : 'text'}
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder={mode === 'login' ? 'name@example.com' : '请输入用户名'}
                autoComplete={mode === 'login' ? 'email' : 'username'}
              />
            </label>
            <label className={styles.field}>
              <span>密码</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? '登录密码' : '设置密码'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>

            {mode !== 'login' ? (
              <>
                <label className={styles.field}>
                  <span>邮箱</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                  />
                </label>
                <label className={styles.field}>
                  <span>验证码</span>
                  <div className={styles.codeRow}>
                    <input
                      value={mailCode}
                      onChange={(e) => setMailCode(e.target.value)}
                      placeholder="6 位数字"
                      maxLength={6}
                      inputMode="numeric"
                    />
                    <button
                      type="button"
                      className={styles.codeBtn}
                      onClick={() => void sendCode(mode)}
                      disabled={busy || codeWait > 0}
                    >
                      {codeWait > 0 ? `${codeWait}s` : busy ? '发送中' : '发验证码'}
                    </button>
                  </div>
                </label>
              </>
            ) : null}

            {error ? <p className={styles.error}>{error}</p> : null}

            <button type="button" className={styles.primary} onClick={() => void submit()} disabled={busy}>
              {busy ? '处理中…' : mode === 'login' ? '登录' : mode === 'register' ? '注册' : '绑定邮箱'}
            </button>

            <div className={styles.switch}>
              {mode !== 'login' ? (
                <button type="button" onClick={() => { setMode('login'); setError(''); }}>返回登录</button>
              ) : null}
              {mode === 'login' ? (
                <button type="button" onClick={() => { setMode('register'); setError(''); }}>注册新账号</button>
              ) : null}
              {mode !== 'bind' ? (
                <button type="button" onClick={() => { setMode('bind'); setError(''); }}>老账号绑定邮箱</button>
              ) : null}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
