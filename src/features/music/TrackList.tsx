'use client';

/**
 * 歌曲列表：搜索结果、队列、收藏、歌单、歌手页、专辑页都长这样。
 * 一行 = 一首歌。点封面或歌名就放（这一整份列表成为播放队列）；有多个平台的，右边的小标签可以指定从哪个平台放。
 * 歌手名和专辑名是链接：点一下去搜这位歌手 / 这张专辑。
 *
 * 手机上（useIsPhone）：一行只留封面、歌名歌手、收藏和「更多」，封面和歌名合成一整块，点哪里都是播放。
 * 其余操作（下一首播放、加入歌单、换平台放、移除）进底部面板；
 * 歌手名、专辑名不再单独可点，想找人就用搜索框的「歌手」「专辑」。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Disc3, Heart, ListEnd, ListMusic, Loader2, MoreHorizontal, Music2, Pause, Play, UserRound, X } from 'lucide-react';
import { formatClock } from '@/lib/music/lrc';
import { SOURCE_LABELS, SOURCES, type SourceId, type TrackRef } from '@/lib/music/types';
import type { PlayStatus } from './useMusicPlayer';
import BottomSheet from './BottomSheet';
import { useIsPhone } from './useIsPhone';
import { rowHasTrack, type TrackRow } from './library';

export interface PlaylistOption {
  id: string;
  name: string;
}

interface TrackListProps {
  rows: TrackRow[];
  currentKey: string;
  playing: boolean;
  status: PlayStatus;
  isFavorite: (track: TrackRef) => boolean;
  playlists: PlaylistOption[];
  onPlay: (row: TrackRow, source?: SourceId) => void;
  onToggleFavorite: (track: TrackRef) => void;
  onAddUpNext: (track: TrackRef) => void;
  onAddToPlaylist: (track: TrackRef, playlistId: string) => void;
  onCreatePlaylist: (track: TrackRef, name: string) => void;
  /** 点歌手名：去搜这位歌手（只认第一位歌手） */
  onSearchArtist?: (name: string) => void;
  /** 点专辑名：去搜这张专辑 */
  onSearchAlbum?: (album: string, artist: string) => void;
  /** 队列、歌单里的歌可以拿掉 */
  onRemove?: (track: TrackRef) => void;
  /** 正在放的这首不显示「移除」 */
  empty?: ReactNode;
}

/** 一行的操作清单（手机上「更多」打开的底部面板） */
interface RowActions {
  row: TrackRow;
  playlists: PlaylistOption[];
  /** 这一行是不是正在放的那首：是的话第一项写成「暂停 / 继续播放」 */
  current: boolean;
  playing: boolean;
  onPlay: (row: TrackRow, source?: SourceId) => void;
  onAddUpNext: (track: TrackRef) => void;
  onAddToPlaylist: (track: TrackRef, playlistId: string) => void;
  onCreatePlaylist: (track: TrackRef, name: string) => void;
  /** 手机上行里的歌手名、专辑名不可点，挪到这里 */
  onSearchArtist?: (name: string) => void;
  onSearchAlbum?: (album: string, artist: string) => void;
  onRemove?: (track: TrackRef) => void;
  onDone: () => void;
}

