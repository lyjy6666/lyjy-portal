'use client';

/**
 * 手机版才有的几块界面（电脑上是另外的样子，不在这里）：
 * - 收藏页顶上的头图和空状态
 * - 歌单页：网格 + 「新建歌单」的底部面板
 * - 「我的」页最底下的设置：皮肤、全屏浏览、更新记录
 * - 更新记录（底部面板里的那份，配色跟着皮肤走）
 * 进页面时问的那两句（要不要全屏、请先登录）在 EntryPrompts.tsx 里
 */
import { useState } from 'react';
import { ChevronRight, Download, Heart, History, ListMusic, LogOut, Maximize, Palette, Play, Plus, Search, Sparkles } from 'lucide-react';
import type { Release } from '@/components/UpdateTimeline';
import { PLAYLIST_NAME_MAX, type Playlist, type TrackRow } from './library';
import type { MusicSkin } from './skin';
import BottomSheet from './BottomSheet';
import SkinSwitch from './SkinSwitch';
import { fullscreenSupported } from './fullscreen';

/* ================================================================ 收藏 */

/** 收藏页顶上：几张封面拼的一块图 + 「我喜欢的歌」+ 播放全部 */
export function FavoritesHero({ rows, synced, onPlayAll }: { rows: TrackRow[]; synced: boolean; onPlayAll: () => void }) {
  const covers = Array.from(new Set(rows.slice(0, 4).map((row) => row.track.cover).filter((cover): cover is string => Boolean(cover))));
  return (
    <section className="cl-music-favhero" aria-label="我喜欢的歌">
      <span className="cl-music-favhero-art" data-count={covers.length} aria-hidden>
        {covers.length ? (
          covers.map((src) => <img key={src} src={src} alt="" referrerPolicy="no-referrer" />)
        ) : (
          <Heart size={34} fill="currentColor" />
        )}
      </span>
      <div className="cl-music-favhero-text">
        <p className="cl-acc-eyebrow">我的收藏</p>
        <h2 className="cl-music-favhero-title">我喜欢的歌</h2>
        <p className="cl-music-favhero-sub">
          {rows.length ? `${rows.length} 首 · ` : ''}
          {synced ? '跟着账号走，换手机也在' : '只在这台设备上'}
        </p>
      </div>
      {rows.length ? (
        <button type="button" className="cl-music-favhero-play" onClick={onPlayAll}>
          <Play size={16} fill="currentColor" aria-hidden /> 播放全部
        </button>
      ) : null}
    </section>
  );
}

/** 收藏页空的时候 */
export function FavoritesEmpty({ onSearch }: { onSearch: () => void }) {
  return (
    <div className="cl-music-favempty">
      <span className="cl-music-favempty-icon" aria-hidden>
        <Heart size={32} />
      </span>
      <h3 className="cl-music-favempty-title">还没有收藏</h3>
      <p className="cl-music-favempty-text">搜到喜欢的歌，点行尾的红心，它就会出现在这里。</p>
      <button type="button" className="cl-acc-btn cl-acc-btn--primary cl-music-favempty-go" onClick={onSearch}>
        <Search size={16} aria-hidden /> 去搜歌
      </button>
    </div>
  );
}

/* ================================================================ 歌单 */

