'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CAPSULE_UNLOCK_DAY, SITE_START } from '@/data/anniversary';
import { dayOffset, formatDate } from '@/data/anniversaryDates';
import { Content, default as Shell } from './Shell';
import Sky from './Sky';
import TopBar from './TopBar';
import { Lines, Rise } from './Reveal';
import ui from './ui.module.css';
import styles from './Capsule.module.css';

const USER_KEY = 'lyjy_capsule_user_v1';
const TINT = '#fbbf24';

type View = 'idle' | 'new' | 'sealed' | 'unlocked';

/** 火漆印：封存成功的那一刻盖下去；只是回来看一封已经封好的信时，它安安静静躺在那儿 */
function WaxSeal({ stamp }: { stamp: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className={styles.seal}
      aria-hidden="true"
      initial={stamp && !reduce ? { scale: 2.4, opacity: 0, rotate: -26 } : false}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={stamp && !reduce ? { type: 'spring', stiffness: 420, damping: 17, mass: 0.9 } : { duration: 0 }}
    >
      {stamp && !reduce ? (
        <motion.span
          className={styles.sealRipple}
          initial={{ scale: 0.6, opacity: 0.8 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{ duration: 1, delay: 0.1, ease: 'easeOut' }}
        />
      ) : null}
      <span className={styles.sealInner}>{dayOffset(CAPSULE_UNLOCK_DAY)}</span>
    </motion.span>
  );
}

export default function Capsule() {
  const [username, setUsername] = useState('');
  const [text, setText] = useState('');
  const [content, setContent] = useState('');
  const [view, setView] = useState<View>('idle');
  const [daysLeft, setDaysLeft] = useState(0);
  const [unlockAt, setUnlockAt] = useState(CAPSULE_UNLOCK_DAY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** 这一封是不是刚刚亲手封上的 */
  const [justSealed, setJustSealed] = useState(false);
  /** 距离开启还有几天：按浏览器的时间算，只用来展示 */
  const [days, setDays] = useState<number | null>(null);

  // 建站到开启一共多少天（730），页面上的说法都从这里来
  const span = dayOffset(unlockAt);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      if (saved) setUsername(saved);
    } catch {
      /* 忽略 */
    }
    const open = new Date(`${CAPSULE_UNLOCK_DAY}T00:00:00+08:00`).getTime();
    setDays(Math.max(0, Math.ceil((open - Date.now()) / 86_400_000)));
  }, []);

  const lookup = async () => {
    const name = username.trim();
    if (!name) {
      setError('先填一个用户名，它就是取信的凭证。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/capsule?username=${encodeURIComponent(name)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '读取失败');
        return;
      }
      try {
        localStorage.setItem(USER_KEY, name);
      } catch {
        /* 忽略 */
      }
      setJustSealed(false);
      if (typeof data.unlockAt === 'string') setUnlockAt(data.unlockAt);
      if (!data.exists) {
        setView('new');
        setText('');
        return;
      }
      if (data.unlocked) {
        setContent(data.content || '');
        setView('unlocked');
        return;
      }
      setDaysLeft(data.daysLeft ?? 0);
      setView('sealed');
    } catch {
      setError('网络不太好，再试一次。');
    } finally {
      setBusy(false);
    }
  };

  const seal = async () => {
    const name = username.trim();
    if (!name) {
      setError('先填用户名，不然到期那天找不到这封信。');
      return;
    }
    if (!text.trim()) {
      setError('先写一句想留给未来的话。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/capsule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name, content: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '保存失败');
        return;
      }
      try {
        localStorage.setItem(USER_KEY, name);
      } catch {
        /* 忽略 */
      }
      if (typeof data.unlockAt === 'string') setUnlockAt(data.unlockAt);
      setDaysLeft(data.daysLeft ?? 0);
      setJustSealed(true);
      setView('sealed');
    } catch {
      setError('网络不太好，再试一次。');
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    const body = content || text;
    const blob = new Blob([JSON.stringify({ username, unlockAt, content: body }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lyjy-写给${span}天后-${username || '未命名'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const locked = view === 'sealed' || view === 'unlocked';
  const reduce = useReducedMotion();
  const enter = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 18, filter: 'blur(6px)' },
        animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
        exit: { opacity: 0, y: -10, transition: { duration: 0.2 } },
        transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
      };

  return (
    <Shell tint={TINT}>
      <Sky />
      <TopBar
        title="时间胶囊"
        back={{ href: '/anniversary', label: '回到星轨' }}
        links={[{ href: '/anniversary/machine', label: '时光机' }]}
      />
      <Content as="main">
        <div className={`${styles.page} ${ui.wrap}`}>
          {/* 左：这枚胶囊的来历和去处 */}
          <aside className={styles.visual}>
            <Rise y={0} className={styles.token}>
              <span className={styles.core} />
              <span className={styles.orbit} />
              <span className={`${styles.orbit} ${styles.orbit2}`} />
              <span className={styles.ticks} />
            </Rise>
            <dl className={styles.facts}>
              <div>
                <dt>开启</dt>
                <dd>{formatDate(unlockAt)}</dd>
              </div>
              <div>
                <dt>还有</dt>
                <dd>{days === null ? '…' : `${days} 天`}</dd>
              </div>
              <div>
                <dt>寄往</dt>
                <dd>建站两周年</dd>
              </div>
            </dl>
          </aside>

          {/* 右：信纸 */}
          <article className={styles.letter}>
            <Rise>
              <p className={ui.kicker}>时间胶囊</p>
              <h1 className={styles.title}>写给两年后的自己</h1>
            </Rise>
            <Lines
              text={`${formatDate(SITE_START)} 到 ${formatDate(unlockAt)}，正好 ${span}\u00a0天。\n信存在服务器上，到那天用同一个用户名回来取。`}
              className={styles.lead}
              delay={0.15}
            />

            <div className={styles.field}>
              <label htmlFor="capsule-user">取信凭证 · 用户名</label>
              <div className={styles.fieldRow}>
                <input
                  id="capsule-user"
                  className={styles.input}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !busy && !locked) lookup();
                  }}
                  placeholder="只有你自己记得的名字"
                  maxLength={20}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={locked}
                />
                <button
                  type="button"
                  onClick={lookup}
                  className={`${ui.btn} ${ui.gold}`}
                  disabled={busy || locked}
                >
                  {busy ? '查询中…' : '查看我的信'}
                </button>
              </div>
              <p className={styles.hint}>
                2–20 位，中英文、数字、下划线、短横线。到期那天用同一个名字来取，忘了就真的取不到了。
              </p>
            </div>

            {error ? (
              <p className={styles.status} role="status">
                {error}
              </p>
            ) : null}

            {view === 'idle' ? (
              <p className={`${styles.hint} ${styles.spaced}`}>第一次来？填好用户名点「查看我的信」，没有记录就会让你写。</p>
            ) : null}

            <AnimatePresence mode="wait">
              {view === 'new' ? (
                <motion.section key="new" className={styles.block} {...enter}>
                  <textarea
                    className={styles.editor}
                    aria-label={`写给 ${span} 天后的信`}
                    placeholder={`${username || '两年后的我'}，你好……`}
                    value={text}
                    maxLength={20000}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <div className={styles.editorBar}>
                    <span className={styles.count}>{text.length.toLocaleString('zh-CN')} / 20,000</span>
                    <div className={styles.actions}>
                      <button type="button" onClick={seal} className={`${ui.btn} ${ui.gold}`} disabled={busy}>
                        {busy ? '封存中…' : '封存这封信'}
                      </button>
                      <button type="button" onClick={download} className={ui.btn} disabled={!text}>
                        下载备份
                      </button>
                    </div>
                  </div>
                </motion.section>
              ) : null}

              {view === 'sealed' ? (
                <motion.section key="sealed" className={styles.block} {...enter}>
                  <div className={styles.sealed}>
                    <WaxSeal stamp={justSealed} />
                    <div>
                      <p className={styles.sealedTitle}>
                        已封存<span> · {username}</span>
                      </p>
                      <p className={styles.sealedBody}>
                        还有 <b>{daysLeft}</b> 天。到 {formatDate(unlockAt)}，用这个名字回来，信会自己打开。
                      </p>
                    </div>
                  </div>
                  <div className={styles.actions}>
                    <button type="button" onClick={download} className={ui.btn}>
                      下载备份
                    </button>
                  </div>
                  <p className={`${styles.hint} ${styles.spaced}`}>
                    到期前服务端不返回正文，所以这里看不到原文——这是故意的。封存后不能再修改，也不能被同名覆盖。
                  </p>
                </motion.section>
              ) : null}

              {view === 'unlocked' ? (
                <motion.section key="unlocked" className={styles.block} {...enter}>
                  <p className={styles.openedMark}>已到期 · 可以读了</p>
                  <div className={styles.opened}>
                    <p className={styles.letterBody}>{content || '这一封是空的——写的时候大概太忙了。'}</p>
                  </div>
                  <div className={styles.actions}>
                    <button type="button" onClick={download} className={ui.btn}>
                      下载备份
                    </button>
                  </div>
                </motion.section>
              ) : null}
            </AnimatePresence>

            <p className={styles.note}>
              信只存在本站服务器上（Postgres），不进浏览器缓存，也不发邮件。
              用户名是唯一凭证、没有密码，请取一个别人猜不到的；忘记用户名无法找回。
            </p>
          </article>
        </div>
      </Content>
    </Shell>
  );
}
