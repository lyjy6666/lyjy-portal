'use client';

/**
 * 搜歌手 / 搜专辑的结果：一格格的卡片（歌手是圆头像，专辑是方封面）。点一张进它的曲目页。
 */
import { Disc3, Play, UserRound } from 'lucide-react';
import { SOURCE_LABELS, SOURCES, type SourceId } from '@/lib/music/types';
import type { AlbumItem, ArtistItem, BrowseItem } from './api';

const isAlbum = (item: BrowseItem): item is AlbumItem => 'artist' in item;

/** 这位歌手 / 这张专辑哪几个平台有 */
function platformsOf(item: BrowseItem): string[] {
  return SOURCES.filter((source) => item.sources[source]).map((source) => SOURCE_LABELS[source]);
}

function metaOf(item: BrowseItem): string {
  if (isAlbum(item)) return [item.trackCount ? `${item.trackCount} 首` : '', item.publishDate || ''].filter(Boolean).join(' · ');
  return [item.alias || '', item.songCount ? `${item.songCount} 首歌` : '', item.albumCount ? `${item.albumCount} 张专辑` : ''].filter(Boolean).join(' · ');
}

interface EntityGridProps {
  kind: 'artist' | 'album';
  items: BrowseItem[];
  onOpen: (item: BrowseItem) => void;
  empty: string;
}

export default function EntityGrid({ kind, items, onOpen, empty }: EntityGridProps) {
  if (!items.length) {
    return (
      <div className="cl-music-empty">
        <p className="cl-acc-text">{empty}</p>
      </div>
    );
  }

  return (
    <ul className={`cl-music-cards cl-music-cards--${kind}`}>
      {items.map((item) => {
        const album = isAlbum(item);
        const meta = metaOf(item);
        const line = album ? `${item.name} · ${item.artist}` : item.name;
        return (
          <li key={item.key} className="cl-music-card">
            <button type="button" className="cl-music-card-btn" onClick={() => onOpen(item)} aria-label={`打开${line}`} title={line}>
              <span className="cl-music-card-cover">
                {item.cover ? (
                  <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : kind === 'artist' ? (
                  <UserRound size={28} aria-hidden />
                ) : (
                  <Disc3 size={28} aria-hidden />
                )}
              </span>
              <span className="cl-music-card-name">{item.name}</span>
              {album ? <span className="cl-music-card-artist">{item.artist}</span> : null}
              {meta ? <span className="cl-music-card-meta">{meta}</span> : null}
              <span className="cl-music-card-chips">
                {platformsOf(item).map((label) => (
                  <i key={label}>{label}</i>
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 曲目页顶上那块：头像/封面 + 名字 + 哪几个平台有 + 播放全部 */
export function DetailHead({ item, count, partial, onPlayAll }: {
  item: BrowseItem;
  count: number;
  partial: boolean;
  onPlayAll: () => void;
}) {
  const album: AlbumItem | null = isAlbum(item) ? item : null;
  const artist: ArtistItem | null = album ? null : item;

  return (
    <div className="cl-music-detail">
      <span className={`cl-music-detail-cover${artist ? ' cl-music-detail-cover--round' : ''}`}>
        {item.cover ? (
          <img src={item.cover} alt="" referrerPolicy="no-referrer" />
        ) : artist ? (
          <UserRound size={32} aria-hidden />
        ) : (
          <Disc3 size={32} aria-hidden />
        )}
      </span>
      <div className="cl-music-detail-text">
        <p className="cl-acc-eyebrow">{artist ? '歌手' : '专辑'}</p>
        <h2 className="cl-acc-title cl-music-detail-title">{item.name}</h2>
        <p className="cl-music-detail-sub">
          {album?.artist || artist?.alias || ''}
          {album?.publishDate ? ` · ${album.publishDate}` : ''}
        </p>
        <p className="cl-music-detail-meta">
          {count ? <span>{count} 首</span> : null}
          {platformsOf(item).map((label) => (
            <i key={label} className="cl-music-row-source">{label}</i>
          ))}
        </p>
        {partial ? <p className="cl-music-detail-partial">平台没给整张专辑的曲目，这里是按专辑名搜出来的，可能不全。</p> : null}
      </div>
      {count ? (
        <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--primary cl-music-detail-play" onClick={onPlayAll}>
          <Play size={12} fill="currentColor" /> 播放全部
        </button>
      ) : null}
    </div>
  );
}
