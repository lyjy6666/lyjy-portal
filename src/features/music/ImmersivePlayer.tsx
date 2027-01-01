'use client';

/**
 * 沉浸播放界面：点播放条的封面进来，铺满整个窗口。
 * 背景是这张封面模糊开的一团颜色；左边是放着的时候缓缓转的唱片，右边是跟着走的歌词，
 * 底下是进度、控制和音量音质。左上角或 Esc 收起，回到原来的页面。
 *
 * 手机上：唱片在上、歌词在下，一列排下来；音量是系统的所以不放，音质和队列另起一行放在控制键下面；
 * 整个界面往下拖（超过一截）就收起。
 */
import { useCallback, useEffect, useRef } from 'react';
import { ChevronDown, Heart, ListMusic, Repeat, Repeat1, SkipBack, SkipForward, Shuffle } from 'lucide-react';
import { SOURCE_LABELS, type TrackRef } from '@/lib/music/types';
import { PlayButton, SeekBar, VolumeControl } from './Controls';
import QualityMenu from './QualityMenu';
import LyricsPanel from './LyricsPanel';
import type { LyricLine } from '@/lib/music/lrc';
import type { LyricStatus } from './useLyric';
import type { MusicPlayer, RepeatMode } from './useMusicPlayer';
import { useIsPhone } from './useIsPhone';
import { useSwipeDown } from './useSwipeDown';

const REPEAT_HINT: Record<RepeatMode, string> = {
  off: '不循环（点一下变成列表循环）',
  all: '列表循环（点一下变成单曲循环）',
  one: '单曲循环（点一下关掉）',
};

const FOCUSABLE = 'button:not(:disabled), input, [href], [tabindex]:not([tabindex="-1"])';

interface ImmersivePlayerProps {
  player: MusicPlayer;
  lyric: { status: LyricStatus; lines: LyricLine[]; label: string };
  favorite: boolean;
  onToggleFavorite: (track: TrackRef) => void;
  onClose: () => void;
  /** 手机上点「队列」：升上播放队列面板 */
  onOpenQueue?: () => void;
}

