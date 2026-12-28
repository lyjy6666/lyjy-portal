'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Headset,
  Menu,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import ChatMarkdown from '@/components/ChatMarkdown';
import { setUnifiedUser } from '@/lib/unifiedAuth';
import {
  CS_AGENTS,
  DEFAULT_AGENT_ID,
  getAgent,
  type CsAgent,
  type CsAgentId,
} from '@/data/csAgents';
import { QUICK_QUESTIONS } from './quick-questions';
import styles from './page.module.css';

const SUGGEST_RE = /<<<CS_SUGGEST:([a-z]+)>>>/;
const TRUNCATED_RE = /<<<CS_TRUNCATED>>>/;
const stripSuggest = (text: string) =>
  text.replace(SUGGEST_RE, '').replace(TRUNCATED_RE, '').replace(/<<<CS_[A-Z_]*$/, '');

const VERIFIED_KEY = 'cs_verified';
const FREE_MESSAGES = 3;
const REWARD_CODE = '500天纪念奖励';
const INITIAL_AGENT = getAgent(DEFAULT_AGENT_ID);

interface Message {
  role: 'user' | 'assistant' | 'notice';
  content: string;
  agentId?: CsAgentId;
  suggest?: CsAgentId;
  truncated?: boolean;
}

function SliderCaptcha({ onSuccess, onClose }: { onSuccess: () => void; onClose: () => void }) {
  const [offsetX, setOffsetX] = useState(0);
  const [verified, setVerified] = useState(false);
  const [failed, setFailed] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const draggingRef = useRef(false);
  const offsetXRef = useRef(0);
  const verifiedRef = useRef(false);
  const resetTimerRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
  }, []);

  const maxOffset = () => (trackRef.current?.clientWidth ?? 300) - 46;
  const handleStart = (clientX: number) => {
    if (verifiedRef.current) return;
    draggingRef.current = true;
    setFailed(false);
    startXRef.current = clientX - offsetXRef.current;
  };
  const handleMove = (clientX: number) => {
    if (!draggingRef.current || verifiedRef.current) return;
    const max = maxOffset();
    let x = clientX - startXRef.current;
    if (x < 0) x = 0;
    if (x > max) x = max;
    offsetXRef.current = x;
    setOffsetX(x);
  };
  const handleEnd = () => {
    if (!draggingRef.current || verifiedRef.current) return;
    draggingRef.current = false;
    if (offsetXRef.current >= maxOffset() - 3) {
      verifiedRef.current = true;
      setVerified(true);
      successTimerRef.current = window.setTimeout(onSuccess, 600);
    } else {
      setFailed(true);
      resetTimerRef.current = window.setTimeout(() => {
        offsetXRef.current = 0;
        setOffsetX(0);
        setFailed(false);
      }, 520);
    }
  };
  const handleMouseDown = (event: React.MouseEvent) => {
    event.preventDefault();
    handleStart(event.clientX);
    const onMove = (moveEvent: MouseEvent) => handleMove(moveEvent.clientX);
    const onUp = () => {
      handleEnd();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  const handleTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    handleStart(touch.clientX);
    const onMove = (moveEvent: TouchEvent) => {
      const current = moveEvent.touches[0];
      if (current) handleMove(current.clientX);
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
            <X size={17} />
          </button>
        </div>
        <p className={styles.modalLead}>继续提问前，把滑块拖到最右边确认一下你是真人。</p>
        <div className={styles.track} ref={trackRef}>
          <div className={`${styles.trackFill} ${verified ? styles.trackFillOk : failed ? styles.trackFillBad : ''}`} style={{ width: `${progress}%` }} />
          {verified ? (
            <span className={`${styles.trackText} ${styles.trackTextOk}`}><Check size={15} /> 验证通过</span>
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
            {verified ? <Check size={17} /> : <ArrowRight size={17} />}
          </div>
        </div>
        <p className={styles.capNote}>验证一次后长期有效，不会反复打扰你。</p>
      </div>
    </div>
  );
}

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
  onChangeContent: (value: string) => void;
  onChangeContact: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  hpRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className={styles.mask} role="dialog" aria-modal="true" aria-label="留言反馈">
      <div className={styles.modal}>
        <div className={styles.modalHead}>
          <h3>留言反馈</h3>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="关闭"><X size={17} /></button>
        </div>
        <p className={styles.modalLead}>内容会直接发到站长邮箱。留个联系方式的话，方便回复你。</p>
        <label className={styles.field}>
          <span>反馈内容</span>
          <textarea value={content} onChange={(event) => onChangeContent(event.target.value)} placeholder="遇到的问题、想要的改进，或者任何想说的" />
        </label>
        <label className={styles.field}>
          <span>联系方式（可选）</span>
          <input type="text" value={contact} onChange={(event) => onChangeContact(event.target.value)} placeholder="邮箱或 QQ，方便回复你" />
        </label>
        <input ref={hpRef} className={styles.hp} tabIndex={-1} autoComplete="off" aria-hidden="true" />
        {error ? <p className={styles.error}>{error}</p> : null}
        <button type="button" className={styles.btnPrimary} onClick={onSubmit} disabled={sending}>
          {sending ? '发送中…' : '发给站长'}
        </button>
      </div>
    </div>
  );
}

export default function CustomerServicePage() {
  const [agentId, setAgentId] = useState<CsAgentId>(INITIAL_AGENT.id);
  const agent = getAgent(agentId);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: INITIAL_AGENT.greeting, agentId: INITIAL_AGENT.id },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [userMsgCount, setUserMsgCount] = useState(0);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [verified, setVerified] = useState(false);
  const [mobileAgentsOpen, setMobileAgentsOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const [showFeedback, setShowFeedback] = useState(false);
  const [fbContent, setFbContent] = useState('');
  const [fbContact, setFbContact] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [fbError, setFbError] = useState('');
  const [fbHighlight, setFbHighlight] = useState(false);
  const fbHpRef = useRef<HTMLInputElement>(null);

  const [showReward, setShowReward] = useState(false);
  const [rewardEmail, setRewardEmail] = useState('');
  const [rewardCode, setRewardCode] = useState('');
  const [rewardSending, setRewardSending] = useState(false);
  const [rewardClaiming, setRewardClaiming] = useState(false);
  const [rewardError, setRewardError] = useState('');
  const [rewardOk, setRewardOk] = useState(false);
  const [rewardSent, setRewardSent] = useState(false);
  const [rewardCooldown, setRewardCooldown] = useState(0);

  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('agent');
    const prefill = params.get('prefill');
    const initial = getAgent(fromUrl);
    if (fromUrl && initial.id !== INITIAL_AGENT.id) {
      setAgentId(initial.id);
      setMessages([{ role: 'assistant', content: initial.greeting, agentId: initial.id }]);
    }
    if (prefill) setInput(prefill.slice(0, 500));
    try {
      if (localStorage.getItem(VERIFIED_KEY) === '1') setVerified(true);
    } catch { /* 忽略 */ }
  }, []);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
  }, [messages, streamingContent, loading]);

  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 132)}px`;
  }, [input]);

  useEffect(() => {
    if (!mobileAgentsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileAgentsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileAgentsOpen]);

  useEffect(() => {
    if (loading && !streamingContent) {
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000);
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

  const chooseAgent = (next: CsAgentId) => {
    if (loading) return;
    const target = getAgent(next);
    setMobileAgentsOpen(false);
    if (target.id === agentId) return;
    setAgentId(target.id);
    setMessages((previous) => [
      ...previous,
      { role: 'notice', content: `已切换到「${target.name}」` },
      { role: 'assistant', content: target.greeting, agentId: target.id },
    ]);
    setInput('');
  };

  const resetConversation = () => {
    if (loading) return;
    setMessages([{ role: 'assistant', content: agent.greeting, agentId: agent.id }]);
    setInput('');
    setStreamingContent('');
  };

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || loading) return;
    if (!verified && userMsgCount >= FREE_MESSAGES) {
      setInput(text);
      setShowCaptcha(true);
      return;
    }

    const userMessage: Message = { role: 'user', content: text };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setStreamingContent('');
    setElapsedSeconds(0);
    setUserMsgCount((count) => count + 1);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId,
          messages: newMessages.filter((message) => message.role !== 'notice').map((message) => ({ role: message.role, content: message.content })),
        }),
      });

      if (!response.ok) {
        setMessages((previous) => [...previous, { role: 'assistant', content: '抱歉，客服服务暂时不可用，请稍后再试。', agentId }]);
        return;
      }

      const sensitive = response.headers.get('X-Cs-Sensitive') === '1';
      if (response.headers.get('X-Cs-Feedback') === '1') {
        setFbHighlight(true);
        window.setTimeout(() => setFbHighlight(false), 10000);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setMessages((previous) => [...previous, { role: 'assistant', content: '抱歉，响应读取失败，请稍后再试。', agentId }]);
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

      const marker = accumulated.match(SUGGEST_RE);
      const suggest = marker && marker[1] !== agentId ? (marker[1] as CsAgentId) : undefined;
      const truncated = TRUNCATED_RE.test(accumulated);
      const content = stripSuggest(accumulated).trim();

      if (content) {
        setMessages((previous) => [...previous, { role: 'assistant', content, agentId, suggest, truncated }]);
      } else {
        setMessages((previous) => [...previous, { role: 'assistant', content: '抱歉，我没有理解你的问题，请换一种方式提问。', agentId }]);
      }
      setStreamingContent('');

      if (sensitive) {
        setVerified(false);
        setUserMsgCount(0);
        try { localStorage.removeItem(VERIFIED_KEY); } catch { /* 忽略 */ }
        setMessages((previous) => [...previous, { role: 'notice', content: '检测到敏感提问，下次提问需要重新完成验证' }]);
      }
    } catch {
      setMessages((previous) => [...previous, { role: 'assistant', content: '网络异常，请检查网络连接后重试。', agentId }]);
      setStreamingContent('');
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async (messageIndex: number) => {
    if (loading) return;
    const history = messages.slice(0, messageIndex + 1).filter((message) => message.role !== 'notice');
    const payload = [
      ...history.map((message) => ({ role: message.role, content: message.content })),
      { role: 'user', content: '继续（接着上面断掉的地方往下写，不要重复已写过的内容）' },
    ];

    setLoading(true);
    setStreamingContent('');
    setElapsedSeconds(0);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, messages: payload }),
      });
      if (!response.ok) return;
      const reader = response.body?.getReader();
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
      setMessages((previous) => previous.map((message, index) => {
        if (index !== messageIndex) return message;
        return more
          ? { ...message, content: `${message.content}\n${more}`, truncated: stillTruncated }
          : { ...message, truncated: false };
      }));
    } catch { /* 保持原样 */ } finally {
      setStreamingContent('');
      setLoading(false);
    }
  };

  const copyMessage = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1600);
    } catch { /* 忽略 */ }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  const submitFeedback = async () => {
    const content = fbContent.trim();
    if (!content) {
      setFbError('请填写反馈内容');
      return;
    }
    setFbSending(true);
    setFbError('');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, contact: fbContact.trim(), website: fbHpRef.current?.value || '' }),
      });
      const data = await response.json().catch(() => ({}) as { ok?: boolean; error?: string });
      if (response.ok && data.ok) {
        setShowFeedback(false);
        setFbContent('');
        setFbContact('');
        setMessages((previous) => [...previous, { role: 'assistant', agentId, content: '已收到你的反馈并发送给站长，感谢你的建议！' }]);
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
    try { localStorage.setItem(VERIFIED_KEY, '1'); } catch { /* 忽略 */ }
  };

  const sendRewardCode = async () => {
    const email = rewardEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRewardError('请填写有效的邮箱地址');
      return;
    }
    setRewardSending(true);
    setRewardError('');
    try {
      const response = await fetch('/api/email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', purpose: 'reward', email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setRewardError(data.error || '验证码发送失败');
        return;
      }
      setRewardSent(true);
      setRewardCooldown(60);
      const timer = window.setInterval(() => {
        setRewardCooldown((value) => {
          if (value <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return value - 1;
        });
      }, 1000);
    } catch {
      setRewardError('网络异常，请稍后重试');
    } finally {
      setRewardSending(false);
    }
  };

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
      const response = await fetch('/api/reward500', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim', email, code: rewardCode.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setRewardError(data.error || '领取失败');
        return;
      }
      setRewardOk(true);
      if (data.userId) {
        setUnifiedUser({ id: Number(data.userId), username: data.email, email: data.email, isVip: true, vipExpiresAt: data.vipExpiresAt });
      }
      setMessages((previous) => [...previous, { role: 'assistant', agentId, content: `已为 ${email} 开通 LYJY 全站永久会员，有效期至 2099 年。欢迎一起走过下一个 500 天。` }]);
    } catch {
      setRewardError('网络异常，请稍后重试');
    } finally {
      setRewardClaiming(false);
    }
  };

  const remaining = estimatedRemaining();
  const remainingMsgs = Math.max(0, FREE_MESSAGES - userMsgCount);
  const hasUserMessage = messages.some((message) => message.role === 'user');
  const quickQuestions = QUICK_QUESTIONS[agentId];

  return (
    <div className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true" />

      <aside className={styles.sidebar} data-open={mobileAgentsOpen} aria-label="客服专员列表">
        <div className={styles.sideBrand}>
          <span className={styles.brandMark} aria-hidden="true"><Headset size={19} /></span>
          <div><b>LYJY 客服</b><small>ONLINE SERVICE</small></div>
        </div>

        <div className={styles.sideStatus}>
          <span><i /> 服务在线</span>
          <small>{CS_AGENTS.length} 位专员</small>
        </div>

        <div className={styles.sideSectionTitle}>
          <span>选择专员</span>
          <small>按问题快速切换</small>
        </div>

        <div className={styles.agentList}>
          {CS_AGENTS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-active={item.id === agentId}
              onClick={() => chooseAgent(item.id)}
              disabled={loading}
              aria-current={item.id === agentId ? 'true' : undefined}
              className={styles.agentItem}
            >
              <span className={styles.agentIcon} aria-hidden="true"><i className={`fa-solid ${item.icon}`} /></span>
              <span className={styles.agentText}>
                <b>{item.shortName}</b>
                <small>{item.desc}</small>
              </span>
              {item.id === agentId ? <span className={styles.activeDot} aria-hidden="true" /> : null}
            </button>
          ))}
        </div>

        <div className={styles.sideActions}>
          <button type="button" onClick={() => setShowFeedback(true)} data-hot={fbHighlight}>
            <MessageCircle size={16} /> 留言反馈
          </button>
          <Link href="/"><ArrowLeft size={16} /> 返回门户</Link>
        </div>
      </aside>

      {mobileAgentsOpen ? <button type="button" className={styles.drawerScrim} onClick={() => setMobileAgentsOpen(false)} aria-label="关闭专员列表" /> : null}

      <main className={styles.main}>
        <header className={styles.chatHeader}>
          <button type="button" className={styles.menuButton} onClick={() => setMobileAgentsOpen(true)} aria-label="打开专员列表">
            <Menu size={20} />
          </button>
          <span className={styles.headerAvatar} aria-hidden="true"><i className={`fa-solid ${agent.icon}`} /></span>
          <div className={styles.headerCopy}>
            <h1>{agent.name}</h1>
            <p><span /> 在线 · {agent.desc}</p>
          </div>
          <Link href={agent.route} className={styles.routeLink}>前往页面 <ExternalLink size={14} /></Link>
          <button type="button" className={styles.newChat} onClick={resetConversation} disabled={loading}>
            <Plus size={16} /> 新对话
          </button>
        </header>

        <div className={styles.chatBody} ref={threadRef}>
          <div className={styles.thread}>
            {!hasUserMessage ? (
              <section className={styles.welcome}>
                <div className={styles.welcomeIcon} aria-hidden="true"><i className={`fa-solid ${agent.icon}`} /></div>
                <p className={styles.eyebrow}>LYJY SUPPORT</p>
                <h2>你好，我是{agent.shortName}</h2>
                <p className={styles.welcomeLead}>{agent.desc}。你可以直接问，或者从下面这些常见问题开始。</p>
                <div className={styles.quickGrid}>
                  {quickQuestions.map((question) => (
                    <button key={question} type="button" onClick={() => void sendMessage(question)} disabled={loading}>
                      <span>{question}</span><ArrowRight size={15} />
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {messages.map((message, index) => {
              if (message.role === 'notice') {
                return (
                  <div key={index} className={styles.sysline}>
                    <i /><span>{message.content}</span><i />
                  </div>
                );
              }

              const messageAgent: CsAgent | null = message.role === 'assistant' ? getAgent(message.agentId) : null;
              const suggestAgent = message.suggest ? getAgent(message.suggest) : null;
              const mine = message.role === 'user';
              const hasReward = mine && message.content.includes(REWARD_CODE);

              return (
                <div key={index} className={`${styles.row} ${mine ? styles.rowMe : ''}`}>
                  <span className={styles.messageAvatar} aria-hidden="true">
                    <i className={`fa-solid ${mine ? 'fa-user' : messageAgent?.icon || 'fa-robot'}`} />
                  </span>
                  <div className={styles.msgWrap}>
                    {messageAgent ? <p className={styles.who}>{messageAgent.name}</p> : null}
                    <div className={`${styles.bubble} ${mine ? styles.bubbleMe : ''}`}>
                      <ChatMarkdown text={message.content} />
                    </div>

                    {!mine ? (
                      <button type="button" className={styles.copyButton} onClick={() => void copyMessage(message.content, index)}>
                        {copiedIndex === index ? <Check size={13} /> : <Copy size={13} />}
                        {copiedIndex === index ? '已复制' : '复制回答'}
                      </button>
                    ) : null}

                    {message.truncated && !loading ? (
                      <button type="button" className={styles.truncated} onClick={() => void handleContinue(index)}>
                        <RefreshCw size={14} /> 回答被长度限制截断，点此继续生成
                      </button>
                    ) : null}

                    {suggestAgent ? (
                      <div className={styles.suggest}>
                        <button type="button" className={styles.suggestBtn} onClick={() => chooseAgent(suggestAgent.id)}>
                          转给{suggestAgent.name} <ArrowRight size={14} />
                        </button>
                      </div>
                    ) : null}

                    {hasReward ? (
                      <button type="button" className={styles.rewardCard} onClick={() => setShowReward(true)}>
                        <span className={styles.rewardIcon}><Gift size={18} /></span>
                        <span><b>500 天纪念奖励 · 全站永久会员</b><small>点这里填写邮箱，领取 LYJY 所有站的永久会员</small></span>
                        <ArrowRight size={16} />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {loading ? (
              <div className={styles.row}>
                <span className={styles.messageAvatar} aria-hidden="true"><i className={`fa-solid ${agent.icon}`} /></span>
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
                        <span className={styles.typing}><i /><i /><i /></span>
                        <div className={styles.meta}><span>正在思考中… {formatTime(elapsedSeconds)}</span></div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <footer className={styles.composerArea}>
          {fbHighlight ? (
            <div className={styles.feedbackTip}>
              <MessageCircle size={15} />
              <span>这个问题建议直接留言给站长处理</span>
              <button type="button" onClick={() => setShowFeedback(true)}>去反馈</button>
            </div>
          ) : null}
          <div className={styles.composer}>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`问${agent.shortName}点什么…`}
              aria-label="输入你的问题"
            />
            <button type="button" className={styles.send} onClick={() => void sendMessage(input)} disabled={!input.trim() || loading} aria-label="发送">
              {loading ? <RefreshCw size={17} className={styles.spin} /> : <Send size={17} />}
            </button>
          </div>
          <div className={styles.composerMeta}>
            <span className={styles.hint}>Enter 发送 · Shift + Enter 换行</span>
            <div className={styles.composerActions}>
              {!verified ? <span className={styles.quota}>免费提问 <b>{remainingMsgs}</b> 条</span> : <span className={styles.quota}><Sparkles size={12} /> 已验证</span>}
              <button type="button" onClick={() => setShowFeedback(true)}><MessageCircle size={14} /> 留言反馈</button>
            </div>
          </div>
        </footer>
      </main>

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
              <button type="button" className={styles.modalClose} onClick={() => { setShowReward(false); setRewardError(''); }} aria-label="关闭"><X size={17} /></button>
            </div>
            {rewardOk ? (
              <div className={styles.rewardOk}>
                <Check size={30} />
                <b>永久会员已开通</b>
                <span>这个邮箱在 LYJY 所有站都是永久会员了。</span>
                <button type="button" className={styles.btnPrimary} onClick={() => setShowReward(false)}>知道了</button>
              </div>
            ) : (
              <>
                <p className={styles.modalLead}>填邮箱收验证码，验证通过就开通 LYJY 全站永久会员。一个邮箱只能领一次。</p>
                <label className={styles.field}>
                  <span>邮箱</span>
                  <input type="email" value={rewardEmail} onChange={(event) => setRewardEmail(event.target.value)} placeholder="name@example.com" />
                </label>
                <label className={styles.field}>
                  <span>验证码</span>
                  <div className={styles.rewardGrid}>
                    <input type="text" inputMode="numeric" maxLength={6} value={rewardCode} onChange={(event) => setRewardCode(event.target.value)} placeholder="6 位数字" />
                    <button type="button" className={styles.codeBtn} onClick={() => void sendRewardCode()} disabled={rewardSending || rewardCooldown > 0}>
                      {rewardCooldown > 0 ? `${rewardCooldown}s` : rewardSending ? '发送中…' : rewardSent ? '重发' : '发验证码'}
                    </button>
                  </div>
                </label>
                {rewardError ? <p className={styles.error}>{rewardError}</p> : null}
                <button type="button" className={styles.btnPrimary} onClick={() => void claimReward()} disabled={rewardClaiming}>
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
