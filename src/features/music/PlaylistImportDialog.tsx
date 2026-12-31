'use client';

/**
 * 免费音乐·导入外部歌单（电脑居中弹窗，手机底部面板）。
 * 三个来源：粘贴链接/ID、关键词搜歌单、平台扫码或粘 Cookie 读取「我喜欢的音乐 / 我的歌单」。
 * 选定后先预览曲目，再建新歌单或追加到已有歌单。
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, Heart, Link2, ListMusic, Loader2, QrCode, RefreshCw, Search, Sparkles, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import type { PlaylistSummary } from '@/lib/music/playlistImport';
import { SOURCE_LABELS, SOURCES, type SourceId, type TrackRef } from '@/lib/music/types';
import BottomSheet from './BottomSheet';

interface PreviewData {
  playlist: PlaylistSummary;
  tracks: TrackRef[];
  totalCount: number;
  truncated: boolean;
}

export interface ImportOutcome {
  ok: boolean;
  message?: string;
  playlistId?: string;
}

interface PlaylistImportDialogProps {
  open: boolean;
  phone: boolean;
  playlists: { id: string; name: string }[];
  onClose: () => void;
  onImport: (name: string, tracks: TrackRef[], targetId?: string) => ImportOutcome;
  onOpenPlaylist: (id: string) => void;
}

type Tab = 'link' | 'search' | 'mine';
type QrPlatform = 'netease' | 'qq';

interface QrInfo {
  platform: QrPlatform;
  sessionId: string;
  qrImage?: string;
  status: 'loading' | 'waiting' | 'scanned' | 'expired' | 'error';
  message?: string;
}

const CRED_KEY = (pf: string) => `lyjy_music_platform_cred_${pf}`;

function readSavedCred(pf: string): string {
  try { return localStorage.getItem(CRED_KEY(pf)) || ''; } catch { return ''; }
}
function saveCred(pf: string, cred: string) {
  try {
    if (cred) localStorage.setItem(CRED_KEY(pf), cred);
    else localStorage.removeItem(CRED_KEY(pf));
  } catch { /* 隐私模式忽略 */ }
}

async function apiPost(url: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return data && typeof data === 'object' ? data as Record<string, unknown> : {};
}

