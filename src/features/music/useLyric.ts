'use client';

/**
 * 当前这首歌的歌词：向 /api/music/lyric 要，解析成带时间的行（翻译并进去），按内存缓存。
 */
import { useEffect, useState } from 'react';
import { mergeTranslation, parseLrc, type LyricLine } from '@/lib/music/lrc';
import { trackKey } from '@/lib/music/track';
import type { TrackRef } from '@/lib/music/types';
import { fetchLyric } from './api';

export type LyricStatus = 'idle' | 'loading' | 'ready' | 'none';

interface Cached {
  lines: LyricLine[];
  label: string;
}

const cache = new Map<string, Cached>();

interface State {
  key: string;
  status: LyricStatus;
  lines: LyricLine[];
  label: string;
}

const EMPTY: State = { key: '', status: 'idle', lines: [], label: '' };

export function useLyric(track: TrackRef | null): State {
  const key = track ? trackKey(track) : '';
  const [state, setState] = useState<State>(EMPTY);

  useEffect(() => {
    if (!track) {
      setState(EMPTY);
      return;
    }
    const cached = cache.get(key);
    if (cached) {
      setState({ key, status: 'ready', lines: cached.lines, label: cached.label });
      return;
    }
    let cancelled = false;
    setState({ key, status: 'loading', lines: [], label: '' });
    fetchLyric(track)
      .then((res) => {
        if (cancelled) return;
        const lines = mergeTranslation(parseLrc(res.lrc), res.translation);
        if (lines.length) cache.set(key, { lines, label: res.label });
        setState({ key, status: lines.length ? 'ready' : 'none', lines, label: res.label });
      })
      .catch(() => {
        if (!cancelled) setState({ key, status: 'none', lines: [], label: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [track, key]);

  // 换歌的那一瞬间 state 还是上一首的：对不上就先按「加载中」给
  if (state.key === key) return state;
  return key ? { key, status: 'loading', lines: [], label: '' } : EMPTY;
}
