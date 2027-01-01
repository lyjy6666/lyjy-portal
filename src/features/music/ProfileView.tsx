'use client';

/**
 * 个人主页（/music/profile）：登录之后才有。上面是这个账号和云端同步的状态，
 * 下面是「我喜欢的歌」和歌单 —— 登录后它们和云端是一份（见 useCloudLibrary），换台设备也在。
 * 没登录时这里是一张「去登录」的卡片。
 *
 * 手机上（compact）只留顶上那张账号卡：「我喜欢的歌」「歌单」在底下的两个页签里各有一份，这里不再重复一遍；
 * 电脑上才是列表和个人主页放在一页。
 */
import Link from 'next/link';
import { Check, CloudOff, ListMusic, Loader2, Lock, LogOut, Play, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UnifiedUser } from '@/lib/unifiedAuth';
import type { CloudSync } from './useCloudLibrary';
import type { Playlist } from './library';

interface ProfileViewProps {
  user: UnifiedUser | null;
  /** 登录态读到了没有（页面刚打开的那一下还不确定） */
  ready: boolean;
  cloud: CloudSync;
  favoriteCount: number;
  playlists: Playlist[];
  /** 「我喜欢的歌」那张表，MusicApp 画好传进来 */
  favorites: ReactNode;
  onPlayFavorites: () => void;
  onOpenPlaylist: (id: string) => void;
  onBrowse: () => void;
  /** 退出登录（电脑上放在账号信息的右边；手机上在「我的」页最底下，不传这里就没有这个键） */
  onLogout?: () => void;
  /** 手机上：只画顶上那张账号卡 */
  compact?: boolean;
}

const CLOUD_TEXT = {
  syncing: '正在和云端对齐…',
  synced: '收藏和歌单已同步到云端',
  error: '同步出了问题',
} as const;

function CloudLine({ cloud, loggedIn }: { cloud: CloudSync; loggedIn: boolean }) {
  const { status, message } = cloud;
  if (status === 'off') {
    return (
      <p className="cl-music-profile-cloud" data-status="off">
        <CloudOff size={13} aria-hidden />
        <span>{loggedIn && message ? message : '收藏和歌单只存在这台设备的浏览器里'}</span>
      </p>
    );
  }
  if (status === 'error') {
    return (
      <p className="cl-music-profile-cloud" data-status="error">
        <CloudOff size={13} aria-hidden />
        <span>{message || CLOUD_TEXT.error}</span>
        <button type="button" className="cl-acc-link" onClick={cloud.retry}>
          <RefreshCw size={12} aria-hidden /> 重试
        </button>
      </p>
    );
  }
  return (
    <p className="cl-music-profile-cloud" data-status={status}>
      {status === 'syncing' ? <Loader2 size={13} className="cl-music-spin" aria-hidden /> : <CloudOk />}
      <span>{status === 'syncing' ? CLOUD_TEXT.syncing : CLOUD_TEXT.synced}</span>
    </p>
  );
}

function CloudOk() {
  return <Check size={13} strokeWidth={3} aria-hidden />;
}

function initials(name: string): string {
  const trimmed = name.trim();
  return trimmed ? Array.from(trimmed)[0].toUpperCase() : '?';
}

export default function ProfileView({ user, ready, cloud, favoriteCount, playlists, favorites, onPlayFavorites, onOpenPlaylist, onBrowse, onLogout, compact }: ProfileViewProps) {
  if (!ready) return null;

  if (!user) {
    return (
      <div className="cl-music-profile cl-music-profile--gate">
        <span className="cl-music-profile-avatar cl-music-profile-avatar--gate">
          <Lock size={22} aria-hidden />
        </span>
        <h2 className="cl-acc-title">登录后，这里就是你的音乐主页</h2>
        <p className="cl-acc-text cl-music-profile-lede">
          你喜欢的歌、建的歌单都会跟着账号走：换一台设备、清了浏览器，登录就回来。
          没登录的时候，收藏只留在本机的浏览器里。
        </p>
        <div className="cl-music-profile-gate-actions">
          <Link href="/login?next=%2Fmusic%2Fprofile" className="cl-acc-btn cl-acc-btn--primary">
            去登录
          </Link>
          <button type="button" className="cl-acc-btn cl-acc-btn--ghost" onClick={onBrowse}>
            先去听听歌
          </button>
        </div>
      </div>
    );
  }

  const tracks = playlists.reduce((sum, list) => sum + list.tracks.length, 0);
  const vip = Boolean(user.isVip) && (!user.vipExpiresAt || new Date(user.vipExpiresAt).getTime() > Date.now());

  return (
    <div className="cl-music-profile">
      <header className="cl-music-profile-head">
        <span className="cl-music-profile-avatar">{initials(user.username)}</span>
        <div className="cl-music-profile-id">
          <h2 className="cl-acc-title cl-music-profile-name">
            {user.username}
            {vip ? <span className="cl-acc-chip cl-acc-chip--gold">会员</span> : null}
          </h2>
          <CloudLine cloud={cloud} loggedIn />
        </div>
        <dl className="cl-music-profile-stats">
          <div>
            <dt>收藏</dt>
            <dd>{favoriteCount}</dd>
          </div>
          <div>
            <dt>歌单</dt>
            <dd>{playlists.length}</dd>
          </div>
          <div>
            <dt>歌单里的歌</dt>
            <dd>{tracks}</dd>
          </div>
        </dl>
        {onLogout ? (
          <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost cl-acc-btn--danger cl-music-profile-out" onClick={onLogout}>
            <LogOut size={14} aria-hidden /> 退出登录
          </button>
        ) : null}
      </header>

      {/* 手机上这两份列表在「收藏」「歌单」两个页签里，这一页不重复 */}
      {compact ? null : (
        <>
          <section className="cl-music-profile-section" aria-label="我喜欢的歌">
            <div className="cl-acc-card-head cl-music-profile-section-head">
              <h3>我喜欢的歌</h3>
              <span className="cl-acc-note">{favoriteCount} 首</span>
              {favoriteCount ? (
                <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={onPlayFavorites}>
                  <Play size={12} fill="currentColor" /> 播放全部
                </button>
              ) : null}
            </div>
            {favorites}
          </section>

          <section className="cl-music-profile-section" aria-label="我的歌单">
            <div className="cl-acc-card-head cl-music-profile-section-head">
              <h3>我的歌单</h3>
            </div>
            {playlists.length ? (
              <ul className="cl-music-list">
                {playlists.map((list) => (
                  <li key={list.id} className="cl-music-row cl-music-row--playlist">
                    <button type="button" className="cl-music-row-main" onClick={() => onOpenPlaylist(list.id)}>
                      <span className="cl-music-cover cl-music-cover--list">
                        {list.tracks[0]?.cover ? <img src={list.tracks[0].cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <ListMusic size={16} aria-hidden />}
                      </span>
                      <span className="cl-music-row-text">
                        <span className="cl-music-row-title">{list.name}</span>
                        <span className="cl-music-row-sub">{list.tracks.length} 首</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="cl-music-empty">
                <p className="cl-acc-text">还没有歌单。</p>
                <p className="cl-acc-note">搜到喜欢的歌，点行尾的「加入歌单」，顺手建一个。</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
