'use client';

/**
 * 歌词：跟着播放进度高亮到第几句，轻轻滚过去；点某一句就跳过去。
 * 平时是右边的一张卡片（card）；沉浸播放界面里只要中间那一块滚动的歌词（bare）。
 */
import { useEffect, useRef } from 'react';
import { currentLineIndex, type LyricLine } from '@/lib/music/lrc';
import type { LyricStatus } from './useLyric';

interface LyricsPanelProps {
  status: LyricStatus;
  lines: LyricLine[];
  /** 歌词是哪个平台给的 */
  label: string;
  hasTrack: boolean;
  time: number;
  onSeek: (seconds: number) => void;
  variant?: 'card' | 'bare';
}

export default function LyricsPanel({ status, lines, label, hasTrack, time, onSeek, variant = 'card' }: LyricsPanelProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = currentLineIndex(lines, time);

  useEffect(() => {
    const box = boxRef.current;
    const el = active >= 0 ? lineRefs.current[active] : null;
    if (!box || !el) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, behavior: reduce ? 'auto' : 'smooth' });
  }, [active]);

  let body;
  if (!hasTrack) {
    body = <p className="cl-music-lyrics-hint">放一首歌，歌词会出现在这里。</p>;
  } else if (status === 'loading') {
    body = <p className="cl-music-lyrics-hint">歌词加载中…</p>;
  } else if (status === 'none') {
    body = <p className="cl-music-lyrics-hint">这首歌没有找到歌词。</p>;
  } else {
    body = (
      <div className="cl-music-lyrics-lines">
        {lines.map((line, index) => (
          <button
            key={`${line.time}-${index}`}
            ref={(el) => { lineRefs.current[index] = el; }}
            type="button"
            className={`cl-music-lyric${index === active ? ' cl-music-lyric--on' : ''}`}
            onClick={() => onSeek(line.time)}
          >
            <span>{line.text || '♪'}</span>
            {line.sub ? <small>{line.sub}</small> : null}
          </button>
        ))}
      </div>
    );
  }

  const box = (
    <div className={`cl-music-lyrics-box${variant === 'bare' ? ' cl-music-lyrics-box--bare' : ''}`} ref={boxRef}>
      {body}
    </div>
  );

  if (variant === 'bare') return box;

  return (
    <section className="cl-acc-card cl-music-lyrics" aria-label="歌词">
      <div className="cl-acc-card-head">
        <h2>歌词</h2>
        {status === 'ready' && label ? <span className="cl-acc-chip">来自{label}</span> : null}
      </div>
      {box}
    </section>
  );
}
