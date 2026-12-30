/**
 * 免费音乐·歌单导出成文本 / CSV（纯函数，前后端都可引用）。
 */
import { SOURCE_LABELS, type TrackRef } from './types';

/** 每行一条「歌名 - 歌手」，方便直接复制去备忘录、搜索框或别的平台 */
export function formatTracksAsText(tracks: TrackRef[]): string {
  return tracks.map((t) => `${t.title} - ${t.artist}`).join('\n');
}

function csvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  const s = String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV 文本（不带 BOM；下载为 .csv 文件时再加 BOM 让 Excel 正确识别中文） */
export function tracksToCsv(tracks: TrackRef[]): string {
  const lines = ['序号,歌名,歌手,专辑,来源平台,时长(秒)'];
  tracks.forEach((t, i) => {
    lines.push([
      i + 1,
      csvCell(t.title),
      csvCell(t.artist),
      csvCell(t.album),
      csvCell(SOURCE_LABELS[t.source] || t.source),
      csvCell(t.duration),
    ].join(','));
  });
  return lines.join('\r\n');
}
