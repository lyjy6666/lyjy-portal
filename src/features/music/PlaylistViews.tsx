'use client';

/**
 * 「歌单」视图的首页：新建歌单、打开歌单、删歌单。
 * 歌单里面的歌复用 TrackList，在 MusicApp 里画。
 */
import { useState } from 'react';
import { Download, ListMusic, Play, Trash2 } from 'lucide-react';
import { PLAYLIST_NAME_MAX, type Playlist } from './library';

interface PlaylistsHomeProps {
  playlists: Playlist[];
  /** 登录了没有：没登录时空歌单的提示里说一句「只在本机」 */
  loggedIn?: boolean;
  onCreate: (name: string) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  /** 打开「导入外部歌单」弹窗 */
  onOpenImport?: () => void;
}

export default function PlaylistsHome({ playlists, loggedIn = false, onCreate, onOpen, onDelete, onOpenImport }: PlaylistsHomeProps) {
  const [name, setName] = useState('');

  return (
    <div className="cl-music-playlists">
      <form
        className="cl-music-newlist"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          onCreate(name.trim());
          setName('');
        }}
      >
        <div className="cl-acc-input cl-music-newlist-input">
          <ListMusic size={16} aria-hidden />
          <input
            value={name}
            maxLength={PLAYLIST_NAME_MAX}
            placeholder="新建歌单，比如：夜跑、写作业"
            aria-label="新歌单的名字"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <button type="submit" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--slot" disabled={!name.trim()}>
          新建
        </button>
      </form>

      {onOpenImport ? (
        <div className="cl-music-list-tools">
          <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={onOpenImport}>
            <Download size={14} aria-hidden /> 导入外部歌单
          </button>
          <span className="cl-acc-note">粘贴歌单链接，或扫码导入网易 / QQ 的「我喜欢的音乐」</span>
        </div>
      ) : null}

      {playlists.length ? (
        <ul className="cl-music-list">
          {playlists.map((list) => (
            <li key={list.id} className="cl-music-row cl-music-row--playlist">
              <button type="button" className="cl-music-row-main" onClick={() => onOpen(list.id)}>
                <span className="cl-music-cover cl-music-cover--list">
                  <ListMusic size={16} aria-hidden />
                </span>
                <span className="cl-music-row-text">
                  <span className="cl-music-row-title">{list.name}</span>
                  <span className="cl-music-row-sub">{list.tracks.length} 首</span>
                </span>
              </button>
              <span className="cl-music-row-actions">
                <button
                  type="button"
                  className="cl-music-iconbtn"
                  aria-label={`播放「${list.name}」`}
                  title="播放全部"
                  disabled={!list.tracks.length}
                  onClick={() => onOpen(list.id)}
                >
                  <Play size={16} />
                </button>
                <button
                  type="button"
                  className="cl-music-iconbtn cl-music-iconbtn--danger"
                  aria-label={`删除歌单「${list.name}」`}
                  title="删除歌单"
                  onClick={() => onDelete(list.id)}
                >
                  <Trash2 size={16} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="cl-music-empty">
          <p className="cl-acc-text">还没有歌单。</p>
          <p className="cl-acc-note">搜到喜欢的歌，点行尾的「加入歌单」，顺手建一个。{loggedIn ? '歌单跟着账号走，换台设备也在。' : '登录之后歌单会同步到云端。'}</p>
        </div>
      )}
    </div>
  );
}
