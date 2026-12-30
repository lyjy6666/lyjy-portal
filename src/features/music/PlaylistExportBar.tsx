'use client';

/**
 * 免费音乐·歌单导出条：一键复制「歌名 - 歌手」纯文本、复制/下载 CSV（歌名、歌手、专辑、平台、时长）。
 */
import { useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { formatTracksAsText, tracksToCsv } from '@/lib/music/exportTracks';
import type { TrackRef } from '@/lib/music/types';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 走兜底 */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export default function PlaylistExportBar({ tracks, title }: { tracks: TrackRef[]; title: string }) {
  const [copiedKind, setCopiedKind] = useState<string>('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (!tracks.length) return null;

  const flash = (kind: string) => {
    setCopiedKind(kind);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopiedKind(''), 2200);
  };

  const onCopyText = async () => {
    const ok = await copyText(formatTracksAsText(tracks));
    if (ok) { flash('text'); toast.success(`已复制 ${tracks.length} 首歌（歌名 - 歌手）`); }
    else toast.error('复制失败，请改用下载 CSV');
  };

  const onCopyCsv = async () => {
    const ok = await copyText(tracksToCsv(tracks));
    if (ok) { flash('csv'); toast.success(`已复制 ${tracks.length} 首歌的 CSV 内容`); }
    else toast.error('复制失败，请改用下载 CSV');
  };

  const onDownloadCsv = () => {
    const blob = new Blob([`﻿${tracksToCsv(tracks)}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || '歌单'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('download');
    toast.success('CSV 已开始下载');
  };

  return (
    <div className="cl-music-exportbar" aria-label="导出歌单">
      <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={onCopyText}>
        {copiedKind === 'text' ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
        {copiedKind === 'text' ? '已复制歌名歌手' : '复制歌名歌手'}
      </button>
      <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={onCopyCsv}>
        <Copy size={13} aria-hidden /> {copiedKind === 'csv' ? '已复制 CSV' : '复制 CSV'}
      </button>
      <button type="button" className="cl-acc-btn cl-acc-btn--sm cl-acc-btn--ghost" onClick={onDownloadCsv}>
        {copiedKind === 'download' ? <Check size={13} aria-hidden /> : <Download size={13} aria-hidden />} 下载 CSV
      </button>
      <span className="cl-music-exportbar-note">共 {tracks.length} 首</span>
    </div>
  );
}
