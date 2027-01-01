'use client';

/**
 * 「最匹配的结果」：五个平台一起搜，同名翻唱、DJ 版、片段混在一起。
 * Agnes 从里面挑出用户真正想找的那首，用框框起来放在结果最前面，底下附几条「也可能是」。
 * 模型没答上来时这里显示的是按规则挑的，标签写成「按规则匹配」。页面上只说「AI」，不提具体是哪个模型。
 */
import { Heart, Loader2, Play, Sparkles } from 'lucide-react';
import { formatClock } from '@/lib/music/lrc';
import { SOURCE_LABELS, type SourceId, type TrackRef } from '@/lib/music/types';
import type { TrackRow } from './library';

export interface PickState {
  status: 'loading' | 'ready' | 'none';
  best: TrackRow[];
  why: string;
  model: string;
}

export const PICK_IDLE: PickState = { status: 'none', best: [], why: '', model: '' };

interface PickCardProps {
  pick: PickState;
  /** 一共多少条结果，只在加载那一行里提一下 */
  total: number;
  currentKey: string;
  playing: boolean;
  favorite: boolean;
  onPlay: (row: TrackRow) => void;
  onToggleFavorite: (track: TrackRef) => void;
}

export default function PickCard({ pick, total, currentKey, playing, favorite, onPlay, onToggleFavorite }: PickCardProps) {
  if (pick.status === 'none') return null;

  if (pick.status === 'loading') {
    return (
      <section className="cl-music-pick cl-music-pick--loading" aria-label="正在挑出最匹配的结果" aria-live="polite">
        <Loader2 size={14} className="cl-music-spin" aria-hidden />
        <span>AI 正在从 {total} 条结果里挑出你要的那首…</span>
      </section>
    );
  }

  const [first, ...rest] = pick.best;
  if (!first) return null;
  const track = first.track;
  const sources = Object.keys(first.sources ?? {}) as SourceId[];
  const byAi = pick.model !== 'local';

  return (
    <section className="cl-music-pick" aria-label="最匹配的结果">
      <div className="cl-music-pick-head">
        <Sparkles size={14} aria-hidden />
        <strong>最匹配的结果</strong>
        <span className="cl-music-pick-why">{pick.why || (byAi ? '' : '歌名、歌手都对得上的那条')}</span>
        <span className="cl-music-pick-model">{byAi ? 'AI 挑的' : '按规则匹配'}</span>
      </div>

      <div className={`cl-music-pick-main${first.key === currentKey ? ' is-current' : ''}`}>
        <button
          type="button"
          className="cl-music-pick-cover"
          aria-label={`播放 ${track.title}`}
          title={`播放 ${track.title}`}
          onClick={() => onPlay(first)}
        >
          {track.cover ? <img src={track.cover} alt="" referrerPolicy="no-referrer" /> : null}
          <span className="cl-music-pick-cover-state" aria-hidden>
            {first.key === currentKey && playing ? <span className="cl-music-bars"><i /><i /><i /></span> : <Play size={16} fill="currentColor" />}
          </span>
        </button>
        <div className="cl-music-pick-text">
          <span className="cl-music-pick-title">{track.title}</span>
          <span className="cl-music-pick-sub">
            {track.artist}
            {track.album ? ` · ${track.album}` : ''}
            {track.duration ? ` · ${formatClock(track.duration)}` : ''}
          </span>
          <span className="cl-music-pick-chips">
            {sources.length ? sources.map((source) => <i key={source}>{SOURCE_LABELS[source]}</i>) : <i>{SOURCE_LABELS[track.source]}</i>}
          </span>
        </div>
        <button
          type="button"
          className={`cl-music-iconbtn${favorite ? ' is-on' : ''}`}
          aria-label={favorite ? '取消收藏' : '收藏'}
          aria-pressed={favorite}
          title={favorite ? '取消收藏' : '收藏'}
          onClick={() => onToggleFavorite(track)}
        >
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        <button type="button" className="cl-music-pick-play" aria-label="播放" title="播放" onClick={() => onPlay(first)}>
          <Play size={14} fill="currentColor" />
        </button>
      </div>

      {rest.length ? (
        <div className="cl-music-pick-more">
          <span className="cl-music-pick-more-label">也可能是</span>
          {rest.map((row) => (
            <button key={row.key} type="button" className="cl-music-pick-alt" onClick={() => onPlay(row)} title={`播放 ${row.track.title}`}>
              {row.track.title}
              <small>{row.track.artist}</small>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
