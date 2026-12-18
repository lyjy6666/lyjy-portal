'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import ChatMarkdown from '@/components/ChatMarkdown';
import { setUnifiedUser } from '@/lib/unifiedAuth';
import {
  CS_AGENTS,
  DEFAULT_AGENT_ID,
  getAgent,
  type CsAgent,
  type CsAgentId,
} from '@/data/csAgents';
import styles from './page.module.css';

/** 后端在正文末尾追加的「建议转接」标记，前端解析后转成按钮 */
const SUGGEST_RE = /<<<CS_SUGGEST:([a-z]+)>>>/;
/** 后端撞到 max_tokens 时追加的标记，前端转成「继续生成」按钮 */
const TRUNCATED_RE = /<<<CS_TRUNCATED>>>/;
/** 流式过程中可能出现半截标记，先抹掉 */
const stripSuggest = (t: string) =>
  t.replace(SUGGEST_RE, '').replace(TRUNCATED_RE, '').replace(/<<<CS_[A-Z_]*$/, '');

/** 人机验证状态存在本地：验证过一次就长期有效 */
const VERIFIED_KEY = 'cs_verified';

/** 免验证能问几句，之后要过一次滑块 */
const FREE_MESSAGES = 3;

/** 500 天纪念暗号：用户发出后在对话流里显示领奖卡 */
const REWARD_CODE = '500天纪念奖励';

/** 星环几何：轨道半径与画布中心（viewBox 420×420） */
const RING_SIZE = 420;
const RING_C = RING_SIZE / 2;
const RING_R = 168;

interface Message {
  role: 'user' | 'assistant' | 'notice';
  content: string;
  /** 回复这条消息的专员（仅 assistant 有） */
  agentId?: CsAgentId;
  /** 专员建议切换到谁（仅 assistant 有） */
  suggest?: CsAgentId;
  /** 这条回复是否被输出长度截断（可点「继续生成」） */
  truncated?: boolean;
}

/**
 * 星环上一个节点的位置：第 i 个专员均分圆周，从正上方开始顺时针。
 * 返回 viewBox 坐标系里的坐标；节点用百分比挂到容器上，容器缩放时跟着 SVG 一起走。
 */
function nodePos(index: number, total: number) {
  const angle = ((-90 + (index * 360) / total) * Math.PI) / 180;
  return {
    x: RING_C + RING_R * Math.cos(angle),
    y: RING_C + RING_R * Math.sin(angle),
    // 百分比：相对 .ringWrap 的宽高
    left: `${((RING_C + RING_R * Math.cos(angle)) / RING_SIZE) * 100}%`,
    top: `${((RING_C + RING_R * Math.sin(angle)) / RING_SIZE) * 100}%`,
  };
}

/* ============================================================
   滑块验证
   ============================================================ */