/** 歌单页：一个「新建歌单」的格子 + 每个歌单一张方卡。新建是点出来的底部面板，不在页面上摆一个输入框 */
export function PlaylistsPhone({ playlists, onOpen, onCreate, onOpenImport }: {
  playlists: Playlist[];
  onOpen: (id: string) => void;
  /** 建成功了返回 true（名字重复这类会由调用方提示） */
  onCreate: (name: string) => boolean;
  onOpenImport?: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  return (
    <div className="cl-music-pl">
      <header className="cl-music-pagehead">
        <div>
          <p className="cl-acc-eyebrow">歌单</p>
          <h2 className="cl-music-pagehead-title">我的歌单</h2>
        </div>
        {playlists.length ? <span className="cl-music-pagehead-meta">{playlists.length} 个</span> : null}
      </header>

      <ul className="cl-music-plgrid">
        <li>
          <button type="button" className="cl-music-plnew" onClick={() => setCreating(true)}>
            <Plus size={28} strokeWidth={2.2} aria-hidden />
            <span>新建歌单</span>
          </button>
        </li>
        {onOpenImport ? (
          <li>
            <button type="button" className="cl-music-plnew cl-music-plimport" onClick={onOpenImport}>
              <Download size={26} strokeWidth={2} aria-hidden />
              <span>导入歌单</span>
            </button>
          </li>
        ) : null}
        {playlists.map((list) => (
          <li key={list.id}>
            <button type="button" className="cl-music-plcard" onClick={() => onOpen(list.id)} aria-label={`打开歌单「${list.name}」`}>
              <span className="cl-music-plcover" aria-hidden>
                {list.tracks[0]?.cover ? <img src={list.tracks[0].cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <ListMusic size={30} />}
              </span>
              <span className="cl-music-plname">{list.name}</span>
              <span className="cl-music-plmeta">{list.tracks.length} 首</span>
            </button>
          </li>
        ))}
      </ul>

      {!playlists.length ? (
        <p className="cl-music-plhint">
          <Sparkles size={14} aria-hidden />
          搜到喜欢的歌，点行尾的「更多」，就能加进歌单。
        </p>
      ) : null}

      <BottomSheet open={creating} title="新建歌单" onClose={() => setCreating(false)}>
        <form
          className="cl-music-sheet-form"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = name.trim();
            if (!trimmed) return;
            if (!onCreate(trimmed)) return;
            setName('');
            setCreating(false);
          }}
        >
          <input
            value={name}
            maxLength={PLAYLIST_NAME_MAX}
            autoFocus
            placeholder="比如：夜跑、写作业"
            aria-label="新歌单的名字"
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="cl-acc-btn cl-acc-btn--primary" disabled={!name.trim()}>
            创建
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

/* ================================================================ 我的：设置 */

/** 「我的」页最底下那一组：皮肤、全屏浏览、更新记录（电脑上这三样在标题栏和右下角）；登录着的话最底下再有一个「退出登录」 */
export function SettingsGroup({ skin, onSkin, fullscreen, onFullscreen, onLog, onLogout }: {
  skin: MusicSkin;
  onSkin: (skin: MusicSkin) => void;
  /** 现在是不是全屏 */
  fullscreen: boolean;
  /** 点一下：全屏 ↔ 退出全屏 */
  onFullscreen: () => void;
  onLog: () => void;
  /** 退出登录；没登录就不传，这个键也不画 */
  onLogout?: () => void;
}) {
  const canFullscreen = fullscreenSupported();
  return (
    <section className="cl-music-settings" aria-label="设置">
      <p className="cl-acc-eyebrow cl-music-settings-title">设置</p>
      <div className="cl-music-setting-group">
        <div className="cl-music-setting">
          <span className="cl-music-setting-icon" aria-hidden>
            <Palette size={17} />
          </span>
          <span className="cl-music-setting-label">皮肤</span>
          <SkinSwitch skin={skin} onChange={onSkin} />
        </div>
        {canFullscreen ? (
          <button
            type="button"
            role="switch"
            aria-checked={fullscreen}
            className="cl-music-setting cl-music-setting--btn"
            onClick={onFullscreen}
          >
            <span className="cl-music-setting-icon" aria-hidden>
              <Maximize size={17} />
            </span>
            <span className="cl-music-setting-label">全屏浏览</span>
            <span className="cl-music-switch" data-on={fullscreen} aria-hidden>
              <i />
            </span>
          </button>
        ) : null}
        <button type="button" className="cl-music-setting cl-music-setting--btn" onClick={onLog}>
          <span className="cl-music-setting-icon" aria-hidden>
            <History size={17} />
          </span>
          <span className="cl-music-setting-label">更新记录</span>
          <ChevronRight size={18} className="cl-music-setting-go" aria-hidden />
        </button>
      </div>
      {onLogout ? (
        <button type="button" className="cl-music-logout" onClick={onLogout}>
          <LogOut size={17} aria-hidden />
          退出登录
        </button>
      ) : null}
    </section>
  );
}

/* ================================================================ 更新记录 */

/** 底部面板里的更新记录：版本号大一点、正文 15px、行距松一点，颜色跟着皮肤走（全站那条时间轴是按电脑的卡片调的） */
export function ReleaseList({ releases }: { releases: Release[] }) {
  return (
    <ol className="cl-music-rels">
      {releases.map((release) => (
        <li key={`${release.version}-${release.date}`} className="cl-music-rel" data-latest={release.latest ? 'true' : undefined}>
          <span className="cl-music-rel-dot" aria-hidden />
          <div className="cl-music-rel-card">
            <div className="cl-music-rel-head">
              <strong className="cl-music-rel-version">{release.version}</strong>
              {release.latest ? <span className="cl-music-rel-chip">最新</span> : null}
              {release.tag ? <span className="cl-music-rel-chip cl-music-rel-chip--tag">{release.tag}</span> : null}
              <time className="cl-music-rel-date" dateTime={release.date}>
                {release.date}
              </time>
            </div>
            <ul className="cl-music-rel-items">
              {release.items.map((item, index) => (
                <li key={index}>
                  <i aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  );
}
