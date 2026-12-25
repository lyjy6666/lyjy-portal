'use client';

/**
 * 播放键和进度条：播放条、沉浸播放界面共用，所以单独拿出来。
 */
import { useState, type CSSProperties } from 'react';
import { Loader2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { formatClock } from '@/lib/music/lrc';
import type { MusicPlayer } from './useMusicPlayer';

/** 静音键 + 音量条 */
export function VolumeControl({ player, className = '' }: { player: MusicPlayer; className?: string }) {
  const loudness = player.muted ? 0 : player.volume;
  return (
    <>
      <button
        type="button"
        className="cl-music-ctl"
        aria-label={player.muted ? '取消静音' : '静音'}
        title={player.muted ? '取消静音' : '静音'}
        onClick={player.toggleMuted}
      >
        {loudness === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>
      <input
        className={`cl-music-range cl-music-range--vol${className ? ` ${className}` : ''}`}
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={loudness}
        aria-label="音量"
        style={{ '--pct': `${loudness * 100}%` } as CSSProperties}
        onChange={(event) => player.setVolume(Number(event.currentTarget.value))}
      />
    </>
  );
}

/** 播放 / 暂停 */
export function PlayButton({ player, className = '' }: { player: MusicPlayer; className?: string }) {
  const busy = player.status === 'loading';
  return (
    <button
      type="button"
      className={`cl-music-play${className ? ` ${className}` : ''}`}
      aria-label={player.playing ? '暂停' : '播放'}
      title={player.playing ? '暂停' : '播放'}
      disabled={busy}
      onClick={player.toggle}
    >
      {busy ? (
        <Loader2 size={18} className="cl-music-spin" />
      ) : player.playing ? (
        <Pause size={18} fill="currentColor" />
      ) : (
        <Play size={18} fill="currentColor" />
      )}
    </button>
  );
}

/** 时间 + 进度条 + 时间。拖动的时候先显示手指底下的位置，松手才真正跳过去 */
export function SeekBar({ player, className = '' }: { player: MusicPlayer; className?: string }) {
  const [scrub, setScrub] = useState<number | null>(null);
  const total = player.duration || player.current?.duration || 0;
  const shown = Math.min(scrub ?? player.time, total || Infinity);
  const played = total > 0 ? Math.min(100, (shown / total) * 100) : 0;

  return (
    <>
      <span className="cl-music-time">{formatClock(shown)}</span>
      <input
        className={`cl-music-range cl-music-range--seek${className ? ` ${className}` : ''}`}
        type="range"
        min={0}
        max={Math.max(total, 0.1)}
        step={0.1}
        value={shown}
        aria-label="播放进度"
        style={{ '--pct': `${played}%` } as CSSProperties}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setScrub(Number(event.currentTarget.value));
        }}
        onChange={(event) => {
          const value = Number(event.currentTarget.value);
          // 拖动中只记位置；键盘调进度没有按下事件，直接生效
          if (scrub === null) player.seek(value);
          else setScrub(value);
        }}
        onPointerUp={(event) => {
          setScrub(null);
          player.seek(Number(event.currentTarget.value));
        }}
      />
      <span className="cl-music-time">{formatClock(total)}</span>
    </>
  );
}
