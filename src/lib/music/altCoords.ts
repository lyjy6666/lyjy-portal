/**
 * 免费音乐·同一首歌在各平台的已知坐标（纯内存小表，前后端共用、无 Node 依赖）。
 *
 * 「全部」搜索把一首歌合成一条时本来就有它在 5 个平台的 ID（row.sources），
 * 但播放队列里只存一个主平台坐标。这里把多平台坐标顺手记下来，取地址失败换源时
 * 直接拿另一平台的现成 ID 去试，不用再花一两秒重新搜一次关键词。
 */
import { trackKey } from './track';
import type { SourceId, TrackRef } from './types';

const MAX_ENTRIES = 1500;
const store = new Map<string, Partial<Record<SourceId, TrackRef>>>();

export function rememberSources(sources?: Partial<Record<SourceId, TrackRef>>): void {
  if (!sources) return;
  const refs = Object.values(sources).filter((t): t is TrackRef => Boolean(t && t.id));
  if (!refs.length) return;
  for (const t of refs) {
    if (store.has(trackKey(t))) store.delete(trackKey(t));
    store.set(trackKey(t), { ...sources });
    if (store.size > MAX_ENTRIES) {
      const oldest = store.keys().next().value;
      if (oldest) store.delete(oldest);
    }
  }
}

export function altSourcesFor(track: TrackRef): TrackRef[] {
  const found = store.get(trackKey(track));
  if (!found) return [];
  const selfKey = trackKey(track);
  return Object.values(found)
    .filter((t): t is TrackRef => Boolean(t && t.id) && trackKey(t as TrackRef) !== selfKey)
    .slice(0, 4);
}
