'use client';

/**
 * 音质选择：点一下弹出选择框，两项都写明码率和来源。
 * 电脑上在按钮原来的位置正上方弹出；手机上改成从屏幕底部升上来的面板（拇指够得着）。
 * 切换不会掐断播放：useMusicPlayer 会在旁边把新音质准备好，再和正在放的那个交接。
 */
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import type { Quality } from '@/lib/music/types';
import BottomSheet from './BottomSheet';
import { useIsPhone } from './useIsPhone';
import type { MusicPlayer } from './useMusicPlayer';

export const QUALITY_OPTIONS: Array<{ id: Quality; title: string; note: string }> = [
  { id: 'standard', title: '标准 128k', note: '最稳妥，每个平台都有' },
  { id: 'high', title: '高品 320k', note: '更清晰。酷我给得出；其它平台的歌会自动去酷我找同一首' },
];

export function qualityLabel(quality: Quality): string {
  return quality === 'high' ? '高品 320k' : '标准 128k';
}

/** 两项音质的清单：电脑上的小面板和手机上的底部面板共用 */
function QualityOptions({ player, onPick }: { player: MusicPlayer; onPick: (quality: Quality) => void }) {
  // 正在放的这条流实际的音质：要了高品、平台却给不出的时候，它还是 128k
  const actual = player.status === 'ready' ? player.streamQuality : null;
  const short = actual !== null && actual !== player.quality;
  return (
    <>
      {QUALITY_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="menuitemradio"
          aria-checked={player.quality === option.id}
          className="cl-music-quality-opt"
          data-active={player.quality === option.id}
          onClick={() => onPick(option.id)}
        >
          <span className="cl-music-quality-opt-text">
            <strong>{option.title}</strong>
            <small>{option.note}</small>
          </span>
          {player.quality === option.id ? <Check size={15} aria-hidden /> : null}
        </button>
      ))}
      {short ? (
        <p className="cl-music-quality-pop-note">
          这首歌只给得出 {qualityLabel(actual)}，所以现在放的是它；换一首会按「{qualityLabel(player.quality)}」来找。
        </p>
      ) : null}
    </>
  );
}

export default function QualityMenu({ player, className = '' }: { player: MusicPlayer; className?: string }) {
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // 手机上的面板自己管关闭（点外面、Esc）；电脑上的小面板在这里管
    if (!open || phone) return;
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, phone]);

  const pick = (quality: Quality) => {
    setOpen(false);
    player.setQuality(quality);
  };

  return (
    <span className={`cl-music-quality-wrap${className ? ` ${className}` : ''}`} ref={rootRef}>
      <button
        type="button"
        className="cl-music-quality"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`音质：${qualityLabel(player.quality)}，点一下换`}
        title="音质（切换不会打断播放）"
        onClick={() => setOpen((value) => !value)}
      >
        {player.switching ? <Loader2 size={12} className="cl-music-spin" aria-hidden /> : null}
        <span className="cl-music-quality-word">{player.quality === 'high' ? '高品' : '标准'}</span>
        {player.quality === 'high' ? '320k' : '128k'}
        <ChevronDown size={13} className="cl-music-quality-caret" aria-hidden />
      </button>
      {open && !phone ? (
        <div className="cl-music-quality-pop" role="menu" aria-label="音质">
          <div className="cl-music-quality-pop-head">
            音质<span>切换不会打断播放</span>
          </div>
          <QualityOptions player={player} onPick={pick} />
        </div>
      ) : null}
      <BottomSheet open={open && phone} title="音质 · 切换不会打断播放" onClose={() => setOpen(false)}>
        <div role="menu" aria-label="音质">
          <QualityOptions player={player} onPick={pick} />
        </div>
      </BottomSheet>
    </span>
  );
}
