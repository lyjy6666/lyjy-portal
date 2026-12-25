'use client';

/**
 * LYJY 音乐（/music，个人主页 /music/profile 也是它）。导航首页上的入口叫「免费音乐」，站内的名字是「LYJY 音乐」。
 *
 * 搜歌：五个平台一起搜、按歌去重，AI 从结果里挑出最匹配的那条放在最前面；
 * 搜歌手、搜专辑：四个平台一起找，点进去是热门歌曲 / 整张曲目；
 * 取地址：本平台不行自动换平台（都在 /api/music/* 里做）。
 *
 * 页面这边管：搜索、播放队列、收藏、歌单、个人主页。收藏和歌单本机存一份；登录后和云端对齐。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ChevronLeft, Gem, Loader2, Search, Sun, X } from 'lucide-react';
import { toast } from 'sonner';
import AccountBar, { AccountGlows } from '@/components/account/AccountBar';
import { useClearGlow } from '@/components/account/useClearGlow';
import '@/components/account/clearAccount.css';
import './music.css';
import './music.obsidian.css';
import { failedLabel, fetchDetail, fetchHotWords, fetchPick, searchBrowse, searchMusic, type BrowseItem, type BrowseKind, type SearchSource } from './api';
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  emptyLibrary,
  isFavorite,
  loadLibrary,
  removeFromPlaylist,
  rowsOf,
  saveLibrary,
  toggleFavorite,
  type MusicLibrary,
  type TrackRow,
} from './library';
import { artistKey, titleKey, trackKey } from '@/lib/music/track';
import { SOURCE_LABELS, SOURCES, type SourceId, type TrackRef } from '@/lib/music/types';
import type { UnifiedUser } from '@/lib/unifiedAuth';
import { useMusicPlayer } from './useMusicPlayer';
import { useLyric } from './useLyric';
import { useCloudLibrary } from './useCloudLibrary';
import TrackList, { type PlaylistOption } from './TrackList';
import LyricsPanel from './LyricsPanel';
import PlayerBar from './PlayerBar';
import PlaylistsHome from './PlaylistViews';
import ImmersivePlayer from './ImmersivePlayer';
import KindPicker, { kindOf, type SearchKind } from './KindPicker';
import EntityGrid, { DetailHead } from './EntityGrid';
import PickCard, { PICK_IDLE, type PickState } from './PickCard';
import ProfileView from './ProfileView';
import UpdateFab from './UpdateFab';
import { SKINS, SKIN_LABELS, applySkin, readSkin, type MusicSkin } from './skin';

type View = 'home' | 'search' | 'queue' | 'favorites' | 'playlists' | 'profile';

/** 搜歌手/专辑的平台数（和服务器 BROWSE_SOURCES 一致） */
const BROWSE_SOURCES = 4;
/** AI 挑选最多等这么久，过了就当没有这一块 */
const PICK_TIMEOUT_MS = 15_000;

const SOURCE_OPTIONS: Array<{ value: SearchSource; label: string }> = [
  { value: 'all', label: '全部' },
  ...SOURCES.map((source) => ({ value: source as SearchSource, label: SOURCE_LABELS[source] })),
];

/** 标题栏右边的皮肤切换：天光（浅）/ 曜石（深） */
function SkinSwitch({ skin, onChange }: { skin: MusicSkin; onChange: (skin: MusicSkin) => void }) {
  const index = Math.max(0, SKINS.indexOf(skin));
  return (
    <div className="cl-acc-seg cl-music-skin" style={{ '--seg-count': SKINS.length } as CSSProperties} role="group" aria-label="皮肤">
      <span className="cl-acc-seg-thumb" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden />
      {SKINS.map((id) => (
        <button
          key={id}
          type="button"
          className="cl-acc-seg-btn"
          data-active={skin === id}
          aria-pressed={skin === id}
          title={id === 'clear' ? '天光：浅色的澄澈玻璃' : '曜石：曜石深黑 + 银月冷白 + 电光紫罗兰'}
          onClick={() => onChange(id)}
        >
          {id === 'clear' ? <Sun size={13} aria-hidden /> : <Gem size={13} aria-hidden />}
          <span>{SKIN_LABELS[id]}</span>
        </button>
      ))}
    </div>
  );
}

