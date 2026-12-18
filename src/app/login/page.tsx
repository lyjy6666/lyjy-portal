'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Crown,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  clearUnifiedUser,
  getUnifiedUser,
  onAuthChange,
  setUnifiedUser,
  type UnifiedUser,
} from '@/lib/unifiedAuth';
import styles from './login.module.css';

type Mode = 'login' | 'register' | 'bind' | 'reset';

const MODES: { id: Mode; label: string }[] = [
  { id: 'login', label: '登录' },
  { id: 'register', label: '注册' },
  { id: 'bind', label: '老账号绑定' },
];

function safeNext(raw: string | null): string {
  if (!raw) return '/profile';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/profile';
}

/** 同一个账号重新登录时保留客服领取的 VIP 标记 */
function mergeVip(next: UnifiedUser, prev: UnifiedUser | null): UnifiedUser {
  if (!prev || prev.id !== next.id) return next;
  return { ...next, isVip: prev.isVip, vipExpiresAt: prev.vipExpiresAt };
}

export default function LoginPage() {
  const router = useRouter();
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [backTo, setBackTo] = useState('/profile');
  const [mode, setMode] = useState<Mode>('login');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeWait, setCodeWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setUser(getUnifiedUser());
    const params = new URLSearchParams(window.location.search);
    setBackTo(safeNext(params.get('next')));
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const sendCode = async () => {
    const mail = (mode === 'reset' ? account : email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError('请填写有效的邮箱地址');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          purpose: mode === 'bind' ? 'bind' : mode === 'reset' ? 'reset' : 'register',
          email: mail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '验证码发送失败');
      toast.success('验证码已发送，10 分钟内有效');
      setCodeWait(60);
      const timer = window.setInterval(() => {
        setCodeWait((n) => {
          if (n <= 1) {
            window.clearInterval(timer);
            return 0;
          }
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
    const mail = (mode === 'reset' ? account : email).trim().toLowerCase();

    if (mode === 'login') {
      if (!account.trim() || !password) {
        setError('请填写邮箱和密码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/homework/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: account.trim().toLowerCase(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || '登录失败');
        setUnifiedUser(mergeVip({
          id: data.user.id,
          username: data.user.username,
          email: data.user.email ?? account.trim().toLowerCase(),
          token: data.token,
          isVip: data.user.isVip,
          vipExpiresAt: data.user.vipExpiresAt,
        }, getUnifiedUser()));
        toast.success('登录成功，全站生效');
        router.replace(backTo);
      } catch (err) {
        setError(err instanceof Error ? err.message : '登录失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'bind') {
      if (!account.trim() || !password || !mail || !/^\d{6}$/.test(code.trim())) {
        setError('请填写用户名、密码、邮箱和 6 位验证码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/user/bind-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: account.trim(), password, email: mail, code: code.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '绑定失败');
        toast.success('邮箱绑定成功，请用邮箱登录');
        setMode('login');
        setAccount(mail);
        setPassword('');
        setCode('');
      } catch (err) {
        setError(err instanceof Error ? err.message : '绑定失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!mail || !/^\d{6}$/.test(code.trim()) || password.length < 8) {
        setError('请填写邮箱、6 位验证码和至少 8 位的新密码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/user/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: mail, code: code.trim(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '重置失败');
        toast.success('密码已重置，请用新密码登录');
        setMode('login');
        setAccount(mail);
        setPassword('');
        setCode('');
      } catch (err) {
        setError(err instanceof Error ? err.message : '重置失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!account.trim() || !password || !mail || !/^\d{6}$/.test(code.trim())) {
      setError('请填写用户名、密码、邮箱和 6 位验证码');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/homework/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: account.trim(), password, email: mail, code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || '注册失败');
      setUnifiedUser(mergeVip({
        id: data.user.id,
        username: data.user.username,
        email: data.user.email ?? mail,
        token: data.token,
        isVip: data.user.isVip,
        vipExpiresAt: data.user.vipExpiresAt,
      }, getUnifiedUser()));
      toast.success('注册成功，全站生效');
      router.replace(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearUnifiedUser();
    toast('已退出登录');
  };

  if (user) {
    const initials = (user.email ?? user.username).slice(0, 2).toUpperCase();
    return (
      <main className={styles.shell}>
        <div className={styles.card}>
          <div className={styles.avatar}>{initials}</div>
          <p className={styles.eyebrow}>LYJY ACCOUNT</p>
          <h1 className={styles.title}>已登录</h1>
          <p className={styles.desc}>当前账号在全站通用，无需重复登录。</p>
          <div className={styles.accountBox}>
            <span>{user.email ?? user.username}</span>
            {user.isVip ? (
              <span className={styles.vip}>
                <Crown size={12} /> 永久会员
              </span>
            ) : null}
          </div>
          <Link href="/profile" className={styles.primary}>
            <User size={16} /> 进入个人主页
          </Link>
          <Link href={backTo} className={styles.secondary}>返回原页面</Link>
          <button type="button" className={styles.logout} onClick={logout}>
            <LogOut size={15} /> 退出登录
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.shell}>
      <div className={styles.card}>
        <Link href="/" className={styles.back}>
          <ArrowLeft size={14} /> 返回导航首页
        </Link>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true" />
          LYJY 统一账号
        </div>
        <h1 className={styles.title}>{mode === 'reset' ? '找回密码' : '登录 LYJY'}</h1>
        <p className={styles.desc}>
          {mode === 'reset'
            ? '用注册邮箱接收验证码，验证通过后设置新密码。'
            : '一个账号通全站：首页、语音朗读、作业管理与个人主页。'}
        </p>

        {mode === 'reset' ? null : (
          <div className={styles.tabs} role="tablist" aria-label="登录方式">
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                className={styles.tab}
                data-active={mode === item.id ? 'true' : undefined}
                onClick={() => switchMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <label className={styles.field}>
          <span>{mode === 'login' || mode === 'reset' ? '邮箱' : mode === 'register' ? '用户名' : '用户名（老账号）'}</span>
          <div className={styles.inputWrap}>
            <User size={15} aria-hidden="true" />
            <input
              type={mode === 'login' || mode === 'reset' ? 'email' : 'text'}
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder={mode === 'login' || mode === 'reset' ? 'name@example.com' : '请输入用户名'}
              autoComplete={mode === 'login' || mode === 'reset' ? 'email' : 'username'}
            />
          </div>
        </label>

        <label className={styles.field}>
          <span>{mode === 'reset' ? '新密码' : '密码'}</span>
          <div className={styles.inputWrap}>
            <Lock size={15} aria-hidden="true" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'reset' ? '至少 8 位新密码' : mode === 'login' ? '登录密码' : '设置密码'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </div>
        </label>

        {mode === 'login' ? (
          <button type="button" className={styles.forgot} onClick={() => switchMode('reset')}>
            忘记密码？
          </button>
        ) : null}

        {mode === 'register' || mode === 'bind' ? (
          <label className={styles.field}>
            <span>邮箱</span>
            <div className={styles.inputWrap}>
              <Mail size={15} aria-hidden="true" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
              />
            </div>
          </label>
        ) : null}

        {mode !== 'login' ? (
          <label className={styles.field}>
            <span>验证码</span>
            <div className={styles.codeRow}>
              <div className={styles.inputWrap}>
                <KeyRound size={15} aria-hidden="true" />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="6 位数字"
                  maxLength={6}
                  inputMode="numeric"
                />
              </div>
              <button
                type="button"
                className={styles.codeBtn}
                onClick={() => void sendCode()}
                disabled={busy || codeWait > 0}
              >
                {codeWait > 0 ? `${codeWait}s` : busy ? '发送中' : '发验证码'}
              </button>
            </div>
          </label>
        ) : null}

        {error ? <p className={styles.error} role="alert">{error}</p> : null}

        <button type="button" className={styles.primary} onClick={() => void submit()} disabled={busy}>
          {busy ? '处理中…' : mode === 'login' ? '登录' : mode === 'register' ? '注册' : mode === 'bind' ? '绑定邮箱' : '重置密码'}
        </button>

        {mode === 'reset' ? (
          <button type="button" className={styles.forgot} onClick={() => switchMode('login')}>
            返回登录
          </button>
        ) : null}

        <p className={styles.note}>
          <ShieldCheck size={13} aria-hidden="true" />
          登录态统一保存在本机，退出后全站同步失效。
        </p>
      </div>
    </main>
  );
}
