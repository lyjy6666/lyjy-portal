'use client';

/**
 * 手机底坞里的五个页签：首页 / 搜索 / 收藏 / 歌单 / 我的。
 * 电脑上那一排横着的标签在手机上不显示；「播放队列」从迷你播放条上的按钮进。
 * 两种导航用的是同一个视图状态。
 */
import { Heart, Home, ListMusic, Search, User } from 'lucide-react';
import type { ReactNode } from 'react';

export type View = 'home' | 'search' | 'queue' | 'favorites' | 'playlists' | 'profile';
export type PhoneTab = 'home' | 'search' | 'favorites' | 'playlists' | 'profile';

interface TabBarProps {
  view: View;
  favorites: number;
  playlists: number;
  onSelect: (tab: PhoneTab) => void;
}

const TABS: Array<{ id: PhoneTab; label: string; icon: ReactNode }> = [
  { id: 'home', label: '首页', icon: <Home size={23} aria-hidden /> },
  { id: 'search', label: '搜索', icon: <Search size={23} aria-hidden /> },
  { id: 'favorites', label: '收藏', icon: <Heart size={23} aria-hidden /> },
  { id: 'playlists', label: '歌单', icon: <ListMusic size={23} aria-hidden /> },
  { id: 'profile', label: '我的', icon: <User size={23} aria-hidden /> },
];

export default function TabBar({ view, favorites, playlists, onSelect }: TabBarProps) {
  const countOf = (id: PhoneTab) => (id === 'favorites' ? favorites : id === 'playlists' ? playlists : 0);
  return (
    <nav className="cl-music-tabbar" aria-label="视图">
      {TABS.map((tab) => {
        const active = view === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className="cl-music-tabbar-btn"
            data-active={active}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
          >
            <span className="cl-music-tabbar-icon">
              {tab.icon}
              {countOf(tab.id) > 0 ? <i className="cl-music-tabbar-dot" aria-hidden /> : null}
            </span>
            <span className="cl-music-tabbar-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