/** 标题栏右边的「我的音乐主页」：没登录是一个登录键 */
function ProfileEntry({ user, onOpen }: { user: UnifiedUser | null; onOpen: () => void }) {
  if (!user) {
    return (
      <Link href="/login?next=%2Fmusic%2Fprofile" className="cl-acc-btn cl-acc-btn--sm cl-music-login">
        登录
      </Link>
    );
  }
  const initial = Array.from(user.username.trim())[0]?.toUpperCase() || '?';
  return (
    <button type="button" className="cl-music-me" onClick={onOpen} aria-label="我的音乐主页" title="我的音乐主页">
      <span className="cl-music-me-avatar" aria-hidden>{initial}</span>
      <span className="cl-music-me-name">{user.username}</span>
    </button>
  );
}

interface MusicAppProps {
  /** /music/profile 一打开就停在个人主页 */
  initialView?: View;
}

export default function MusicApp({ initialView = 'home' }: MusicAppProps) {
  useClearGlow();
  const player = useMusicPlayer();
  const lyric = useLyric(player.current);
  const [view, setView] = useState<View>(initialView);
  const [openPlaylist, setOpenPlaylist] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);

  // 皮肤：样式在页面脚本跑之前就已经跟着 <html data-music-skin> 走了，这里只是把开关本身对上
  const [skin, setSkin] = useState<MusicSkin>('clear');
  useEffect(() => {
    setSkin(readSkin());
  }, []);
  const changeSkin = (next: MusicSkin) => {
    setSkin(next);
    applySkin(next);
  };

  const reqRef = useRef(0);

  /* ---------------------------------------------------------------- 收藏与歌单：本机按账号分开存，登录后和云端对齐 */

  /** 这份收藏是谁的：null 是没登录那份，undefined 是还没从本机读出来 */
  const [owner, setOwner] = useState<number | null | undefined>(undefined);
  const [library, setLibrary] = useState<MusicLibrary>(() => emptyLibrary());
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const cloud = useCloudLibrary(library, setLibrary, hydrated && owner !== undefined);
  const uid = cloud.user?.id ?? null;
  // 登录、换账号、退出的那一下：换成本机属于当前这个人的那份。在渲染里换，
  // 为了让「谁的收藏」和「收藏内容」永远是配套的，存回去的时候不会串
  if (hydrated && owner !== uid) {
    setOwner(uid);
    setLibrary(loadLibrary(undefined, uid ?? undefined));
  }

  useEffect(() => {
    if (library.updatedAt) saveLibrary(library, undefined, owner ?? undefined);
  }, [library, owner]);

  const playlistOptions = useMemo<PlaylistOption[]>(() => library.playlists.map(({ id, name }) => ({ id, name })), [library.playlists]);

  const flipFavorite = useCallback((track: TrackRef, currentLibrary: MusicLibrary) => {
    const next = toggleFavorite(currentLibrary, track);
    setLibrary(next);
    toast(isFavorite(next, track) ? '已收藏' : '已取消收藏');
  }, []);

  const handleAddToPlaylist = useCallback((track: TrackRef, id: string, currentLibrary: MusicLibrary) => {
    const { library: next, added } = addToPlaylist(currentLibrary, id, [track]);
    const name = next.playlists.find((list) => list.id === id)?.name ?? '歌单';
    setLibrary(next);
    toast(added ? `已加入「${name}」` : `「${name}」里已经有这首歌了`);
  }, []);

  const handleCreateWithTrack = useCallback((track: TrackRef, name: string, currentLibrary: MusicLibrary) => {
    try {
      const created = createPlaylist(currentLibrary, name);
      const id = created.playlists[created.playlists.length - 1].id;
      setLibrary(addToPlaylist(created, id, [track]).library);
      toast(`已新建「${name}」并加入`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '新建歌单失败');
    }
  }, []);

  const handleCreatePlaylist = useCallback((name: string) => {
    try {
      setLibrary(createPlaylist(library, name));
      toast(`已新建「${name}」`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '新建歌单失败');
    }
  }, [library]);

  const handleDeletePlaylist = useCallback((id: string) => {
    setLibrary(deletePlaylist(library, id));
    setOpenPlaylist((current) => (current === id ? null : current));
    toast('歌单已删除');
  }, [library]);

  /* ---------------------------------------------------------------- 搜索 */

  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('song');
  const [source, setSource] = useState<SearchSource>('all');
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [failed, setFailed] = useState<SourceId[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [hot, setHot] = useState<string[]>([]);

  // 歌
  const [rows, setRows] = useState<TrackRow[]>([]);
  // 歌手 / 专辑
  const [entities, setEntities] = useState<BrowseItem[]>([]);
  const [browseMore, setBrowseMore] = useState(false);
  // 点进去的那位歌手 / 那张专辑
  const [detail, setDetail] = useState<{ kind: BrowseKind; item: BrowseItem } | null>(null);
  const [detailRows, setDetailRows] = useState<TrackRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailPartial, setDetailPartial] = useState(false);
  const [detailError, setDetailError] = useState('');
  // AI 挑出来的最匹配
  const [pick, setPick] = useState<PickState>(PICK_IDLE);

  useEffect(() => {
    let cancelled = false;
    fetchHotWords()
      .then((words) => { if (!cancelled) setHot(words); })
      .catch(() => { /* 热搜词拿不到就算了 */ });
    return () => { cancelled = true; };
  }, []);

  /** 让 AI 从这次的结果里挑一条。挑不出来、超时、用户又搜了别的：都当没有这一块 */
  const runPick = useCallback((keyword: string, id: number) => {
    setPick({ status: 'loading', best: [], why: '', model: '' });
    let done = false;
    const finish = (next: PickState) => {
      if (done || id !== reqRef.current) return;
      done = true;
      setPick(next);
    };
    const timer = window.setTimeout(() => finish(PICK_IDLE), PICK_TIMEOUT_MS);
    fetchPick(keyword)
      .then((res) => {
        window.clearTimeout(timer);
        finish({ status: 'ready', best: rowsOf(res.best), why: res.why, model: res.model });
      })
      .catch(() => {
        window.clearTimeout(timer);
        finish(PICK_IDLE);
      });
  }, []);

  const runSearch = useCallback(async (keyword: string, from: SearchSource, nextPage: number) => {
    const id = (reqRef.current += 1);
    setLoading(true);
    if (nextPage === 1) setSearchError('');
    try {
      const res = await searchMusic(keyword, from, nextPage);
      if (id !== reqRef.current) return;
      const fresh = rowsOf(res.items);
      setRows((prev) => (nextPage === 1 ? fresh : [...prev, ...fresh.filter((row) => !prev.some((old) => old.key === row.key))]));
      setFailed(res.failed);
      setTotal(res.total);
      setPage(res.page);
      setMore(res.more);
      // 只有「全部」才是五路混在一起，才需要 AI 来挑
      if (from === 'all' && nextPage === 1 && fresh.length) runPick(keyword, id);
      else setPick(PICK_IDLE);
    } catch (error) {
      if (id !== reqRef.current) return;
      setPick(PICK_IDLE);
      if (nextPage === 1) {
        setRows([]);
        setSearchError(error instanceof Error ? error.message : '搜索失败，稍后再试');
      } else {
        toast.error(error instanceof Error ? error.message : '加载更多失败');
      }
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [runPick]);

  /** 打开一位歌手 / 一张专辑：取它的曲目 */
  const openEntity = useCallback(async (openKind: BrowseKind, item: BrowseItem, requestId?: number) => {
    const id = requestId ?? (reqRef.current += 1);
    setDetail({ kind: openKind, item });
    setDetailRows([]);
    setDetailLoading(true);
    setDetailError('');
    setDetailPartial(false);
    setView('search');
    try {
      const res = await fetchDetail(openKind, item);
      if (id !== reqRef.current) return;
      setDetailRows(rowsOf(res.items));
      setDetailPartial(res.partial);
    } catch (error) {
      if (id === reqRef.current) setDetailError(error instanceof Error ? error.message : '没取到曲目，稍后再试');
    } finally {
      if (id === reqRef.current) setDetailLoading(false);
    }
  }, []);

  /**
   * 搜歌手 / 搜专辑。autoOpen 是从一首歌点「歌手」「专辑」进来的情况：
   * 结果里正好有那一位 / 那一张的话，不用再点一次，直接打开。
   */
  const runBrowse = useCallback(async (browseKind: BrowseKind, keyword: string, nextPage: number, autoOpen?: { artist?: string }) => {
    const id = (reqRef.current += 1);
    setLoading(true);
    setSearchError('');
    try {
      const res = await searchBrowse(browseKind, keyword, nextPage);
      if (id !== reqRef.current) return;
      setEntities((prev) => (nextPage === 1 ? res.items : [...prev, ...res.items.filter((item) => !prev.some((old) => old.key === item.key))]));
      setFailed(res.failed);
      setPage(res.page);
      setBrowseMore(res.more);
      if (nextPage === 1 && autoOpen) {
        const hit = res.items.find(
          (item) => titleKey(item.name) === titleKey(keyword) && (!autoOpen.artist || ('artist' in item && artistKey(item.artist) === artistKey(autoOpen.artist))),
        );
        if (hit) await openEntity(browseKind, hit, id);
      }
    } catch (error) {
      if (id !== reqRef.current) return;
      if (nextPage === 1) {
        setEntities([]);
        setSearchError(error instanceof Error ? error.message : '搜索失败，稍后再试');
      } else {
        toast.error(error instanceof Error ? error.message : '加载更多失败');
      }
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [openEntity]);

  const submit = (keyword = input.trim(), from = source) => {
    if (!keyword) {
      toast(kind === 'song' ? '先输入歌名或歌手' : kind === 'artist' ? '先输入歌手名' : '先输入专辑名');
      return;
    }
    setQuery(keyword);
    setInput(keyword);
    setView('search');
    setDetail(null);
    if (kind === 'song') void runSearch(keyword, from, 1);
    else void runBrowse(kind, keyword, 1);
  };

  const changeKind = (next: SearchKind) => {
    if (next === kind) return;
    setKind(next);
    setDetail(null);
    setPick(PICK_IDLE);
    if (!query.trim()) return;
    if (next === 'song') void runSearch(query.trim(), source, 1);
    else void runBrowse(next, query.trim(), 1);
  };

  const changeSource = (next: SearchSource) => {
    setSource(next);
    if (query.trim()) void runSearch(query.trim(), next, 1);
  };

  /** 点一首歌里的歌手名 / 专辑名 */
  const searchArtist = useCallback((name: string) => {
    const keyword = name.trim();
    if (!keyword) return;
    setKind('artist');
    setQuery(keyword);
    setInput(keyword);
    setPick(PICK_IDLE);
    void runBrowse('artist', keyword, 1, {});
  }, [runBrowse]);

  const searchAlbum = useCallback((album: string, artist: string) => {
    const keyword = album.trim();
    if (!keyword) return;
    setKind('album');
    setQuery(keyword);
    setInput(keyword);
    setPick(PICK_IDLE);
    void runBrowse('album', keyword, 1, { artist });
  }, [runBrowse]);

  /* ---------------------------------------------------------------- 放歌 */

  /** 点一行：这一整份列表成为播放队列，从这一首开始。from 指定从哪个平台放 */
  const playRow = (row: TrackRow, list: TrackRow[], from?: SourceId) => {
    const chosen = from && row.sources?.[from] ? row.sources[from] : row.track;
    if (player.currentKey === trackKey(chosen)) {
      player.toggle();
      return;
    }
    player.playQueue(
      list.map((item) => (item === row ? chosen : item.track)),
      trackKey(chosen),
    );
  };

  const listProps = {
    currentKey: player.currentKey,
    playing: player.playing,
    status: player.status,
    isFavorite: (track: TrackRef) => isFavorite(library, track),
    playlists: playlistOptions,
    onToggleFavorite: (track: TrackRef) => flipFavorite(track, library),
    onAddUpNext: (track: TrackRef) => {
      const added = player.addUpNext([track], true);
      if (added) toast('下一首就放它');
    },
    onAddToPlaylist: (track: TrackRef, id: string) => handleAddToPlaylist(track, id, library),
    onCreatePlaylist: (track: TrackRef, name: string) => handleCreateWithTrack(track, name, library),
    onSearchArtist: searchArtist,
    onSearchAlbum: searchAlbum,
  };

  const queueRows = useMemo(() => rowsOf(player.queue), [player.queue]);
  const favoriteRows = useMemo(() => rowsOf(library.favorites), [library.favorites]);
  const opened = library.playlists.find((list) => list.id === openPlaylist) ?? null;
  const playlistRows = useMemo(() => rowsOf(opened?.tracks ?? []), [opened]);
  const pickFirst = pick.status === 'ready' ? pick.best[0] : null;

  // 空格暂停/继续，左右键快退快进 5 秒（输入框里打字时不抢）
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // 输入框里在打字：不抢它的按键
      const typing = Boolean(target && (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName) || target.isContentEditable));
      if (event.code === 'Space' && !typing) {
        event.preventDefault();
        player.toggle();
      } else if (event.code === 'ArrowLeft' && !typing) {
        player.seek(player.time - 5);
      } else if (event.code === 'ArrowRight' && !typing) {
        player.seek(player.time + 5);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player]);

  const tabs: Array<{ id: View; label: string; count?: number }> = [
    { id: 'home', label: '首页' },
    { id: 'search', label: '搜索结果' },
    { id: 'queue', label: '播放队列', count: player.queue.length },
    { id: 'favorites', label: '我的收藏', count: library.favorites.length },
    { id: 'playlists', label: '歌单', count: library.playlists.length },
  ];

  const activeIndex = SOURCE_OPTIONS.findIndex((option) => option.value === source);
  const searching = view === 'search' && loading;
  const hasQuery = Boolean(query.trim());
  const entityNoun = kind === 'artist' ? '位歌手' : '张专辑';
  const loginHref = '/login?next=%2Fmusic%2Fprofile';

  return (
    <main className="cl-acc-desk cl-music-desk" data-cl-account data-cl-music>
      <AccountGlows />
      <div className="cl-acc-window cl-music-window">
        <AccountBar
          title="LYJY 音乐"
          back={{ href: '/', label: '返回首页' }}
          end={
            <>
              {cloud.ready ? <ProfileEntry user={cloud.user} onOpen={() => setView('profile')} /> : null}
              <SkinSwitch skin={skin} onChange={changeSkin} />
            </>
          }
        />

        <div className="cl-music-body">
          <div className={`cl-music-top${kind === 'song' ? '' : ' cl-music-top--browse'}`}>
            <form
              className="cl-music-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <div className="cl-acc-input cl-music-search-input">
                <KindPicker kind={kind} onChange={changeKind} />
                <input
                  value={input}
                  maxLength={60}
                  placeholder={kindOf(kind).placeholder}
                  aria-label={kindOf(kind).placeholder}
                  enterKeyHint="search"
                  autoComplete="off"
                  onChange={(event) => setInput(event.target.value)}
                />
                {input ? (
                  <button
                    type="button"
                    className="cl-music-clear"
                    aria-label="清空"
                    onClick={() => {
                      setInput('');
                      document.querySelector<HTMLInputElement>('.cl-music-search-input input')?.focus();
                    }}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>
              <button type="submit" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--slot" disabled={searching}>
                {searching ? <Loader2 size={16} className="cl-music-spin" /> : null}
                搜索
              </button>
            </form>

            {kind === 'song' ? (
              <div className="cl-acc-seg cl-music-seg" style={{ '--seg-count': SOURCE_OPTIONS.length } as CSSProperties}>
                <span className="cl-acc-seg-thumb" style={{ transform: `translateX(${activeIndex * 100}%)` }} aria-hidden />
                {SOURCE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="cl-acc-seg-btn"
                    data-active={source === option.value}
                    aria-pressed={source === option.value}
                    onClick={() => changeSource(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <nav className="cl-music-tabs" aria-label="视图">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="cl-music-tab"
                data-active={view === tab.id}
                aria-current={view === tab.id ? 'page' : undefined}
                onClick={() => {
                  setView(tab.id);
                  if (tab.id !== 'playlists') setOpenPlaylist(null);
                }}
              >
                {tab.label}
                {tab.count !== undefined && tab.count > 0 ? <span className="cl-music-tab-count">{tab.count}</span> : null}
              </button>
            ))}
            {view === 'profile' ? <span className="cl-music-tabs-here">个人主页</span> : null}
            <span className="cl-music-tabs-end">
              {view === 'queue' && player.queue.length > 1 ? (
                <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={player.clearQueue}>
                  清空队列
                </button>
              ) : null}
            </span>
          </nav>

          <div className="cl-music-main">
            <section className="cl-acc-card cl-music-listcard" aria-label={tabs.find((tab) => tab.id === view)?.label ?? '个人主页'}>
              {view === 'home' || (view === 'search' && !hasQuery) ? (
                <div className="cl-music-intro">
                  <p className="cl-acc-eyebrow">LYJY MUSIC</p>
                  <h1 className="cl-acc-title cl-music-intro-title">搜一首歌，五个平台一起找</h1>
                  <p className="cl-acc-text">
                    {SOURCES.map((item) => SOURCE_LABELS[item]).join('、')}一起搜，同一首歌合成一条，哪个平台能放就自动从哪个平台放。
                    搜索框左边可以换成搜歌手、搜专辑；结果太杂的时候，AI 会把最像你要的那条框出来放在最前面。
                  </p>
                  {hot.length ? (
                    <div className="cl-music-hot">
                      <span className="cl-acc-eyebrow">大家在搜</span>
                  <div className="cl-music-hot-list">
                          {hot.map((word) => (
                            <button key={word} type="button" className="cl-music-hotchip" onClick={() => submit(word.trim())}>
                              {word.trim()}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                </div>
              ) : view === 'search' ? (
                kind === 'song' ? (
                  <>
                    <div className="cl-music-resultmeta">
                      <span>
                        {source === 'all'
                          ? `${SOURCES.length - failed.length} 个平台一起找到 ${rows.length} 条${failed.length ? `，${failedLabel(failed)}没答上来` : ''}`
                          : `${SOURCE_LABELS[source]}${total != null ? ` 共 ${total} 条` : ` 找到 ${rows.length} 条`}`}
                      </span>
                      <span className="cl-acc-note">点一行就开始放 · 右边的平台标签可以换平台 · 歌手名、专辑名可以点</span>
                    </div>
                    {searchError ? (
                      <div className="cl-music-empty">
                        <p className="cl-acc-text">{searchError}</p>
                      </div>
                    ) : (
                      <>
                        {source === 'all' ? (
                          <PickCard
                            pick={pick}
                            total={rows.length}
                            currentKey={player.currentKey}
                            playing={player.playing}
                            favorite={pickFirst ? isFavorite(library, pickFirst.track) : false}
                            onPlay={(row) => playRow(row, [row, ...rows.filter((item) => item !== row)])}
                            onToggleFavorite={(track) => flipFavorite(track, library)}
                          />
                        ) : null}
                        <TrackList
                          {...listProps}
                          rows={rows}
                          onPlay={(row, from) => playRow(row, rows, from)}
                          empty={loading ? '正在找…' : '没有找到，换个关键词试试'}
                        />
                        {more && rows.length ? (
                          <div className="cl-music-more">
                            <button
                              type="button"
                              className="cl-acc-btn cl-acc-btn--sm"
                              disabled={loading}
                              onClick={() => void runSearch(query.trim(), source, page + 1)}
                            >
                              {loading ? '加载中…' : '加载更多'}
                            </button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </>
                ) : detail ? (
                  <>
                    <div className="cl-music-resultmeta cl-music-resultmeta--detail">
                      <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={() => setDetail(null)}>
                        <ChevronLeft size={14} /> 搜索结果
                      </button>
                    </div>
                    <DetailHead
                      item={detail.item}
                      count={detailRows.length}
                      partial={detailPartial}
                      onPlayAll={() => { if (detailRows[0]) playRow(detailRows[0], detailRows); }}
                    />
                    {detailError ? (
                      <div className="cl-music-empty">
                        <p className="cl-acc-text">{detailError}</p>
                      </div>
                    ) : (
                      <TrackList
                        {...listProps}
                        rows={detailRows}
                        onPlay={(row, from) => playRow(row, detailRows, from)}
                        empty={detailLoading ? '正在取曲目…' : '没有取到曲目，换一个平台的那张试试'}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <div className="cl-music-resultmeta">
                      <span>
                        {`${BROWSE_SOURCES - failed.length} 个平台一起找到 ${entities.length} ${entityNoun}${failed.length ? `，${failedLabel(failed)}没答上来` : ''}`}
                      </span>
                      <span className="cl-acc-note">{kind === 'artist' ? '点一位歌手，进去听他的热门歌曲' : '点一张专辑，进去听整张'}</span>
                    </div>
                    {searchError ? (
                      <div className="cl-music-empty">
                        <p className="cl-acc-text">{searchError}</p>
                      </div>
                    ) : (
                      <>
                        <EntityGrid
                          kind={kind}
                          items={entities}
                          onOpen={(item) => void openEntity(kind, item)}
                          empty={loading ? '正在找…' : kind === 'artist' ? '没有找到这位歌手，换个写法试试' : '没有找到这张专辑，换个名字试试'}
                        />
                        {browseMore && entities.length ? (
                          <div className="cl-music-more">
                            <button
                              type="button"
                              className="cl-acc-btn cl-acc-btn--sm"
                              disabled={loading}
                              onClick={() => void runBrowse(kind, query.trim(), page + 1)}
                            >
                              {loading ? '加载中…' : '加载更多'}
                            </button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </>
                )
              ) : null}

              {view === 'queue' ? (
                <TrackList
                  {...listProps}
                  rows={queueRows}
                  onPlay={(row, from) => playRow(row, queueRows, from)}
                  onRemove={(track) => player.removeTracks([trackKey(track)])}
                  empty="队列是空的。去搜一首，点一下就开始放。"
                />
              ) : null}

              {view === 'favorites' ? (
                <>
                  {cloud.ready && !cloud.user ? (
                    <div className="cl-music-loginhint">
                      <span>登录之后，收藏会同步到云端，换一台设备也在。</span>
                      <Link href={loginHref} className="cl-acc-link">
                        去登录
                      </Link>
                    </div>
                  ) : null}
                  <TrackList
                    {...listProps}
                    rows={favoriteRows}
                    onPlay={(row, from) => playRow(row, favoriteRows, from)}
                    empty="还没有收藏。搜到喜欢的歌，点行尾的红心。"
                  />
                </>
              ) : null}

              {view === 'playlists' && !opened ? (
                <PlaylistsHome
                  playlists={library.playlists}
                  loggedIn={Boolean(cloud.user)}
                  onCreate={handleCreatePlaylist}
                  onOpen={setOpenPlaylist}
                  onDelete={handleDeletePlaylist}
                />
              ) : null}

              {view === 'playlists' && opened ? (
                <>
                  <div className="cl-music-resultmeta cl-music-resultmeta--playlist">
                    <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={() => setOpenPlaylist(null)}>
                      <ChevronLeft size={14} /> 所有歌单
                    </button>
                    <strong>{opened.name}</strong>
                    <span className="cl-acc-note">{opened.tracks.length} 首</span>
                    {playlistRows.length ? (
                      <button
                        type="button"
                        className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--primary"
                        onClick={() => playRow(playlistRows[0], playlistRows)}
                      >
                        播放全部
                      </button>
                    ) : null}
                  </div>
                  <TrackList
                    {...listProps}
                    rows={playlistRows}
                    onPlay={(row, from) => playRow(row, playlistRows, from)}
                    onRemove={(track) => setLibrary(removeFromPlaylist(library, opened.id, trackKey(track)))}
                    empty="这个歌单还是空的。去搜歌，点行尾的「加入歌单」。"
                  />
                </>
              ) : null}

              {view === 'profile' ? (
                <ProfileView
                  user={cloud.user}
                  ready={cloud.ready}
                  cloud={cloud}
                  favoriteCount={favoriteRows.length}
                  playlists={library.playlists}
                  favorites={
                    <TrackList
                      {...listProps}
                      rows={favoriteRows}
                      onPlay={(row, from) => playRow(row, favoriteRows, from)}
                      empty="还没有收藏。搜到喜欢的歌，点行尾的红心。"
                    />
                  }
                  onPlayFavorites={() => { if (favoriteRows[0]) playRow(favoriteRows[0], favoriteRows); }}
                  onOpenPlaylist={(id) => {
                    setOpenPlaylist(id);
                    setView('playlists');
                  }}
                  onBrowse={() => setView('search')}
                />
              ) : null}
            </section>

            <LyricsPanel
              status={lyric.status}
              lines={lyric.lines}
              label={lyric.label}
              hasTrack={Boolean(player.current)}
              time={player.time}
              onSeek={player.seek}
            />
          </div>
        </div>
      </div>

      <UpdateFab />

      <PlayerBar
        player={player}
        favorite={player.current ? isFavorite(library, player.current) : false}
        onToggleFavorite={(track) => flipFavorite(track, library)}
        onOpenImmersive={() => setImmersive(true)}
      />

      {immersive && player.current ? (
        <ImmersivePlayer
          player={player}
          lyric={lyric}
          favorite={isFavorite(library, player.current)}
          onToggleFavorite={(track) => flipFavorite(track, library)}
          onClose={() => setImmersive(false)}
        />
      ) : null}
    </main>
  );
}