function ActionList({ row, playlists, current, playing, onPlay, onAddUpNext, onAddToPlaylist, onCreatePlaylist, onSearchArtist, onSearchAlbum, onRemove, onDone }: RowActions) {
  const { track } = row;
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const sources = SOURCES.filter((source) => row.sources?.[source]);
  const showCreate = creating || !playlists.length;
  // 歌手可能写着好几个人：搜的时候只搜第一位
  const leadArtist = track.artist.split(/\s*[/、,，;；]\s*/)[0] || track.artist;

  return (
    <>
      <button
        type="button"
        className="cl-music-sheet-item"
        onClick={() => {
          onPlay(row);
          onDone();
        }}
      >
        {current && playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        {current ? (playing ? '暂停' : '继续播放') : '播放'}
      </button>
      <button
        type="button"
        className="cl-music-sheet-item"
        onClick={() => {
          onAddUpNext(track);
          onDone();
        }}
      >
        <ListEnd size={18} aria-hidden /> 下一首播放
      </button>

      {onSearchArtist && leadArtist ? (
        <button
          type="button"
          className="cl-music-sheet-item"
          onClick={() => {
            onSearchArtist(leadArtist);
            onDone();
          }}
        >
          <UserRound size={18} aria-hidden /> 搜歌手：{leadArtist}
        </button>
      ) : null}
      {onSearchAlbum && track.album ? (
        <button
          type="button"
          className="cl-music-sheet-item"
          onClick={() => {
            onSearchAlbum(track.album as string, leadArtist);
            onDone();
          }}
        >
          <Disc3 size={18} aria-hidden /> 搜专辑：{track.album}
        </button>
      ) : null}

      {sources.length > 1 ? (
        <div className="cl-music-sheet-group">
          <span className="cl-music-sheet-label">从哪个平台放</span>
          <div className="cl-music-sheet-chips">
            {sources.map((source) => (
              <button
                key={source}
                type="button"
                className="cl-music-sheet-chip"
                onClick={() => {
                  onPlay(row, source);
                  onDone();
                }}
              >
                {SOURCE_LABELS[source]}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="cl-music-sheet-group">
        <span className="cl-music-sheet-label">加入歌单</span>
        {playlists.map((list) => (
          <button
            key={list.id}
            type="button"
            className="cl-music-sheet-item"
            onClick={() => {
              onAddToPlaylist(track, list.id);
              onDone();
            }}
          >
            <ListMusic size={18} aria-hidden /> {list.name}
          </button>
        ))}
        {showCreate ? (
          <form
            className="cl-music-sheet-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              onCreatePlaylist(track, name.trim());
              setName('');
              setCreating(false);
              onDone();
            }}
          >
            <input
              value={name}
              maxLength={24}
              autoFocus
              placeholder="新歌单的名字"
              aria-label="新歌单的名字"
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--primary" disabled={!name.trim()}>
              建好并加入
            </button>
          </form>
        ) : (
          <button type="button" className="cl-music-sheet-item cl-music-sheet-item--new" onClick={() => setCreating(true)}>
            <ListMusic size={18} aria-hidden /> 新建歌单并加入
          </button>
        )}
      </div>

      {onRemove ? (
        <button
          type="button"
          className="cl-music-sheet-item cl-music-sheet-item--danger"
          onClick={() => {
            onRemove(track);
            onDone();
          }}
        >
          <X size={18} aria-hidden /> 移除
        </button>
      ) : null}
    </>
  );
}

function SourceChips({ row, onPick }: { row: TrackRow; onPick: (source: SourceId) => void }) {
  const sources = row.sources ? SOURCES.filter((source) => row.sources?.[source]) : [];
  if (!sources.length) return <span className="cl-music-row-source">{SOURCE_LABELS[row.track.source]}</span>;
  return (
    <span className="cl-music-row-sources">
      {sources.map((source) => (
        <button
          key={source}
          type="button"
          className="cl-music-row-source cl-music-row-source--pick"
          title={`从${SOURCE_LABELS[source]}放`}
          onClick={() => onPick(source)}
        >
          {SOURCE_LABELS[source]}
        </button>
      ))}
    </span>
  );
}

/** 电脑上的「加入歌单」小菜单 */
function AddToPlaylist({
  track,
  playlists,
  onAdd,
  onCreate,
}: {
  track: TrackRef;
  playlists: PlaylistOption[];
  onAdd: (playlistId: string) => void;
  onCreate: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <span className="cl-music-add" ref={rootRef}>
      <button
        type="button"
        className="cl-music-iconbtn"
        aria-label="加入歌单"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ListMusic size={16} />
      </button>
      {open ? (
        <span className="cl-music-menu" onClick={(event) => event.stopPropagation()}>
          {playlists.map((list) => (
            <button
              key={list.id}
              type="button"
              className="cl-music-menu-item"
              onClick={() => {
                onAdd(list.id);
                setOpen(false);
              }}
            >
              {list.name}
            </button>
          ))}
          {creating || !playlists.length ? (
            <form
              className="cl-music-menu-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                onCreate(name.trim());
                setOpen(false);
                setName('');
                setCreating(false);
              }}
            >
              <input
                value={name}
                maxLength={24}
                autoFocus
                placeholder="歌单名字"
                aria-label="新歌单的名字"
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--primary">
                建好并加入
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="cl-music-menu-item cl-music-menu-item--new"
              onClick={() => setCreating(true)}
            >
              ＋ 新建歌单
            </button>
          )}
        </span>
      ) : null}
    </span>
  );
}

export default function TrackList({
  rows,
  currentKey,
  playing,
  status,
  isFavorite,
  playlists,
  onPlay,
  onToggleFavorite,
  onAddUpNext,
  onAddToPlaylist,
  onCreatePlaylist,
  onSearchArtist,
  onSearchAlbum,
  onRemove,
  empty,
}: TrackListProps) {
  const phone = useIsPhone();
  // 手机上打开了操作面板的那一行
  const [sheetRow, setSheetRow] = useState<TrackRow | null>(null);
  if (!rows.length) return empty ? <div className="cl-music-empty">{empty}</div> : null;

  return (
    <>
      <ul className="cl-music-list">
        {rows.map((row) => {
          const { track } = row;
          const key = row.key;
          const isCurrent = rowHasTrack(row, currentKey);
          const fav = isFavorite(track);
          // 歌手可能写着好几个人：搜的时候只搜第一位
          const leadArtist = track.artist.split(/\s*[/、,，;；]\s*/)[0] || track.artist;
          return (
            <li
              key={key}
              className={`cl-music-row${isCurrent ? ' cl-music-row--current' : ''}`}
              data-key={key}
              data-source={track.source}
              data-playing={isCurrent && playing ? 'true' : undefined}
            >
              {phone ? (
                // 手机：封面和歌名歌手合成一个键，手指点在行的哪里都是播放
                <button
                  type="button"
                  className="cl-music-row-main cl-music-row-main--play"
                  onClick={() => onPlay(row)}
                  aria-label={`播放 ${track.title}`}
                >
                  <span className="cl-music-cover" aria-hidden>
                    {track.cover ? <img src={track.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Music2 size={16} />}
                  </span>
                  <span className="cl-music-row-text">
                    <span className="cl-music-row-title">{track.title}</span>
                    <span className="cl-music-row-sub">
                      {track.artist}
                      {track.album ? ` · ${track.album}` : ''}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="cl-music-row-main">
                  <button type="button" className="cl-music-cover cl-music-cover--play" onClick={() => onPlay(row)} aria-label={`播放 ${track.title}`} title={`播放 ${track.title}`}>
                    {track.cover ? <img src={track.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Music2 size={16} aria-hidden />}
                    <span className="cl-music-cover-state" aria-hidden>
                      {isCurrent && status === 'loading' ? (
                        <Loader2 size={14} className="cl-music-spin" />
                      ) : isCurrent && playing ? (
                        <span className="cl-music-bars">
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        <Play size={14} fill="currentColor" />
                      )}
                    </span>
                  </button>
                  <span className="cl-music-row-text">
                    <button type="button" className="cl-music-row-title cl-music-row-title--play" onClick={() => onPlay(row)} title={`播放 ${track.title}`}>
                      {track.title}
                    </button>
                    <span className="cl-music-row-sub">
                      {track.artist && onSearchArtist ? (
                        <button type="button" className="cl-music-link" title={`搜歌手：${leadArtist}`} onClick={() => onSearchArtist(leadArtist)}>
                          {track.artist}
                        </button>
                      ) : (
                        track.artist
                      )}
                      {track.album ? (
                        <>
                          {' · '}
                          {onSearchAlbum ? (
                            <button type="button" className="cl-music-link" title={`搜专辑：${track.album}`} onClick={() => onSearchAlbum(track.album as string, leadArtist)}>
                              {track.album}
                            </button>
                          ) : (
                            track.album
                          )}
                        </>
                      ) : null}
                    </span>
                  </span>
                </div>
              )}
              {phone ? null : <SourceChips row={row} onPick={(source) => onPlay(row, source)} />}
              {phone ? null : <span className="cl-music-row-duration">{formatClock(track.duration ?? 0)}</span>}
              <span className="cl-music-row-actions">
                <button
                  type="button"
                  className={`cl-music-iconbtn${fav ? ' is-on' : ''}`}
                  aria-label={fav ? '取消收藏' : '收藏'}
                  aria-pressed={fav}
                  title={fav ? '取消收藏' : '收藏'}
                  onClick={() => onToggleFavorite(track)}
                >
                  <Heart size={16} fill={fav ? 'currentColor' : 'none'} />
                </button>
                {phone ? (
                  <button type="button" className="cl-music-iconbtn" aria-label={`更多操作：${track.title}`} title="更多" onClick={() => setSheetRow(row)}>
                    <MoreHorizontal size={18} />
                  </button>
                ) : (
                  <>
                    <button type="button" className="cl-music-iconbtn cl-music-opt" aria-label="下一首播放" title="下一首播放" onClick={() => onAddUpNext(track)}>
                      <ListEnd size={16} />
                    </button>
                    <AddToPlaylist
                      track={track}
                      playlists={playlists}
                      onAdd={(id) => onAddToPlaylist(track, id)}
                      onCreate={(name) => onCreatePlaylist(track, name)}
                    />
                    {onRemove && !isCurrent ? (
                      <button type="button" className="cl-music-iconbtn cl-music-opt" aria-label="移除" title="移除" onClick={() => onRemove(track)}>
                        <X size={16} />
                      </button>
                    ) : null}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <BottomSheet
        open={phone && Boolean(sheetRow)}
        title={sheetRow ? `${sheetRow.track.title} 的操作` : '这首歌'}
        onClose={() => setSheetRow(null)}
        head={
          sheetRow ? (
            <span className="cl-music-sheet-song">
              <span className="cl-music-cover" aria-hidden>
                {sheetRow.track.cover ? <img src={sheetRow.track.cover} alt="" referrerPolicy="no-referrer" /> : <Music2 size={16} />}
              </span>
              <span className="cl-music-row-text">
                <span className="cl-music-row-title">{sheetRow.track.title}</span>
                <span className="cl-music-row-sub">
                  {sheetRow.track.artist}
                  {sheetRow.track.album ? ` · ${sheetRow.track.album}` : ''}
                </span>
              </span>
            </span>
          ) : undefined
        }
      >
        {sheetRow ? (
          <ActionList
            row={sheetRow}
            playlists={playlists}
            current={rowHasTrack(sheetRow, currentKey)}
            playing={playing}
            onPlay={onPlay}
            onAddUpNext={onAddUpNext}
            onAddToPlaylist={onAddToPlaylist}
            onCreatePlaylist={onCreatePlaylist}
            onSearchArtist={onSearchArtist}
            onSearchAlbum={onSearchAlbum}
            onRemove={rowHasTrack(sheetRow, currentKey) ? undefined : onRemove}
            onDone={() => setSheetRow(null)}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}
