'use client';

/**
 * 搜什么：歌曲 / 歌手 / 专辑。选「歌手」「专辑」时搜的是人和唱片，点进去是热门歌曲 / 整张曲目。
 * 电脑上：搜索框左边的一小块，点一下原地往下展开三项。
 * 手机上：搜索框下面一整条三段式开关，三个选项一眼都看得到，不用点开再选。
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, Disc3, Music2, UserRound } from 'lucide-react';
import { useIsPhone } from './useIsPhone';

export type SearchKind = 'song' | 'artist' | 'album';

export const KIND_OPTIONS: Array<{ id: SearchKind; label: string; hint: string; placeholder: string }> = [
  { id: 'song', label: '歌曲', hint: '按歌名或歌手搜歌', placeholder: '搜歌名或歌手' },
  { id: 'artist', label: '歌手', hint: '找到人，听他的热门歌曲', placeholder: '搜歌手，比如 周杰伦' },
  { id: 'album', label: '专辑', hint: '找到唱片，听整张', placeholder: '搜专辑，比如 叶惠美' },
];

const ICONS: Record<SearchKind, ReactNode> = {
  song: <Music2 size={14} aria-hidden />,
  artist: <UserRound size={14} aria-hidden />,
  album: <Disc3 size={14} aria-hidden />,
};

export function kindOf(kind: SearchKind) {
  return KIND_OPTIONS.find((option) => option.id === kind) ?? KIND_OPTIONS[0];
}

function KindOptions({ kind, onPick }: { kind: SearchKind; onPick: (kind: SearchKind) => void }) {
  return (
    <>
      {KIND_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="option"
          aria-selected={kind === option.id}
          className="cl-music-kind-opt"
          data-active={kind === option.id}
          onClick={() => onPick(option.id)}
        >
          <span className="cl-music-kind-opt-icon">{ICONS[option.id]}</span>
          <span className="cl-music-kind-opt-text">
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </span>
          {kind === option.id ? <Check size={15} aria-hidden /> : null}
        </button>
      ))}
    </>
  );
}

export default function KindPicker({ kind, onChange }: { kind: SearchKind; onChange: (kind: SearchKind) => void }) {
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const current = kindOf(kind);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  const pick = (next: SearchKind) => {
    setOpen(false);
    onChange(next);
  };

  if (phone) {
    const index = Math.max(0, KIND_OPTIONS.findIndex((option) => option.id === kind));
    return (
      <div
        className="cl-acc-seg cl-music-kindseg"
        style={{ '--seg-count': KIND_OPTIONS.length } as CSSProperties}
        role="tablist"
        aria-label="搜索类型"
      >
        <span className="cl-acc-seg-thumb" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden />
        {KIND_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            className="cl-acc-seg-btn"
            aria-selected={kind === option.id}
            data-active={kind === option.id}
            onClick={() => pick(option.id)}
          >
            {ICONS[option.id]}
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <span className="cl-music-kind" ref={rootRef}>
      <button
        type="button"
        className="cl-music-kind-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`搜索类型：${current.label}，点一下换`}
        title={`现在搜的是「${current.label}」，点一下换`}
        onClick={() => setOpen((value) => !value)}
      >
        {ICONS[kind]}
        {current.label}
        <ChevronDown size={13} className="cl-music-kind-caret" aria-hidden />
      </button>
      {open ? (
        <span className="cl-music-menu cl-music-kind-menu" role="listbox" aria-label="搜索类型">
          <KindOptions kind={kind} onPick={pick} />
        </span>
      ) : null}
    </span>
  );
}
