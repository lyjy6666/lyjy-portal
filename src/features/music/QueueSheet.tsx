'use client';

/**
 * 手机上的播放队列：点迷你播放条右边的按钮，从屏幕底下升上来（和手机上的音乐 App 一个做法）。
 * 点一行就从这一首接着放；行尾的 × 把它从队列里拿掉，正在放的这首不拿。
 * 电脑上的队列是标签栏里的「播放队列」视图，不用这个面板。
 */
import { Trash2, X } from 'lucide-react';
import type { TrackRef } from '@/lib/music/types';
import { rowHasTrack, type TrackRow } from './library';
import type { PlayStatus } from './useMusicPlayer';
import BottomSheet from './BottomSheet';

interface QueueSheetProps {
  open: boolean;
  rows: TrackRow[];
  currentKey: string;
  playing: boolean;
  status: PlayStatus;
  onPlay: (row: TrackRow) => void;
  onRemove: (track: TrackRef) => void;
  onClear: () => void;
  onClose: () => void;
}

export default function QueueSheet({ open, rows, currentKey, playing, status, onPlay, onRemove, onClear, onClose }: QueueSheetProps) {
  return (
    <BottomSheet
      open={open}
      title="播放队列"
      onClose={onClose}
      head={
        <>
          <h2 className="cl-music-sheet-title">
            播放队列<small>{rows.length} 首</small>
          </h2>
          {rows.length > 1 ? (
            <button type="button" className="cl-music-sheet-textbtn" onClick={onClear}>
              <Trash2 size={15} aria-hidden /> 清空
            </button>
          ) : null}
        </>
      }
    >
      {rows.length ? (
        <ul className="cl-music-qrow-list">
          {rows.map((row, index) => {
            const current = rowHasTrack(row, currentKey);
            return (
              <li key={row.key} className="cl-music-qrow" data-current={current}>
                <button
                  type="button"
                  className="cl-music-qrow-main"
                  aria-label={`${current ? '正在播放' : '播放'} ${row.track.title}`}
                  onClick={() => onPlay(row)}
                >
                  <span className="cl-music-qrow-index" aria-hidden>
                    {current && status === 'ready' && playing ? (
                      <span className="cl-music-bars">
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="cl-music-qrow-text">
                    <strong>{row.track.title}</strong>
                    <small>{row.track.artist}</small>
                  </span>
                </button>
                {current ? (
                  <span className="cl-music-qrow-now">正在放</span>
                ) : (
                  <button
                    type="button"
                    className="cl-music-qrow-x"
                    aria-label={`从队列里移除 ${row.track.title}`}
                    onClick={() => onRemove(row.track)}
                  >
                    <X size={16} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="cl-music-sheet-hint">队列是空的。去搜一首，点一下就开始放。</p>
      )}
    </BottomSheet>
  );
}