export default function PlaylistImportDialog({ open, phone, playlists, onClose, onImport, onOpenPlaylist }: PlaylistImportDialogProps) {
  const [tab, setTab] = useState<Tab>('link');
  const [linkPlatform, setLinkPlatform] = useState<SourceId | 'auto'>('auto');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [searchKw, setSearchKw] = useState('');
  const [searchPlatform, setSearchPlatform] = useState<SourceId | 'all'>('all');
  const [results, setResults] = useState<PlaylistSummary[]>([]);
  const [searched, setSearched] = useState(false);
  const [previewingKey, setPreviewingKey] = useState('');

  const [minePlatform, setMinePlatform] = useState<QrPlatform>('netease');
  const [loginMode, setLoginMode] = useState<'qr' | 'cookie'>('qr');
  const [cookieText, setCookieText] = useState('');
  const [credential, setCredential] = useState('');
  const [profileName, setProfileName] = useState('');
  const [myLists, setMyLists] = useState<PlaylistSummary[] | null>(null);
  const [qr, setQr] = useState<QrInfo | null>(null);
  const qrSeq = useRef(0);

  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [importName, setImportName] = useState('');
  const [targetId, setTargetId] = useState<string>('__new__');

  // 每次打开都从干净状态开始（已登录平台的加密凭证保留在 localStorage，不用每次重扫）
  useEffect(() => {
    if (!open) return;
    setPreview(null);
    setError('');
    setTab('link');
  }, [open]);

  const loadMyLists = useCallback(async (pf: QrPlatform, cred: string) => {
    setBusy(true);
    setError('');
    try {
      const data = await apiPost('/api/music/platform-auth', { action: 'playlists', credential: cred });
      if (data.error) {
        saveCred(pf, '');
        setCredential('');
        setMyLists(null);
        setError(String(data.error));
        return false;
      }
      setProfileName(String(data.nickname || '已登录'));
      const items = Array.isArray(data.items) ? data.items as PlaylistSummary[] : [];
      items.sort((a, b) => Number(Boolean(b.isLiked)) - Number(Boolean(a.isLiked)));
      setMyLists(items);
      return true;
    } catch {
      setError('网络异常，没读到你的歌单');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const createQr = useCallback(async (pf: QrPlatform) => {
    const seq = ++qrSeq.current;
    setQr({ platform: pf, sessionId: '', status: 'loading' });
    try {
      const data = await apiPost('/api/music/platform-auth', { action: 'qr-create', platform: pf });
      if (seq !== qrSeq.current) return;
      if (data.error || !data.sessionId) {
        setQr({ platform: pf, sessionId: '', status: 'error', message: String(data.error || '二维码生成失败') });
        return;
      }
      setQr({
        platform: pf,
        sessionId: String(data.sessionId),
        qrImage: typeof data.qrImage === 'string' ? data.qrImage : undefined,
        status: 'waiting',
      });
    } catch {
      if (seq === qrSeq.current) setQr({ platform: pf, sessionId: '', status: 'error', message: '网络异常，点击刷新重试' });
    }
  }, []);

  // 进入「我的收藏」标签且无凭证时加载二维码或恢复已保存凭证
  useEffect(() => {
    if (!open || tab !== 'mine' || preview) return;
    const saved = credential || readSavedCred(minePlatform);
    if (saved) {
      if (saved !== credential) setCredential(saved);
      if (!myLists) void loadMyLists(minePlatform, saved);
      return;
    }
    if (loginMode === 'qr' && (!qr || qr.platform !== minePlatform)) {
      void createQr(minePlatform);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, minePlatform, loginMode, credential, myLists, preview]);

  // 切换平台标签时清空该平台列表状态并重新读凭证
  const switchMinePlatform = (pf: QrPlatform) => {
    setMinePlatform(pf);
    setError('');
    setMyLists(null);
    setQr(null);
    setCredential(readSavedCred(pf));
    qrSeq.current += 1;
  };

  // 轮询扫码状态
  useEffect(() => {
    if (!open || !qr || !qr.sessionId || (qr.status !== 'waiting' && qr.status !== 'scanned')) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiPost('/api/music/platform-auth', {
          action: 'qr-poll', platform: qr.platform, sessionId: qr.sessionId,
        });
        if (cancelled) return;
        if (data.status === 'ok' && data.credential) {
          const cred = String(data.credential);
          const pf = qr.platform;
          saveCred(pf, cred);
          setCredential(cred);
          setProfileName(String((data.profile as { nickname?: string })?.nickname || '已登录'));
          setQr(null);
          toast.success('平台登录成功，正在读取你的歌单…');
          // credential 变化会自动触发上面的 effect 去 loadMyLists，这里不再重复调用
        } else if (data.status === 'waiting' || (!data.status && !data.error)) {
          // 关键：等待扫码时也要换一个新对象，让依赖 qr 的 effect 重新排下一次 2 秒轮询；
          // 否则第一次轮询拿到 waiting 后就不再有后续请求，用户扫码确认了页面也没反应。
          setQr((cur) => (cur ? { ...cur } : null));
        } else if (data.status === 'scanned') {
          setQr((cur) => (cur ? { ...cur, status: 'scanned' } : null));
        } else if (data.status === 'expired') {
          setQr((cur) => (cur ? { ...cur, status: 'expired', message: '二维码已过期，点击刷新' } : null));
        } else if (data.status === 'error' || data.error) {
          const msg = String(data.message || data.error || '扫码异常');
          // 网络超时不打断，下一轮继续；业务错误停下来给用户看
          if (msg.includes('超时')) {
            setQr((cur) => (cur ? { ...cur } : null));
          } else {
            setQr((cur) => (cur ? { ...cur, status: 'error', message: msg } : null));
          }
        } else if (data.status === 'ok') {
          setQr((cur) => (cur ? { ...cur, status: 'error', message: '登录成功但没拿到凭证，请刷新二维码重试' } : null));
        }
      } catch {
        // 单次网络失败也继续下一轮，别把轮询循环断了
        if (!cancelled) setQr((cur) => (cur ? { ...cur } : null));
      }
    }, 2000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, qr, loadMyLists]);

  const runPreview = async (payload: Record<string, unknown>, fallbackName?: string) => {
    setBusy(true);
    setError('');
    try {
      const data = await apiPost('/api/music/playlist', { action: 'preview', ...payload });
      if (data.error || !data.playlist) {
        setError(String(data.error || '没拉到歌单内容'));
        return;
      }
      const p = data.playlist as PlaylistSummary;
      const d: PreviewData = {
        playlist: { ...p, name: p.name || fallbackName || '导入的歌单' },
        tracks: (data.tracks as TrackRef[]) || [],
        totalCount: Number(data.totalCount) || (data.tracks as TrackRef[])?.length || 0,
        truncated: Boolean(data.truncated),
      };
      if (!d.tracks.length) {
        setError('这张歌单是空的，没拿到曲目');
        return;
      }
      setPreview(d);
      setImportName(d.playlist.name.slice(0, 24));
      setTargetId('__new__');
    } catch {
      setError('网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const onLinkSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    if (!text.includes('http') && !/^\d+$/.test(text)) {
      setSearchKw(text);
      setTab('search');
      void runSearch(text);
      return;
    }
    void runPreview({ input: text, platform: linkPlatform, credential: credential || undefined });
  };

  const runSearch = async (kwOverride?: string) => {
    const kw = (kwOverride ?? searchKw).trim();
    if (!kw || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/music/playlist?action=search&keyword=${encodeURIComponent(kw)}&platform=${searchPlatform}`);
      const data = await res.json();
      if (data.error) setError(String(data.error));
      setResults(Array.isArray(data.items) ? data.items : []);
      setSearched(true);
    } catch {
      setError('搜索失败，请检查网络后重试');
    } finally {
      setBusy(false);
    }
  };

  const submitCookieLogin = async (event: FormEvent) => {
    event.preventDefault();
    if (!cookieText.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await apiPost('/api/music/platform-auth', { action: 'cookie-login', platform: minePlatform, cookie: cookieText });
      if (data.error || !data.credential) {
        setError(String(data.error || 'Cookie 验证未通过'));
        return;
      }
      const cred = String(data.credential);
      saveCred(minePlatform, cred);
      setCookieText('');
      setCredential(cred);
      setProfileName(String((data.profile as { nickname?: string })?.nickname || '已登录'));
      toast.success('验证通过，正在读取歌单…');
      await loadMyLists(minePlatform, cred);
    } catch {
      setError('网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const previewUserList = async (item: PlaylistSummary) => {
    if (!credential || busy) return;
    setPreviewingKey(item.id);
    try {
      const data = await apiPost('/api/music/playlist', {
        action: 'preview-user', platform: minePlatform, listId: item.id, credential, hintName: item.name,
      });
      if (data.error || !data.playlist) {
        setError(String(data.error || '读取失败'));
        return;
      }
      const tracks = (data.tracks as TrackRef[]) || [];
      if (!tracks.length) {
        setError(`「${item.name}」里没有可导入的歌曲（可能是空歌单）`);
        return;
      }
      const p = data.playlist as PlaylistSummary;
      const d: PreviewData = {
        playlist: p, tracks, totalCount: Number(data.totalCount) || tracks.length, truncated: Boolean(data.truncated),
      };
      setPreview(d);
      setImportName(item.name.slice(0, 24));
      setTargetId('__new__');
      setError('');
    } catch {
      setError('网络异常，读取超时');
    } finally {
      setPreviewingKey('');
    }
  };

  const doImport = () => {
    if (!preview || busy) return;
    setBusy(true);
    setError('');
    const name = targetId === '__new__' ? importName.trim() : preview.playlist.name;
    if (targetId === '__new__' && !name) {
      setError('给歌单起个名字吧');
      setBusy(false);
      return;
    }
    const outcome = onImport(name, preview.tracks, targetId === '__new__' ? undefined : targetId);
    setBusy(false);
    if (!outcome.ok || !outcome.playlistId) {
      setError(outcome.message || '导入失败');
      return;
    }
    toast.success(outcome.message || '歌单导入成功');
    onOpenPlaylist(outcome.playlistId);
    onClose();
  };

  /* ------------------------------------------------------------ 各块 UI */

  const renderPreview = () => preview && (
    <div className="cl-music-import-preview">
      <button type="button" className="cl-music-import-back" onClick={() => setPreview(null)}>
        <ChevronLeft size={15} aria-hidden /> 返回继续选歌单
      </button>

      <div className="cl-music-import-preview-head">
        <span className="cl-music-import-cover">
          {preview.playlist.cover ? <img src={preview.playlist.cover} alt="" referrerPolicy="no-referrer" /> : <ListMusic size={22} aria-hidden />}
        </span>
        <div>
          <div className="cl-music-import-preview-title">{preview.playlist.name}</div>
          <p className="cl-music-import-muted">
            {SOURCE_LABELS[preview.playlist.platform]} · 共 {preview.totalCount} 首，本次导入 {preview.tracks.length} 首
          </p>
        </div>
      </div>

      {preview.truncated ? (
        <p className="cl-music-import-warn">歌单超过 1000 首，受单张歌单容量限制只导入前 1000 首。</p>
      ) : null}

      <div className="cl-music-import-field">
        <label className="cl-music-import-label">导入方式</label>
        <select className="cl-music-import-select" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          <option value="__new__">新建一张歌单</option>
          {playlists.map((p) => <option key={p.id} value={p.id}>追加到已有歌单「{p.name}」（自动去重）</option>)}
        </select>
      </div>

      {targetId === '__new__' ? (
        <div className="cl-music-import-field">
          <label className="cl-music-import-label">歌单名称（最长 24 字）</label>
          <input
            className="cl-music-import-input"
            value={importName}
            maxLength={24}
            onChange={(e) => setImportName(e.target.value)}
            placeholder="歌单名称"
          />
        </div>
      ) : null}

      <p className="cl-music-import-label">曲目预览（前 {Math.min(preview.tracks.length, 60)} 首）</p>
      <ul className="cl-music-import-tracks">
        {preview.tracks.slice(0, 60).map((t, i) => (
          <li key={`${t.source}:${t.id}:${i}`} className="cl-music-import-track">
            <span className="cl-music-import-num">{i + 1}</span>
            <span className="cl-music-import-song">
              <strong>{t.title}</strong>
              <small>{t.artist}</small>
            </span>
            <span className="cl-music-import-src">{SOURCE_LABELS[t.source]}</span>
          </li>
        ))}
      </ul>
      {preview.tracks.length > 60 ? (
        <p className="cl-music-import-muted cl-music-import-more">其余 {preview.tracks.length - 60} 首已一并放入导入队列，导入后即可查看播放。</p>
      ) : null}
    </div>
  );

  const renderLinkTab = () => (
    <form onSubmit={onLinkSubmit} className="cl-music-import-pane">
      <p className="cl-music-import-hint">支持网易云、QQ、酷狗、酷我、咪咕的公开歌单分享链接或纯数字歌单 ID。输入歌单关键词也可以直接帮你搜歌单。</p>
      <div className="cl-music-import-pills">
        <button type="button" className={`cl-music-import-pill${linkPlatform === 'auto' ? ' is-active' : ''}`} onClick={() => setLinkPlatform('auto')}>自动识别</button>
        {SOURCES.map((s) => (
          <button key={s} type="button" className={`cl-music-import-pill${linkPlatform === s ? ' is-active' : ''}`} onClick={() => setLinkPlatform(s)}>{SOURCE_LABELS[s]}</button>
        ))}
      </div>
      <textarea
        className="cl-music-import-textarea"
        rows={3}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={'粘贴歌单链接或整段分享文字，例如：\nhttps://music.163.com/playlist?id=3778678\nhttps://y.qq.com/n/ryqq/playlist/...'}
        aria-label="歌单链接或 ID"
      />
      <div className="cl-music-import-actions">
        <button type="submit" className="cl-acc-btn cl-acc-btn--primary cl-music-import-primary" disabled={busy || !input.trim()}>
          {busy ? <Loader2 size={15} className="cl-music-spin" aria-hidden /> : <Link2 size={15} aria-hidden />}
          {input.trim() && !input.includes('http') && !/^\d+$/.test(input.trim()) ? '搜索相关歌单' : '解析歌单'}
        </button>
      </div>
    </form>
  );

  const renderSearchTab = () => (
    <div className="cl-music-import-pane">
      <form
        onSubmit={(e) => { e.preventDefault(); void runSearch(); }}
        className="cl-music-import-searchbar"
      >
        <input
          className="cl-music-import-input"
          value={searchKw}
          maxLength={50}
          placeholder="搜歌单关键词，比如：周杰伦、粤语经典、跑步"
          onChange={(e) => setSearchKw(e.target.value)}
          aria-label="歌单关键词"
        />
        <button type="submit" className="cl-acc-btn cl-acc-btn--primary" disabled={busy || !searchKw.trim()}>
          <Search size={14} aria-hidden /> 搜索
        </button>
      </form>
      <div className="cl-music-import-pills">
        <button type="button" className={`cl-music-import-pill${searchPlatform === 'all' ? ' is-active' : ''}`} onClick={() => setSearchPlatform('all')}>全部平台</button>
        {SOURCES.map((s) => (
          <button key={s} type="button" className={`cl-music-import-pill${searchPlatform === s ? ' is-active' : ''}`} onClick={() => setSearchPlatform(s)}>{SOURCE_LABELS[s]}</button>
        ))}
      </div>
      <div className="cl-music-import-list">
        {results.map((item) => {
          const key = `${item.platform}:${item.id}`;
          return (
            <button
              key={key}
              type="button"
              className="cl-music-import-card"
              disabled={Boolean(previewingKey)}
              onClick={async () => {
                setPreviewingKey(key);
                await runPreview({ input: item.id, platform: item.platform, hintName: item.name }, item.name);
                setPreviewingKey('');
              }}
            >
              <span className="cl-music-import-cover">
                {item.cover ? <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <ListMusic size={20} aria-hidden />}
              </span>
              <span className="cl-music-import-card-text">
                <strong>{item.name}</strong>
                <small>{item.trackCount ? `${item.trackCount} 首` : '歌单'}{item.creator ? ` · ${item.creator}` : ''}</small>
              </span>
              <span className="cl-music-import-src">
                {previewingKey === key ? <Loader2 size={14} className="cl-music-spin" aria-hidden /> : SOURCE_LABELS[item.platform]}
              </span>
            </button>
          );
        })}
        {searched && !results.length && !busy ? <p className="cl-music-import-muted cl-music-import-center">没搜到相关歌单，换个关键词试试。</p> : null}
      </div>
    </div>
  );

  const renderMineTab = () => (
    <div className="cl-music-import-pane">
      <div className="cl-music-import-seg" role="tablist" aria-label="选择音乐平台账号">
        {(['netease', 'qq'] as QrPlatform[]).map((pf) => (
          <button
            key={pf}
            type="button"
            role="tab"
            aria-selected={minePlatform === pf}
            className={`cl-music-import-segbtn${minePlatform === pf ? ' is-active' : ''}`}
            onClick={() => switchMinePlatform(pf)}
          >
            {pf === 'netease' ? '网易云音乐' : 'QQ 音乐'}
          </button>
        ))}
      </div>

      {credential ? (
        <div className="cl-music-import-accountbar">
          <span className="cl-music-import-accountname"><UserCheck size={15} aria-hidden /> {profileName || '已连接平台账号'}</span>
          <span className="cl-music-import-accountops">
            <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" disabled={busy} onClick={() => void loadMyLists(minePlatform, credential)}>
              <RefreshCw size={12} aria-hidden /> 刷新
            </button>
            <button
              type="button"
              className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost"
              onClick={() => { saveCred(minePlatform, ''); setCredential(''); setMyLists(null); setQr(null); }}
            >
              退出
            </button>
          </span>
        </div>
      ) : (
        <>
          <div className="cl-music-import-subtabs">
            <button type="button" className={`cl-music-import-subtab${loginMode === 'qr' ? ' is-active' : ''}`} onClick={() => setLoginMode('qr')}>
              <QrCode size={14} aria-hidden /> 扫码登录
            </button>
            <button type="button" className={`cl-music-import-subtab${loginMode === 'cookie' ? ' is-active' : ''}`} onClick={() => setLoginMode('cookie')}>
              粘贴 Cookie
            </button>
          </div>

          {loginMode === 'qr' ? (
            <div className="cl-music-import-qrbox">
              <div className="cl-music-import-qrframe">
                {qr?.qrImage && qr.platform === minePlatform ? (
                  <img src={qr.qrImage} alt={`${minePlatform === 'netease' ? '网易云' : 'QQ'} 登录二维码`} className="cl-music-import-qrimg" />
                ) : (
                  <Loader2 size={28} className="cl-music-spin" aria-hidden />
                )}
              </div>
              <p className="cl-music-import-qrcaption" data-status={qr?.status}>
                {qr?.status === 'scanned' ? '已扫码，请在手机上点确认登录'
                  : qr?.status === 'expired' ? '二维码已过期，点击下方按钮刷新'
                    : qr?.status === 'error' ? (qr.message || '二维码获取失败')
                      : qr?.status === 'loading' ? '正在生成二维码…'
                        : `打开${minePlatform === 'netease' ? '「网易云音乐」App' : '「QQ」App'}扫一扫`}
              </p>
              <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={() => void createQr(minePlatform)}>
                <RefreshCw size={12} aria-hidden /> 刷新二维码
              </button>
              <p className="cl-music-import-note">
                登录后只用来读取你的「我喜欢的音乐」和歌单列表。平台 Cookie 经加密凭证传输与保存（本浏览器记住 24 小时，点「退出」即清除），不会交给本站账号系统或他人。
              </p>
            </div>
          ) : (
            <form onSubmit={submitCookieLogin} className="cl-music-import-pane">
              <p className="cl-music-import-hint">
                扫码不方便时，可在电脑浏览器登录{minePlatform === 'netease' ? ' music.163.com ' : ' y.qq.com '}后按 F12 →「网络」→ 点任意请求 → 复制请求头里的完整 Cookie 粘贴到下面。
              </p>
              <textarea
                className="cl-music-import-textarea"
                rows={4}
                value={cookieText}
                onChange={(e) => setCookieText(e.target.value)}
                placeholder={minePlatform === 'netease' ? '粘贴包含 MUSIC_U=... 的 Cookie' : '粘贴包含 uin=... 与 qm_keyst=... 的 Cookie'}
                aria-label="平台 Cookie"
              />
              <div className="cl-music-import-actions">
                <button type="submit" className="cl-acc-btn cl-acc-btn--primary cl-music-import-primary" disabled={busy || !cookieText.trim()}>
                  {busy ? <Loader2 size={15} className="cl-music-spin" aria-hidden /> : <Check size={15} aria-hidden />} 验证并读取歌单
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {myLists ? (
        <div className="cl-music-import-list cl-music-import-mylist">
          {myLists.map((item) => {
            const loading = previewingKey === item.id;
            return (
              <button
                key={`${item.id}`}
                type="button"
                className="cl-music-import-card"
                disabled={Boolean(previewingKey)}
                onClick={() => void previewUserList(item)}
              >
                <span className="cl-music-import-cover">
                  {item.cover ? <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    : item.isLiked ? <Heart size={18} className="cl-music-import-heart" aria-hidden /> : <ListMusic size={20} aria-hidden />}
                </span>
                <span className="cl-music-import-card-text">
                  <strong>{item.name}{item.isLiked && !item.name.includes('喜欢') ? '（我喜欢的音乐）' : ''}</strong>
                  <small>{item.trackCount !== undefined ? `${item.trackCount} 首` : '点我拉取曲目'}</small>
                </span>
                <span className="cl-music-import-src">
                  {loading ? <Loader2 size={14} className="cl-music-spin" aria-hidden /> : '导入 →'}
                </span>
              </button>
            );
          })}
          {!myLists.length && !busy ? <p className="cl-music-import-muted cl-music-import-center">你的账号下暂时没有歌单。</p> : null}
        </div>
      ) : null}
    </div>
  );

  const body = (
    <div className="cl-music-import-bodyinner">
      {!preview ? (
        <div className="cl-music-import-tabs" role="tablist" aria-label="导入方式">
          {([
            ['link', '链接导入'],
            ['search', '搜歌单'],
            ['mine', '我喜欢的音乐'],
          ] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`cl-music-import-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => { setTab(key); setError(''); }}
            >
              {key === 'link' ? <Link2 size={14} aria-hidden /> : key === 'search' ? <Search size={14} aria-hidden /> : <Sparkles size={14} aria-hidden />}
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {preview ? renderPreview() : tab === 'link' ? renderLinkTab() : tab === 'search' ? renderSearchTab() : renderMineTab()}

      {error ? <p className="cl-music-import-error" role="alert">{error}</p> : null}
    </div>
  );

  const foot: ReactNode = preview ? (
    <div className="cl-music-import-footbar">
      <button type="button" className="cl-acc-btn cl-acc-btn--ghost" onClick={() => setPreview(null)} disabled={busy}>取消</button>
      <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-music-import-primary" onClick={doImport} disabled={busy}>
        {busy ? <Loader2 size={15} className="cl-music-spin" aria-hidden /> : <Check size={15} aria-hidden />}
        {targetId === '__new__' ? `导入 ${preview.tracks.length} 首` : `追加 ${preview.tracks.length} 首`}
      </button>
    </div>
  ) : undefined;

  if (!open || typeof document === 'undefined') return null;

  if (phone) {
    return (
      <BottomSheet open={open} title="导入外部歌单" onClose={onClose} foot={foot}>
        {body}
      </BottomSheet>
    );
  }

  return createPortal(
    <div className="cl-music-import-scrim" onClick={onClose}>
      <div
        className="cl-music-import-modal"
        role="dialog"
        aria-modal="true"
        aria-label="导入外部歌单"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-music-import-modalhead">
          <h2>导入外部歌单</h2>
          <button type="button" className="cl-music-import-close" aria-label="关闭" onClick={onClose}><X size={18} aria-hidden /></button>
        </div>
        <div className="cl-music-import-modalbody">{body}</div>
        {foot ? <div className="cl-music-import-modalfoot">{foot}</div> : null}
      </div>
    </div>,
    document.querySelector('[data-cl-music]') ?? document.body,
  );
}