export default function ImmersivePlayer({ player, lyric, favorite, onToggleFavorite, onClose, onOpenQueue }: ImmersivePlayerProps) {
  const { current } = player;
  const phone = useIsPhone();
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 打开：记住是谁打开的、锁住页面滚动、焦点放到「收起」上；关掉的时候一一还原
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      openerRef.current?.focus({ preventScroll: true });
    };
  }, []);

  // Esc 收起；Tab 只在这个界面里转
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const activeElement = document.activeElement;
      if (event.shiftKey && (activeElement === first || !rootRef.current?.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 往下拖：整个界面跟手往下走、越来越透；没拖过线就弹回原位
  const onDrag = useCallback((distance: number | null) => {
    const root = rootRef.current;
    if (!root) return;
    if (distance === null) {
      root.style.transition = '';
      root.style.transform = '';
      root.style.opacity = '';
      return;
    }
    root.style.transition = 'none';
    root.style.transform = `translateY(${distance}px)`;
    root.style.opacity = String(Math.max(0.25, 1 - distance / 640));
  }, []);
  useSwipeDown(rootRef, {
    enabled: phone,
    onDismiss: () => onCloseRef.current(),
    onDrag,
    scrollSelector: '.cl-music-lyrics-box',
    ignore: 'input',
  });

  if (!current) return null;
  const spinning = player.status === 'ready' && player.playing;

  return (
    <div className="cl-music-full" role="dialog" aria-modal="true" aria-label="沉浸播放" ref={rootRef}>
      <span className="cl-music-full-bg" aria-hidden>
        {current.cover ? <img src={current.cover} alt="" referrerPolicy="no-referrer" /> : null}
      </span>

      <header className="cl-music-full-bar">
        <button ref={closeRef} type="button" className="cl-music-ctl" aria-label="收起" title="收起（Esc）" onClick={onClose}>
          <ChevronDown size={20} />
        </button>
        <span className="cl-music-full-via">
          {SOURCE_LABELS[player.servedBy ?? current.source]}
          {player.servedBy && player.servedBy !== current.source ? '（换平台）' : ''}
          {player.status === 'ready' ? ` · ${player.streamQuality === 'high' ? '320k' : '128k'}` : ''}
        </span>
        <button
          type="button"
          className={`cl-music-iconbtn${favorite ? ' is-on' : ''}`}
          aria-label={favorite ? '取消收藏' : '收藏'}
          aria-pressed={favorite}
          title={favorite ? '取消收藏' : '收藏'}
          onClick={() => onToggleFavorite(current)}
        >
          <Heart size={17} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </header>

      <div className="cl-music-full-body">
        <section className="cl-music-full-disc-side">
          <button
            type="button"
            className="cl-music-full-disc"
            data-spin={spinning ? 'true' : 'false'}
            aria-label={player.playing ? '暂停' : '播放'}
            title={player.playing ? '暂停' : '播放'}
            onClick={player.toggle}
          >
            <span className="cl-music-full-cover">
              {current.cover ? <img src={current.cover} alt="" referrerPolicy="no-referrer" /> : null}
            </span>
            <span className="cl-music-full-hub" aria-hidden />
          </button>
          <h2 className="cl-music-full-title">{current.title}</h2>
          <p className="cl-music-full-sub">
            {current.artist}
            {current.album ? ` · ${current.album}` : ''}
          </p>
          {player.error ? <p className="cl-music-full-note cl-music-full-note--error">{player.error}</p> : null}
          {player.notice ? <p className="cl-music-full-note">{player.notice}</p> : null}
        </section>

        <section className="cl-music-full-lyrics" aria-label="歌词">
          <LyricsPanel
            variant="bare"
            status={lyric.status}
            lines={lyric.lines}
            label={lyric.label}
            hasTrack={Boolean(current)}
            time={player.time}
            onSeek={player.seek}
          />
          {lyric.status === 'ready' && lyric.label ? <span className="cl-music-full-lyric-from">歌词来自{lyric.label}</span> : null}
        </section>
      </div>

      <footer className="cl-music-full-ctl">
        <div className="cl-music-progress cl-music-progress--big">
          <SeekBar player={player} className="cl-music-range--big" />
        </div>
        <div className="cl-music-full-row">
          {phone ? null : (
            <div className="cl-music-full-side">
              <VolumeControl player={player} />
            </div>
          )}
          <div className="cl-music-player-controls">
            <button
              type="button"
              className={`cl-music-ctl cl-music-opt${player.shuffle ? ' is-on' : ''}`}
              aria-label="随机播放"
              aria-pressed={player.shuffle}
              title="随机播放"
              onClick={player.toggleShuffle}
            >
              <Shuffle size={16} />
            </button>
            <button type="button" className="cl-music-ctl" aria-label="上一首" title="上一首" onClick={player.prev}>
              <SkipBack size={22} fill="currentColor" />
            </button>
            <PlayButton player={player} className="cl-music-play--big" />
            <button type="button" className="cl-music-ctl" aria-label="下一首" title="下一首" onClick={() => player.next()}>
              <SkipForward size={22} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`cl-music-ctl cl-music-opt${player.repeat !== 'off' ? ' is-on' : ''}`}
              aria-label={REPEAT_HINT[player.repeat]}
              aria-pressed={player.repeat !== 'off'}
              title={REPEAT_HINT[player.repeat]}
              onClick={player.cycleRepeat}
            >
              {player.repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>
          {phone ? null : (
            <div className="cl-music-full-side cl-music-full-side--right">
              <QualityMenu player={player} />
            </div>
          )}
        </div>
        {phone ? (
          <div className="cl-music-full-tools">
            <QualityMenu player={player} />
            {onOpenQueue ? (
              <button type="button" className="cl-music-ctl" aria-label="播放队列" title="播放队列" onClick={onOpenQueue}>
                <ListMusic size={20} />
              </button>
            ) : null}
          </div>
        ) : null}
      </footer>
    </div>
  );
}
