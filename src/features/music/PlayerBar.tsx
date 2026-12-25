'use client';

/**
 * 播放条：贴在窗口底部的一块液态玻璃。左边是这首歌，中间是控制和进度，右边是音量和音质。
 * 点左边的封面进沉浸播放界面。
 */
import { Heart, Repeat, Repeat1, SkipBack, SkipForward, Shuffle } from 'lucide-react';
import { PlayButton, SeekBar, VolumeControl } from './Controls';
import { SOURCE_LABELS, type TrackRef } from '@/lib/music/types';
import type { MusicPlayer, RepeatMode } from './useMusicPlayer';
import QualityMenu from './QualityMenu';

const REPEAT_HINT: Record<RepeatMode, string> = {
  off: '不循环（点一下变成列表循环）',
  all: '列表循环（点一下变成单曲循环）',
  one: '单曲循环（点一下关掉）',
};

interface PlayerBarProps {
  player: MusicPlayer;
  favorite: boolean;
  onToggleFavorite: (track: TrackRef) => void;
  /** 点封面：进沉浸播放界面 */
  onOpenImmersive: () => void;
}

export default function PlayerBar({ player, favorite, onToggleFavorite, onOpenImmersive }: PlayerBarProps) {
  const { current } = player;
  if (!current) return null;

  const chip = [
    SOURCE_LABELS[player.servedBy ?? current.source],
    player.servedBy && player.servedBy !== current.source ? '换平台' : null,
    player.streamQuality === 'high' ? '320k' : '128k',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="cl-music-player" role="region" aria-label="播放器">
      <div className="cl-music-player-info">
        <button
          type="button"
          className="cl-music-player-cover"
          aria-label="沉浸播放"
          title="沉浸播放"
          onClick={onOpenImmersive}
        >
          {current.cover ? <img src={current.cover} alt="" referrerPolicy="no-referrer" /> : null}
        </button>
        <div className="cl-music-player-text">
          <span className="cl-music-player-title">
            <strong title={current.title}>{current.title}</strong>
            {player.status === 'ready' ? (
              <span className="cl-music-wave" data-playing={player.playing ? 'true' : 'false'} aria-hidden>
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : null}
          </span>
          <span className="cl-music-player-sub">
            {current.artist}
            {player.status === 'ready' ? <i className="cl-music-player-chip">{chip}</i> : null}
          </span>
          {player.error ? <span className="cl-music-player-error">{player.error}</span> : null}
          {player.notice ? <span className="cl-music-player-notice">{player.notice}</span> : null}
        </div>
        <button
          type="button"
          className={`cl-music-iconbtn${favorite ? ' is-on' : ''}`}
          aria-label={favorite ? '取消收藏' : '收藏'}
          aria-pressed={favorite}
          title={favorite ? '取消收藏' : '收藏'}
          onClick={() => onToggleFavorite(current)}
        >
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="cl-music-player-center">
        <div className="cl-music-player-controls">
          <button
            type="button"
            className={`cl-music-ctl cl-music-opt${player.shuffle ? ' is-on' : ''}`}
            aria-label="随机播放"
            aria-pressed={player.shuffle}
            title="随机播放"
            onClick={player.toggleShuffle}
          >
            <Shuffle size={15} />
          </button>
          <button type="button" className="cl-music-ctl" aria-label="上一首" title="上一首" onClick={player.prev}>
            <SkipBack size={18} fill="currentColor" />
          </button>
          <PlayButton player={player} />
          <button type="button" className="cl-music-ctl" aria-label="下一首" title="下一首" onClick={() => player.next()}>
            <SkipForward size={18} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`cl-music-ctl cl-music-opt${player.repeat !== 'off' ? ' is-on' : ''}`}
            aria-label={REPEAT_HINT[player.repeat]}
            aria-pressed={player.repeat !== 'off'}
            title={REPEAT_HINT[player.repeat]}
            onClick={player.cycleRepeat}
          >
            {player.repeat === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
          </button>
        </div>
        <div className="cl-music-progress">
          <SeekBar player={player} />
          {/* 窄屏时右边那一整块会藏起来，音质挪到进度条这一行的末尾 */}
          <QualityMenu player={player} className="cl-music-quality-wrap--narrow" />
        </div>
      </div>

      <div className="cl-music-player-side">
        <VolumeControl player={player} />
        <QualityMenu player={player} />
      </div>
    </div>
  );
}
