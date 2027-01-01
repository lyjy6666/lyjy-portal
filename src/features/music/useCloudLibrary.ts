'use client';

/**
 * 登录之后，收藏和歌单跟云端那份对齐：登录时拉下来合一次，之后每次改动缓一下再推上去。
 * 没登录就什么都不做（收藏只在本机，见 library.ts）。
 *
 * 写回去的时候带着上次拿到的版本号：期间别的设备改过的话服务器回 409，
 * 这时把两份合一下再写一次，谁的东西都不丢。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getUnifiedUser, onAuthChange, type UnifiedUser } from '@/lib/unifiedAuth';
import { CloudConflict, fetchCloudLibrary, pushCloudLibrary } from './api';
import { emptyLibrary, type MusicLibrary } from './library';
import { mergeLibraries } from './merge';

export type CloudStatus = 'off' | 'syncing' | 'synced' | 'error';

/** 改动之后缓一下再推：连着点好几下收藏只推一次 */
const PUSH_DELAY_MS = 1200;

export interface CloudSync {
  user: UnifiedUser | null;
  /** 登录态读到了没有 */
  ready: boolean;
  status: CloudStatus;
  /** 同步出了什么事（登录过期、连不上……），空的是没事 */
  message: string;
  /** 手动重试 */
  retry: () => void;
}

export function useCloudLibrary(library: MusicLibrary, replace: (library: MusicLibrary) => void, loaded: boolean): CloudSync {
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<CloudStatus>('off');
  const [message, setMessage] = useState('');

  const libraryRef = useRef(library);
  libraryRef.current = library;
  const replaceRef = useRef(replace);
  replaceRef.current = replace;
  const userRef = useRef(user);
  userRef.current = user;

  /** 从云端拉过一次之后才开始往上推 */
  const readyRef = useRef(false);
  const versionRef = useRef(0);
  /** 上次和云端对齐时本机这份的 updatedAt：一样就不用再推 */
  const syncedAtRef = useRef('');
  const busyRef = useRef(false);

  useEffect(() => {
    const sync = () => {
      setUser(getUnifiedUser());
      setReady(true);
    };
    sync();
    return onAuthChange(sync);
  }, []);

  const fail = useCallback((error: unknown) => {
    const code = error && typeof error === 'object' && 'status' in error ? Number((error as { status?: unknown }).status) : 0;
    // 登录过期：不再往上推，收藏先留在本机，重新登录后会补传。别的失败等下次改动再试
    if (code === 401 || code === 403) readyRef.current = false;
    setStatus(code === 401 || code === 403 ? 'off' : 'error');
    setMessage(code === 401 || code === 403 ? '登录过期了，收藏先存在本机。重新登录一次就会补传' : '云端暂时连不上，收藏先存在本机');
  }, []);

  /** 本机这份推到云端。撞上别的设备改过：合一下再写一次 */
  const push = useCallback(async (retry: boolean): Promise<void> => {
    const token = userRef.current?.token;
    if (!token || !readyRef.current) return;
    busyRef.current = true;
    setStatus('syncing');
    try {
      const local = libraryRef.current;
      versionRef.current = await pushCloudLibrary(token, local, versionRef.current);
      syncedAtRef.current = local.updatedAt;
      // 推的时候本机又改了：再推一次把它带上
      if (libraryRef.current.updatedAt !== local.updatedAt) {
        busyRef.current = false;
        return push(true);
      }
      setStatus('synced');
      setMessage('');
    } catch (error) {
      if (error instanceof CloudConflict) {
        const { merged, changedA } = mergeLibraries(libraryRef.current, error.library ?? emptyLibrary());
        if (changedA) replaceRef.current(merged);
        versionRef.current = error.version;
        syncedAtRef.current = merged.updatedAt;
        busyRef.current = false;
        if (retry) return push(false);
        setStatus('error');
        setMessage('和另一台设备的改动撞上了，刷新一下页面就好');
        return;
      }
      fail(error);
    } finally {
      busyRef.current = false;
    }
  }, [fail]);

  /** 登录后先看云端：云端有就把两份合一下，云端还没有就把本机的传上去 */
  const pull = useCallback(async () => {
    const token = userRef.current?.token;
    if (!token) return;
    busyRef.current = true;
    setStatus('syncing');
    try {
      const remote = await fetchCloudLibrary(token);
      const local = libraryRef.current;
      versionRef.current = remote.version;
      if (!remote.library || remote.version === 0) {
        if (local.favorites.length || local.playlists.length) versionRef.current = await pushCloudLibrary(token, local, remote.version);
        readyRef.current = true;
        syncedAtRef.current = local.updatedAt;
      } else {
        const { merged, changedA, changedB } = mergeLibraries(local, remote.library);
        readyRef.current = true;
        if (changedA) replaceRef.current(merged);
        if (changedB) versionRef.current = await pushCloudLibrary(token, merged, remote.version);
        syncedAtRef.current = changedA ? merged.updatedAt : local.updatedAt;
      }
      setStatus('synced');
      setMessage('');
    } catch (error) {
      fail(error);
    } finally {
      busyRef.current = false;
    }
  }, [fail]);

  const uid = user?.id ?? null;
  const hasToken = Boolean(user?.token);

  // 登录、换账号、退出：重新对齐一次
  useEffect(() => {
    if (!loaded) return;
    if (uid !== null && hasToken) {
      void pull();
      return;
    }
    readyRef.current = false;
    versionRef.current = 0;
    setStatus('off');
    // 老的登录态没有凭证：重新登录一次才有
    setMessage(uid !== null && !hasToken ? '重新登录一次，收藏就能同步到云端' : '');
  }, [uid, hasToken, loaded, pull]);

  // 本机改了：缓一下推上去
  useEffect(() => {
    if (!loaded || uid === null || !hasToken || !readyRef.current) return;
    if (library.updatedAt === syncedAtRef.current) return;
    const timer = window.setTimeout(() => {
      if (!busyRef.current) void push(true);
    }, PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [library, loaded, uid, hasToken, push]);

  return { user, ready, status, message, retry: () => void pull() };
}