function SliderCaptcha({ onSuccess, onClose }: { onSuccess: () => void; onClose: () => void }) {
  const [dragging, setDragging] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const [verified, setVerified] = useState(false);
  const [failed, setFailed] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);

  const maxOffset = () => (trackRef.current?.clientWidth ?? 300) - 46;

  const handleStart = (clientX: number) => {
    if (verified) return;
    setDragging(true);
    setFailed(false);
    startXRef.current = clientX - offsetX;
  };

  const handleMove = (clientX: number) => {
    if (!dragging || verified) return;
    const max = maxOffset();
    let x = clientX - startXRef.current;
    if (x < 0) x = 0;
    if (x > max) x = max;
    setOffsetX(x);
  };

  const handleEnd = () => {
    if (!dragging || verified) return;
    setDragging(false);
    if (offsetX >= maxOffset() - 3) {
      setVerified(true);
      window.setTimeout(onSuccess, 600);
    } else {
      setFailed(true);
      window.setTimeout(() => {
        setOffsetX(0);
        setFailed(false);
      }, 520);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    handleStart(e.clientX);
    const onMove = (ev: MouseEvent) => handleMove(ev.clientX);
    const onUp = () => {
      handleEnd();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    handleStart(touch.clientX);
    const onMove = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (t) handleMove(t.clientX);
    };
    const onEnd = () => {
      handleEnd();
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
  };

  const progress = maxOffset() > 0 ? (offsetX / maxOffset()) * 100 : 0;

  return (
    <div className={styles.mask} role="dialog" aria-modal="true" aria-label="人机验证">
      <div className={styles.modal}>
        <div className={styles.modalHead}>
          <h3>人机验证</h3>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="关闭">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <p className={styles.modalLead}>继续提问前，把滑块拖到最右边确认一下你是真人。</p>

        <div className={styles.track} ref={trackRef}>
          <div
            className={`${styles.trackFill} ${verified ? styles.trackFillOk : failed ? styles.trackFillBad : ''}`}
            style={{ width: `${progress}%` }}
          />
          {verified ? (
            <span className={`${styles.trackText} ${styles.trackTextOk}`}>
              <i className="fa-solid fa-circle-check" /> 验证通过
            </span>
          ) : (
            <span className={styles.trackText}>拖动滑块到最右边</span>
          )}
          <div
            className={`${styles.knob} ${verified ? styles.knobOk : failed ? styles.knobBad : ''}`}
            style={{ transform: `translateX(${offsetX}px)` }}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            role="slider"
            aria-label="拖动到最右边完成验证"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            tabIndex={0}
          >
            <i className={`fa-solid ${verified ? 'fa-check' : 'fa-angles-right'}`} />
          </div>
        </div>
        <p className={styles.capNote}>验证一次后长期有效，不会反复打扰你。</p>
      </div>
    </div>
  );
}

/* ============================================================
   留言反馈
   ============================================================ */
function FeedbackModal({
  content,
  contact,
  sending,
  error,
  onChangeContent,
  onChangeContact,
  onSubmit,
  onClose,
  hpRef,
}: {
  content: string;
  contact: string;
  sending: boolean;
  error: string;
  onChangeContent: (v: string) => void;
  onChangeContact: (v: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  hpRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className={styles.mask} role="dialog" aria-modal="true" aria-label="留言反馈">
      <div className={styles.modal}>
        <div className={styles.modalHead}>
          <h3>留言反馈</h3>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="关闭">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <p className={styles.modalLead}>内容会直接发到站长邮箱。留个联系方式的话，方便回复你。</p>

        <label className={styles.field}>
          <span>反馈内容</span>
          <textarea
            value={content}
            onChange={(e) => onChangeContent(e.target.value)}
            placeholder="遇到的问题、想要的改进，或者任何想说的"
          />
        </label>
        <label className={styles.field}>
          <span>联系方式（可选）</span>
          <input
            type="text"
            value={contact}
            onChange={(e) => onChangeContact(e.target.value)}
            placeholder="邮箱或 QQ，方便回复你"
          />
        </label>
        {/* 蜜罐：真人看不见，机器人会填 */}
        <input ref={hpRef} className={styles.hp} tabIndex={-1} autoComplete="off" aria-hidden="true" />

        {error ? <p className={styles.error}>{error}</p> : null}

        <button type="button" className={styles.btnPrimary} onClick={onSubmit} disabled={sending}>
          {sending ? '发送中…' : '发给站长'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   页面
   ============================================================ */
export default function CustomerServicePage() {
  const [agentId, setAgentId] = useState<CsAgentId>(DEFAULT_AGENT_ID);
  /** 是否已经选定专员：没选就显示星环选择态 */
  const [picked, setPicked] = useState(false);
  /** 悬停中的专员：像首页圆环一样，名称与简介只在悬停时出现在中心 */
  const [hovered, setHovered] = useState<CsAgentId | null>(null);
  const agent = getAgent(agentId);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [userMsgCount, setUserMsgCount] = useState(0);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [verified, setVerified] = useState(false);

  // 留言反馈
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbContent, setFbContent] = useState('');
  const [fbContact, setFbContact] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [fbError, setFbError] = useState('');
  const [fbHighlight, setFbHighlight] = useState(false);
  const fbHpRef = useRef<HTMLInputElement>(null);

  // 500 天纪念奖励
  const [showReward, setShowReward] = useState(false);
  const [rewardEmail, setRewardEmail] = useState('');
  const [rewardCode, setRewardCode] = useState('');
  const [rewardSending, setRewardSending] = useState(false);
  const [rewardClaiming, setRewardClaiming] = useState(false);
  const [rewardError, setRewardError] = useState('');
  const [rewardOk, setRewardOk] = useState(false);
  const [rewardSent, setRewardSent] = useState(false);
  const [rewardCooldown, setRewardCooldown] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 初始化：URL 上的 ?agent= 参数优先（从子站直接带专员进来），带了就跳过选择态
  // ?prefill= 用来把暗号预先填进输入框，用户不用自己复制粘贴
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('agent');
    const prefill = params.get('prefill');
    const initial = getAgent(fromUrl);
    setAgentId(initial.id);
    setMessages([{ role: 'assistant', content: initial.greeting, agentId: initial.id }]);
    if (fromUrl) setPicked(true);
    if (prefill) setInput(prefill.slice(0, 500));
    try {
      if (localStorage.getItem(VERIFIED_KEY) === '1') setVerified(true);
    } catch {
      /* 忽略 */
    }
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent, loading]);

  // 计时器：只在等首字的时候走
  useEffect(() => {
    if (loading && !streamingContent) {
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [loading, streamingContent]);

  const estimatedRemaining = useCallback(() => {
    if (!loading) return 0;
    if (streamingContent.length === 0) return -1;
    const estimatedTotal = 1200;
    const progress = Math.min(streamingContent.length / estimatedTotal, 0.9);
    if (progress <= 0 || elapsedSeconds === 0) return 0;
    const totalEstimated = elapsedSeconds / progress;
    return Math.max(0, Math.ceil(totalEstimated - elapsedSeconds));
  }, [loading, streamingContent, elapsedSeconds]);

  const formatTime = (seconds: number) =>
    seconds < 60 ? `${seconds}秒` : `${Math.floor(seconds / 60)}分${seconds % 60}秒`;

  /** 选定 / 切换专员：插一条分隔提示 + 新专员的自我介绍 */
  const chooseAgent = (next: CsAgentId) => {
    const target = getAgent(next);
    const first = !picked;
    setPicked(true);
    if (target.id === agentId) return;
    setAgentId(target.id);
    setMessages(
      first
        ? [{ role: 'assistant', content: target.greeting, agentId: target.id }]
        : [
            ...messages,
            { role: 'notice', content: `已切换到「${target.name}」` },
            { role: 'assistant', content: target.greeting, agentId: target.id },
          ],
    );
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    if (!verified && userMsgCount >= FREE_MESSAGES) {
      setShowCaptcha(true);
      return;
    }

    const userMessage: Message = { role: 'user', content: input.trim() };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setStreamingContent('');
    setElapsedSeconds(0);
    setUserMsgCount((c) => c + 1);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId,
          messages: newMessages
            .filter((m) => m.role !== 'notice')
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: '抱歉，客服服务暂时不可用，请稍后再试。', agentId },
        ]);
        setLoading(false);
        return;
      }

      // 检测到敏感提问 → 撤销验证，下次提问前重新验证
      const sensitive = res.headers.get('X-Cs-Sensitive') === '1';
      // 反馈场景：高亮「留言反馈」按钮，引导用户去点
      if (res.headers.get('X-Cs-Feedback') === '1') {
        setFbHighlight(true);
        window.setTimeout(() => setFbHighlight(false), 10000);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: '抱歉，响应读取失败，请稍后再试。', agentId },
        ]);
        setLoading(false);
        return;
      }

      const decoder = new TextDecoder();
      let accumulated = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setStreamingContent(stripSuggest(accumulated));
      }

      // 正文末尾可能带「建议转接」标记，拆出来单独展示
      const marker = accumulated.match(SUGGEST_RE);
      const suggest = marker && marker[1] !== agentId ? (marker[1] as CsAgentId) : undefined;
      const truncated = TRUNCATED_RE.test(accumulated);
      const content = stripSuggest(accumulated).trim();

      if (content) {
        setMessages((prev) => [...prev, { role: 'assistant', content, agentId, suggest, truncated }]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: '抱歉，我没有理解你的问题，请换一种方式提问。', agentId },
        ]);
      }
      setStreamingContent('');

      if (sensitive) {
        setVerified(false);
        setUserMsgCount(0);
        try {
          localStorage.removeItem(VERIFIED_KEY);
        } catch {
          /* 忽略 */
        }
        setMessages((prev) => [
          ...prev,
          { role: 'notice', content: '检测到敏感提问，下次提问需要重新完成验证' },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: '网络异常，请检查网络连接后重试。', agentId },
      ]);
      setStreamingContent('');
    } finally {
      setLoading(false);
    }
  };

  /** 被截断后接着写：把该条消息之前的历史 + 一句「继续」发过去，结果追加到同一条 */
  const handleContinue = async (msgIndex: number) => {
    if (loading) return;
    const history = messages.slice(0, msgIndex + 1).filter((m) => m.role !== 'notice');
    const payload = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: '继续（接着上面断掉的地方往下写，不要重复已写过的内容）' },
    ];

    setLoading(true);
    setStreamingContent('');
    setElapsedSeconds(0);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, messages: payload }),
      });
      if (!res.ok) return;

      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let accumulated = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setStreamingContent(stripSuggest(accumulated));
      }

      const more = stripSuggest(accumulated).trim();
      const stillTruncated = TRUNCATED_RE.test(accumulated);
      if (more) {
        setMessages((prev) =>
          prev.map((m, i) =>
            i === msgIndex ? { ...m, content: `${m.content}\n${more}`, truncated: stillTruncated } : m,
          ),
        );
      } else {
        setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, truncated: false } : m)));
      }
    } catch {
      /* 忽略，保持原样 */
    } finally {
      setStreamingContent('');
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const submitFeedback = async () => {
    const c = fbContent.trim();
    if (!c) {
      setFbError('请填写反馈内容');
      return;
    }
    setFbSending(true);
    setFbError('');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: c, contact: fbContact.trim(), website: fbHpRef.current?.value || '' }),
      });
      const data = await res.json().catch(() => ({}) as { ok?: boolean; error?: string });
      if (res.ok && data.ok) {
        setShowFeedback(false);
        setFbContent('');
        setFbContact('');
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', agentId, content: '已收到你的反馈并发送给站长，感谢你的建议！' },
        ]);
      } else {
        setFbError(data.error || '发送失败，请稍后重试');
      }
    } catch {
      setFbError('网络异常，请稍后重试');
    } finally {
      setFbSending(false);
    }
  };

  const handleCaptchaSuccess = () => {
    setVerified(true);
    setUserMsgCount(0);
    setShowCaptcha(false);
    try {
      localStorage.setItem(VERIFIED_KEY, '1');
    } catch {
      /* 忽略 */
    }
  };

  /** 500 天奖励：发验证码 */
  const sendRewardCode = async () => {
    const email = rewardEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRewardError('请填写有效的邮箱地址');
      return;
    }
    setRewardSending(true);
    setRewardError('');
    try {
      const res = await fetch('/api/email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', purpose: 'reward', email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRewardError(data.error || '验证码发送失败');
        return;
      }
      setRewardSent(true);
      setRewardCooldown(60);
      const timer = window.setInterval(() => {
        setRewardCooldown((n) => {
          if (n <= 1) { window.clearInterval(timer); return 0; }
          return n - 1;
        });
      }, 1000);
    } catch {
      setRewardError('网络异常，请稍后重试');
    } finally {
      setRewardSending(false);
    }
  };

  /** 500 天奖励：校验并开通 */
  const claimReward = async () => {
    const email = rewardEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRewardError('请填写有效的邮箱地址');
      return;
    }
    if (!/^\d{6}$/.test(rewardCode.trim())) {
      setRewardError('请输入 6 位数字验证码');
      return;
    }
    setRewardClaiming(true);
    setRewardError('');
    try {
      const res = await fetch('/api/reward500', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim', email, code: rewardCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRewardError(data.error || '领取失败');
        return;
      }
      setRewardOk(true);
      // 刚领的会员马上写进全站登录态，用户切到语音朗读/作业系统不用重新登录
      if (data.userId) {
        setUnifiedUser({
          id: Number(data.userId),
          username: data.email,
          email: data.email,
          isVip: true,
          vipExpiresAt: data.vipExpiresAt,
        });
      }
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', agentId, content: `已为 ${email} 开通 LYJY 全站永久会员，有效期至 2099 年。欢迎一起走过下一个 500 天。` },
      ]);
    } catch {
      setRewardError('网络异常，请稍后重试');
    } finally {
      setRewardClaiming(false);
    }
  };

  const closeReward = () => {
    setShowReward(false);
    setRewardError('');
  };

  const remaining = estimatedRemaining();
  const remainingMsgs = Math.max(0, FREE_MESSAGES - userMsgCount);
  /** 只有悬停（或键盘聚焦）时才显示专员信息，默认中心只写「客服」 */
  const activeId = hovered;
  const activeAgent = hovered ? getAgent(hovered) : null;

  return (
    <div className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true" />

      <header className={styles.topbar}>
        <Link href="/" className={styles.back}>
          <span aria-hidden="true">←</span> 回到门户
        </Link>
        <span className={styles.sysChip}>
          <i /> SYS 0500
        </span>
        <span className={styles.spacer} />
        <button
          type="button"
          className={`${styles.fab} ${fbHighlight ? styles.fabHot : ''}`}
          onClick={() => setShowFeedback(true)}
          title="留言反馈"
          aria-label="留言反馈"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      </header>

      {!picked ? (
        /* ── 选择态：左文右环 ── */
        <section className={styles.pick}>
          <div className={styles.pickCopy}>
            <p className={styles.eyebrow}>CUSTOMER SERVICE</p>
            <h1 className={styles.pickTitle}>选一位专员，开始提问</h1>
            <p className={styles.pickLead}>把鼠标移到圆环上看看谁负责什么，点一下就进去。</p>
          </div>

          <div className={styles.ringWrap}>
            <svg className={styles.ringSvg} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
              <circle className={styles.orbit} cx={RING_C} cy={RING_C} r={RING_R} />
              <circle className={styles.orbitDash} cx={RING_C} cy={RING_C} r={RING_R - 50} />
              {CS_AGENTS.map((a, i) => {
                const p = nodePos(i, CS_AGENTS.length);
                return <line key={`s-${a.id}`} className={styles.spoke} x1={RING_C} y1={RING_C} x2={p.x} y2={p.y} />;
              })}
            </svg>

            {/* 中心面板：默认只说「客服」，悬停/选中时换成那位专员的名字与简介 */}
            <div className={`${styles.core} ${activeAgent ? styles.coreActive : ''}`}>
              {activeAgent ? (
                <>
                  <b>{activeAgent.name}</b>
                  <em>{activeAgent.desc}</em>
                </>
              ) : (
                <>
                  <b>客服</b>
                  <span>{CS_AGENTS.length} 位专员</span>
                </>
              )}
            </div>

            {CS_AGENTS.map((a, i) => {
              const p = nodePos(i, CS_AGENTS.length);
              const on = a.id === activeId;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`${styles.node} ${on ? styles.nodeOn : ''}`}
                  style={{ left: p.left, top: p.top }}
                  onClick={() => chooseAgent(a.id)}
                  onMouseEnter={() => setHovered(a.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(a.id)}
                  onBlur={() => setHovered(null)}
                  aria-label={`${a.name}：${a.desc}`}
                >
                  <i className={`fa-solid ${a.icon}`} />
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        /* ── 对话态 ── */
        <section className={styles.talk}>
          <div className={styles.talkHead}>
            <span className={styles.ico}>
              <i className={`fa-solid ${agent.icon}`} />
            </span>
            <div>
              <h2>{agent.name}</h2>
              <p>{agent.desc}</p>
            </div>
            <button type="button" className={styles.swap} onClick={() => setPicked(false)}>
              <i className="fa-solid fa-users-gear" /> 换专员
            </button>
          </div>

          <div className={styles.chat}>
            <div className={styles.thread}>
              {messages.map((msg, i) => {
                if (msg.role === 'notice') {
                  return (
                    <div key={i} className={styles.sysline}>
                      <i />
                      <span>{msg.content}</span>
                      <i />
                    </div>
                  );
                }

                const msgAgent: CsAgent | null = msg.role === 'assistant' ? getAgent(msg.agentId) : null;
                const suggestAgent = msg.suggest ? getAgent(msg.suggest) : null;
                const mine = msg.role === 'user';
                const hasReward = mine && msg.content.includes(REWARD_CODE);

                return (
                  <div key={i} className={`${styles.row} ${mine ? styles.rowMe : ''}`}>
                    <span className={styles.ico}>
                      <i className={`fa-solid ${mine ? 'fa-user' : msgAgent?.icon || 'fa-robot'}`} />
                    </span>
                    <div className={styles.msgWrap}>
                      {msgAgent ? <p className={styles.who}>{msgAgent.name}</p> : null}
                      <div className={`${styles.bubble} ${mine ? styles.bubbleMe : ''}`}>
                        <ChatMarkdown text={msg.content} />
                      </div>

                      {msg.truncated && !loading ? (
                        <button type="button" className={styles.truncated} onClick={() => void handleContinue(i)}>
                          <i className="fa-solid fa-arrow-down-long" /> 回答被长度限制截断，点此继续生成
                        </button>
                      ) : null}

                      {suggestAgent ? (
                        <div className={styles.suggest}>
                          <button type="button" className={styles.suggestBtn} onClick={() => chooseAgent(suggestAgent.id)}>
                            <i className="fa-solid fa-arrow-right-long" /> 转给{suggestAgent.name}
                          </button>
                        </div>
                      ) : null}

                      {hasReward ? (
                        <button type="button" className={styles.rewardCard} onClick={() => setShowReward(true)}>
                          <span className={styles.ico}><i className="fa-solid fa-gift" /></span>
                          <span>
                            <b>500 天纪念奖励 · 全站永久会员</b>
                            <small>点这里填写邮箱，领取 LYJY 所有站的永久会员</small>
                          </span>
                          <span aria-hidden="true">→</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {loading ? (
                <div className={styles.row}>
                  <span className={styles.ico}>
                    <i className={`fa-solid ${agent.icon}`} />
                  </span>
                  <div className={styles.msgWrap}>
                    <div className={styles.bubble}>
                      {streamingContent ? (
                        <>
                          <ChatMarkdown text={streamingContent} />
                          <span className={styles.caret} />
                          <div className={styles.meta}>
                            <span>已用 {formatTime(elapsedSeconds)}</span>
                            {remaining > 0 ? <span>预计还需 {formatTime(remaining)}</span> : null}
                          </div>
                        </>
                      ) : (
                        <>
                          <span className={styles.typing}>
                            <i />
                            <i />
                            <i />
                          </span>
                          <div className={styles.meta}>
                            <span>正在思考中… {formatTime(elapsedSeconds)}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className={styles.foot}>
            <div className={styles.footInner}>
              <div className={styles.composer}>
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`问${agent.shortName}点什么`}
                  aria-label="输入你的问题"
                />
                <button
                  type="button"
                  className={styles.send}
                  onClick={() => void handleSend()}
                  disabled={!input.trim() || loading}
                  aria-label="发送"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 19V5M5 12l7-7 7 7" />
                  </svg>
                </button>
              </div>
              <div className={styles.footRow}>
                <p className={styles.hint}>Enter 发送 · Shift + Enter 换行</p>
                {verified ? null : (
                  <p className={styles.quota}>
                    还能直接问 <b>{remainingMsgs}</b> 条，之后要过一次验证
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {showCaptcha ? <SliderCaptcha onSuccess={handleCaptchaSuccess} onClose={() => setShowCaptcha(false)} /> : null}

      {showFeedback ? (
        <FeedbackModal
          content={fbContent}
          contact={fbContact}
          sending={fbSending}
          error={fbError}
          onChangeContent={setFbContent}
          onChangeContact={setFbContact}
          onSubmit={() => void submitFeedback()}
          onClose={() => setShowFeedback(false)}
          hpRef={fbHpRef}
        />
      ) : null}

      {showReward ? (
        <div className={styles.mask} role="dialog" aria-modal="true" aria-label="500 天纪念奖励">
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h3>500 天纪念奖励</h3>
              <button type="button" className={styles.modalClose} onClick={closeReward} aria-label="关闭">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            {rewardOk ? (
              <div className={styles.rewardOk}>
                <i className="fa-solid fa-circle-check" />
                <b>永久会员已开通</b>
                <span>这个邮箱在 LYJY 所有站都是永久会员了。</span>
                <button type="button" className={styles.btnPrimary} style={{ marginTop: 18 }} onClick={closeReward}>
                  知道了
                </button>
              </div>
            ) : (
              <>
                <p className={styles.modalLead}>填邮箱收验证码，验证通过就开通 LYJY 全站永久会员。一个邮箱只能领一次。</p>

                <label className={styles.field}>
                  <span>邮箱</span>
                  <input
                    type="email"
                    value={rewardEmail}
                    onChange={(e) => setRewardEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </label>

                <label className={styles.field}>
                  <span>验证码</span>
                  <div className={styles.rewardGrid}>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={rewardCode}
                      onChange={(e) => setRewardCode(e.target.value)}
                      placeholder="6 位数字"
                    />
                    <button
                      type="button"
                      className={styles.codeBtn}
                      onClick={() => void sendRewardCode()}
                      disabled={rewardSending || rewardCooldown > 0}
                    >
                      {rewardCooldown > 0 ? `${rewardCooldown}s` : rewardSending ? '发送中…' : rewardSent ? '重发' : '发验证码'}
                    </button>
                  </div>
                </label>

                {rewardError ? <p className={styles.error}>{rewardError}</p> : null}

                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => void claimReward()}
                  disabled={rewardClaiming}
                >
                  {rewardClaiming ? '开通中…' : '领取永久会员'}
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
