/**
 * 免费音乐·平台登录凭证（服务端专用，严禁被客户端组件 import）。
 *
 * 支持网易云音乐与 QQ 音乐的扫码登录，以及手动粘贴 Cookie 兜底。
 * 登录成功后平台 Cookie 不直接下发给浏览器，而是用服务端密钥做 AES-256-GCM 加密，
 * 封装成 24 小时有效的 credential 字符串交回前端；后续拉取个人歌单时前端再把它传回来解密。
 * 服务端不存内存会话，因此重启或 Serverless 多实例切换都不受影响。
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { arr, idStr, num, rec, str } from './json';
import { fetchJson, fetchRaw, queryString, UpstreamError } from './http';
import {
  fetchPublicPlaylistTracks, qqTrackOf, weapiPost, MAX_IMPORT_TRACKS,
  type PlaylistSummary, type PlaylistTracksResult,
} from './playlistImport';
import type { SourceId, TrackRef } from './types';

const NETEASE_QR_UA = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/3.0.18.203152';
const QQ_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const QQ_APPID = '716027609';
const QQ_AID = '716027609';
const QQ_OAUTH_CLIENT_ID = '100497308';
const QQ_OAUTH_SCOPE = 'get_user_info,get_app_friends';
const QQ_LOGIN_JUMP = 'https://graph.qq.com/oauth2.0/login_jump';
const CREDENTIAL_TTL_SEC = 24 * 3600;

export interface AuthProfile {
  nickname: string;
  avatar?: string;
}

export interface QrCreateResult {
  platform: 'netease' | 'qq';
  sessionId: string;
  qrUrl?: string;
  qrImage?: string;
}

export interface QrPollResult {
  status: 'waiting' | 'scanned' | 'expired' | 'ok' | 'error';
  message?: string;
  credential?: string;
  profile?: AuthProfile;
}

/* ---------------------------------------------------------------- 凭证加解密 */

function secretKey(): Buffer {
  const s = process.env.HOMEWORK_TOKEN_SECRET || process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '';
  if (!s) throw new Error('服务端未配置凭证密钥');
  return createHash('sha256').update(s).digest();
}

export function sealPayload(obj: Record<string, unknown>, ttlSec = CREDENTIAL_TTL_SEC): string {
  const body = JSON.stringify({ ...obj, exp: Math.floor(Date.now() / 1000) + ttlSec });
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv);
  const enc = Buffer.concat([cipher.update(body, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}

export function openPayload(token: string): Record<string, unknown> | null {
  if (!token || token.length > 20000) return null;
  try {
    const [iv, tag, data] = token.split('.');
    if (!iv || !tag || !data) return null;
    const decipher = createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const plain = Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
    const obj = rec(JSON.parse(plain));
    if (num(obj.exp) && (num(obj.exp) as number) < Math.floor(Date.now() / 1000)) return null;
    return obj;
  } catch {
    return null;
  }
}

export function issueCredential(platform: SourceId, cookie: string, profile: AuthProfile): string {
  return sealPayload({ kind: 'platform-cookie', platform, cookie, nickname: profile.nickname, avatar: profile.avatar || '' });
}

export function readCredential(token: string): { platform: SourceId; cookie: string; nickname: string } {
  const payload = openPayload(token || '');
  if (!payload || payload.kind !== 'platform-cookie' || typeof payload.cookie !== 'string' || !isPlatformId(payload.platform)) {
    throw new UpstreamError('登录凭证已失效，请重新扫码或粘贴 Cookie');
  }
  return { platform: payload.platform, cookie: payload.cookie, nickname: str(payload.nickname) };
}

function isPlatformId(v: unknown): v is SourceId {
  return v === 'netease' || v === 'qq' || v === 'kugou' || v === 'kuwo' || v === 'migu';
}

/* ---------------------------------------------------------------- Cookie 工具 */

function parseCookiePairs(cookieHeader: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of cookieHeader.split(';')) {
    const s = part.trim();
    const idx = s.indexOf('=');
    if (idx <= 0) continue;
    const k = s.slice(0, idx).trim();
    const v = s.slice(idx + 1).trim();
    if (!k || /^(max-age|expires|path|domain|samesite|priority)$/i.test(k)) continue;
    map.set(k, v);
  }
  return map;
}

function mapToCookieString(map: Map<string, string>): string {
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

/** 轻量 CookieJar：按域名归属存 Cookie，模拟浏览器跨 ptlogin / graph.qq.com 跳转 */
class CookieJar {
  private jar = new Map<string, { value: string; domain: string }>();

  constructor(initial?: Record<string, { value: string; domain: string }>) {
    if (initial) Object.entries(initial).forEach(([k, v]) => { this.jar.set(k, v); });
  }

  addFromSetCookie(setCookies: string[], requestUrl: string): void {
    const host = new URL(requestUrl).hostname.toLowerCase();
    for (const line of setCookies) {
      const parts = line.split(';');
      const first = parts[0]?.trim() || '';
      const eq = first.indexOf('=');
      if (eq <= 0) continue;
      const name = first.slice(0, eq).trim();
      const value = first.slice(eq + 1).trim();
      let domain = host;
      let expired = false;
      for (const attr of parts.slice(1)) {
        const [rawK, ...rest] = attr.trim().split('=');
        const k = (rawK || '').toLowerCase();
        const v = rest.join('=').trim();
        if (k === 'domain' && v) domain = v.toLowerCase().replace(/^\./, '');
        if (k === 'max-age' && Number(v) <= 0) expired = true;
      }
      const key = `${domain}|${name}`;
      if (expired) this.jar.delete(key);
      else this.jar.set(key, { value, domain });
    }
  }

  headerFor(requestUrl: string): string {
    const host = new URL(requestUrl).hostname.toLowerCase();
    const out: string[] = [];
    for (const [key, item] of this.jar.entries()) {
      if (host === item.domain || host.endsWith(`.${item.domain}`)) out.push(`${key.slice(key.indexOf('|') + 1)}=${item.value}`);
    }
    return out.join('; ');
  }

  get(name: string): string {
    let found = '';
    for (const [key, item] of this.jar.entries()) {
      if (key.endsWith(`|${name}`) || key.slice(key.indexOf('|') + 1) === name) found = item.value;
    }
    return found;
  }

  serialize(): Record<string, { value: string; domain: string }> {
    return Object.fromEntries(this.jar.entries());
  }
}

async function qqFetch(
  jar: CookieJar,
  url: string,
  opts: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; binary?: boolean; timeoutMs?: number } = {},
): Promise<{ status: number; location: string | null; text: string; buffer: Buffer | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15000);
  try {
    const cookieHeader = jar.headerFor(url);
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: {
        'User-Agent': QQ_UA,
        Accept: '*/*',
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body,
      redirect: 'manual',
      signal: controller.signal,
    });
    jar.addFromSetCookie(res.headers.getSetCookie ? res.headers.getSetCookie() : [], url);
    const location = res.headers.get('location');
    if (opts.binary) {
      const ab = await res.arrayBuffer();
      return { status: res.status, location, text: '', buffer: Buffer.from(ab) };
    }
    return { status: res.status, location, text: await res.text(), buffer: null };
  } finally {
    clearTimeout(timer);
  }
}

function hash33(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 4294967296;
  return h & 0x7fffffff;
}

function gtk33(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 4294967296;
  return h & 0x7fffffff;
}

/* ---------------------------------------------------------------- 网易云扫码 */

export async function createNeteaseQr(): Promise<QrCreateResult> {
  const data = rec(await fetchJson('https://interface.music.163.com/api/login/qrcode/unikey', {
    method: 'POST',
    headers: {
      'User-Agent': NETEASE_QR_UA,
      Referer: 'https://music.163.com/',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ type: '3' }).toString(),
  }));
  const unikey = str(data.unikey);
  if (num(data.code) !== 200 || !unikey) throw new UpstreamError('网易云二维码生成失败，请稍后重试');
  const qrUrl = `https://music.163.com/login?codekey=${encodeURIComponent(unikey)}`;
  const qrImage = await QRCode.toDataURL(qrUrl, { width: 240, margin: 1 });
  return { platform: 'netease', sessionId: unikey, qrUrl, qrImage };
}

function extractNeteaseCookie(cookieField: string, rawText: string, setCookies: string[]): string {
  const map = new Map<string, string>();
  const attributeKeys = new Set(['max-age', 'expires', 'path', 'domain', 'httponly', 'secure', 'samesite', 'priority']);
  const knownKeys = ['MUSIC_U', 'MUSIC_A', '__csrf', 'NMTID', '__remember_me', 'NTES_SID', 'WNMCID', 'JSESSIONID-WYYY'];
  const put = (name: string, value: string) => {
    const k = name.trim().replace(/^["'{]+/, '');
    const v = value.trim().replace(/^["']+|["'}]+$/g, '');
    if (!k || !v || attributeKeys.has(k.toLowerCase())) return;
    if (!knownKeys.includes(k)) return;
    if (!map.has(k)) map.set(k, v);
  };

  for (const line of setCookies) {
    const first = (line.split(';')[0] || '').trim();
    const eq = first.indexOf('=');
    if (eq > 0) put(first.slice(0, eq), first.slice(eq + 1));
  }

  // 网易云 803 会把整串 Cookie 放在 JSON 的 cookie 字段里（如 "MUSIC_U=xxx; Max-Age=...; __csrf=yyy; Path=/"）
  if (cookieField) {
    for (const part of cookieField.split(/[;,]/)) {
      const s = part.trim();
      const eq = s.indexOf('=');
      if (eq > 0) put(s.slice(0, eq), s.slice(eq + 1));
    }
  }
  // 兜底：直接从整个响应文本里按常见登录键抓一遍（兼容 JSON 字段里的引号边界）
  for (const key of knownKeys) {
    if (map.has(key)) continue;
    const m = rawText.match(new RegExp(`["'\\s;,{:]${key}=([^;\\s,"'}\\\\]+)`));
    if (m) put(key, m[1]);
  }

  map.set('os', 'pc');
  map.set('appver', '2.10.0');
  map.set('channel', 'netease');
  return mapToCookieString(map);
}

async function neteaseProfileAndCredential(cookie: string): Promise<{ credential: string; profile: AuthProfile }> {
  const data = await weapiPost<Record<string, unknown>>('/weapi/nuser/account/get', {}, cookie);
  const profile = rec(data.profile);
  const uid = num(profile.userId);
  if (num(data.code) !== 200 || !uid) throw new UpstreamError('网易云登录已失效，请重新扫码');
  const authProfile: AuthProfile = {
    nickname: str(profile.nickname) || `网易云用户 ${uid}`,
    avatar: cleanAvatar(str(profile.avatarUrl)),
  };
  return { credential: issueCredential('netease', cookie, authProfile), profile: authProfile };
}

function cleanAvatar(u: string): string | undefined {
  if (!u) return undefined;
  return u.startsWith('http://') ? `https://${u.slice(7)}` : u;
}

export async function pollNeteaseQr(unikey: string): Promise<QrPollResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('https://interface.music.163.com/api/login/qrcode/client/login', {
      method: 'POST',
      headers: {
        'User-Agent': NETEASE_QR_UA,
        Referer: 'https://music.163.com/',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ key: unikey, type: '3' }).toString(),
      signal: controller.signal,
    });
    const rawText = await res.text();
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const data = rec(JSON.parse(rawText));
    const code = num(data.code);
    if (code === 801) return { status: 'waiting' };
    if (code === 802) return { status: 'scanned' };
    if (code === 800 || code === 8011 || code === 8021) return { status: 'expired' };
    if (code === 803) {
      const cookie = extractNeteaseCookie(str(data.cookie), rawText, setCookies);
      if (!cookie.includes('MUSIC_U=')) {
        return { status: 'error', message: '网易云授权成功但没拿到登录凭证（MUSIC_U），请刷新二维码重试' };
      }
      try {
        const { credential, profile } = await neteaseProfileAndCredential(cookie);
        return { status: 'ok', credential, profile };
      } catch (err) {
        return { status: 'error', message: err instanceof Error && err.message ? err.message : '网易云账号信息读取失败，请刷新二维码重试' };
      }
    }
    return { status: 'error', message: str(data.message) || '扫码状态异常，请刷新二维码重试' };
  } catch {
    return { status: 'error', message: '查询扫码状态超时，请稍后再试' };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------------------------------------------------------- QQ 扫码 */

export async function createQqQr(): Promise<QrCreateResult> {
  const jar = new CookieJar();
  const warmupParams = queryString({
    appid: QQ_APPID, daid: 383, style: 33, login_text: '登录', hide_title_bar: 1, hide_border: 1, target: 'self',
    s_url: QQ_LOGIN_JUMP, pt_3rd_aid: QQ_OAUTH_CLIENT_ID, theme: 2,
  });
  try {
    await qqFetch(jar, `https://xui.ptlogin2.qq.com/cgi-bin/xlogin?${warmupParams}`);
  } catch { /* 预热失败不阻断，后面 ptqrshow 会带 cookie */ }

  const showParams = queryString({
    appid: QQ_APPID, e: 2, l: 'M', s: 3, d: 72, v: 4, t: (Date.now() / 1000).toFixed(6), daid: 383,
    pt_3rd_aid: QQ_OAUTH_CLIENT_ID, u1: QQ_LOGIN_JUMP,
  });
  const resp = await qqFetch(jar, `https://xui.ptlogin2.qq.com/ssl/ptqrshow?${showParams}`, {
    headers: { Referer: 'https://xui.ptlogin2.qq.com/' }, binary: true,
  });
  const qrsig = jar.get('qrsig');
  if (!qrsig || !resp.buffer || resp.buffer.length < 200) {
    throw new UpstreamError('QQ 二维码获取失败，请稍后重试');
  }
  const sessionId = sealPayload({ kind: 'qq-qr', qrsig, jar: jar.serialize() }, 5 * 60);
  return {
    platform: 'qq',
    sessionId,
    qrImage: `data:image/png;base64,${resp.buffer.toString('base64')}`,
  };
}

async function completeQqMusicLogin(jar: CookieJar, redirectUrl: string): Promise<{ cookie: string; uin: string; nickname: string }> {
  // 1) 跟随 ptlogin 的跳转链，拿到 graph.qq.com 的 p_skey
  let current = redirectUrl;
  for (let i = 0; i < 10; i++) {
    const r = await qqFetch(jar, current, { headers: { Referer: 'https://xui.ptlogin2.qq.com/' } });
    if (r.status >= 300 && r.status < 400 && r.location) {
      current = new URL(r.location, current).toString();
      continue;
    }
    current = r.location ? new URL(r.location, current).toString() : current;
    break;
  }
  const pSkey = jar.get('p_skey');
  if (!pSkey) throw new UpstreamError('QQ 登录跳转未完成，缺少 p_skey');

  // 2) OAuth 授权拿 code（手动跳转，在每一跳 URL 里找 code 参数）
  const redirectUri = `https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=${encodeURIComponent('https://y.qq.com/')}`;
  const form = new URLSearchParams({
    response_type: 'code', client_id: QQ_OAUTH_CLIENT_ID, redirect_uri: redirectUri, scope: QQ_OAUTH_SCOPE, state: 'state',
    switch: '', from_ptlogin: '1', src: '1', update_auth: '1', openapi: '1010_1030', g_tk: String(gtk33(pSkey)),
    auth_time: String(Date.now()), ui: randomUUID(),
  });
  const authUrl = 'https://graph.qq.com/oauth2.0/authorize';
  let stepUrl: string | null = authUrl;
  let code = '';
  for (let hop = 0; hop < 8 && stepUrl && !code; hop++) {
    const u: URL = new URL(stepUrl as string);
    code = u.searchParams.get('code') || '';
    if (code) break;
    const isFirst = hop === 0;
    const r = await qqFetch(jar, u.toString(), isFirst ? {
      method: 'POST',
      headers: {
        Referer: QQ_LOGIN_JUMP, Origin: 'https://graph.qq.com', 'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    } : { headers: { Referer: authUrl } });
    if (r.location) {
      const nextUrl = new URL(r.location, u).toString();
      code = new URL(nextUrl).searchParams.get('code') || '';
      stepUrl = nextUrl;
    } else {
      stepUrl = null;
    }
  }
  if (!code) throw new UpstreamError('QQ 授权未返回 code，请重新扫码');

  // 3) 用 code 换 QQ 音乐的 qm_keyst
  const payload = JSON.stringify({
    comm: { g_tk: 5381, platform: 'yqq', ct: 24, cv: 0 },
    req: { module: 'QQConnectLogin.LoginServer', method: 'QQLogin', param: { code } },
  });
  const loginRes = await qqFetch(jar, 'https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    headers: { Referer: 'https://y.qq.com/', 'Content-Type': 'application/json' },
    body: payload,
  });
  const parsed = rec(JSON.parse(loginRes.text || '{}'));
  const req = rec(parsed.req);
  if (num(parsed.code) !== 0 || num(req.code) !== 0) {
    throw new UpstreamError(`QQ 音乐登录接口拒绝：${str(req.msg) || str(req.message) || '请重试'}`);
  }
  const data = rec(req.data);
  const kv = (keys: string[]): string => {
    for (const k of keys) {
      const v = data[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && v > 0) return String(Math.floor(v));
    }
    return '';
  };
  const musicKey = kv(['musickey', 'music_key', 'qqmusic_key', 'qm_keyst', 'strMusicKey']);
  const musicId = kv(['musicid', 'musicId', 'userid', 'user_id', 'uin']);

  const cookieMap = new Map<string, string>();
  for (const entry of Object.entries(jar.serialize())) {
    cookieMap.set(entry[0].slice(entry[0].indexOf('|') + 1), entry[1].value);
  }
  if (musicKey) {
    cookieMap.set('musickey', musicKey);
    cookieMap.set('qqmusic_key', musicKey);
    cookieMap.set('qm_keyst', musicKey);
  }
  if (musicId) cookieMap.set('musicid', musicId);
  const rawUin = kv(['uin']) || cookieMap.get('uin') || cookieMap.get('p_uin') || musicId || '';
  const uin = normalizeQqUin(rawUin);
  if (uin) {
    cookieMap.set('uin', uin);
    if (!cookieMap.get('p_uin')) cookieMap.set('p_uin', `o${uin}`);
  }
  const cookie = mapToCookieString(cookieMap);
  if (!cookieMap.get('qm_keyst')) throw new UpstreamError('QQ 登录成功但没拿到音乐播放凭证（qm_keyst）');

  // 验证 Cookie 确实可用并拿昵称
  try {
    const chk = await fetchQqCreatedLists(uin, cookie);
    const nick = str(chk.nickname);
    return { cookie, uin, nickname: nick || `QQ音乐用户 ${uin}` };
  } catch {
    return { cookie, uin, nickname: `QQ音乐用户 ${uin}` };
  }
}

export async function pollQqQr(sessionToken: string): Promise<QrPollResult> {
  const state = openPayload(sessionToken || '');
  if (!state || state.kind !== 'qq-qr') return { status: 'expired', message: '二维码已过期，请刷新重试' };
  const qrsig = str(state.qrsig);
  const jar = new CookieJar(rec(state.jar) as Record<string, { value: string; domain: string }>);
  const loginSig = jar.get('pt_login_sig') || '';

  const params = queryString({
    u1: QQ_LOGIN_JUMP, ptqrtoken: hash33(qrsig), ptredirect: 0, h: 1, t: 1, g: 1, from_ui: 1, ptlang: 2052,
    action: `0-0-${Date.now()}`, js_ver: '26071711', js_type: 1, login_sig: loginSig, pt_uistyle: 40, aid: QQ_AID,
    daid: 383, pt_3rd_aid: QQ_OAUTH_CLIENT_ID, pt_js_version: 'c1987b96',
  });
  const res = await qqFetch(jar, `https://xui.ptlogin2.qq.com/ssl/ptqrlogin?${params}`, {
    headers: { Referer: 'https://xui.ptlogin2.qq.com/' },
  });
  const matches = [...res.text.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  if (matches.length < 3) return { status: 'error', message: 'QQ 扫码状态返回异常，请重试' };
  const code = matches[0];
  const redirectUrl = matches[2] || '';
  const message = matches[4] || '';

  if (code === '66') return { status: 'waiting' };
  if (code === '67') return { status: 'scanned' };
  if (code === '65') return { status: 'expired' };
  if (code === '0') {
    if (!redirectUrl) return { status: 'error', message: 'QQ 登录回调地址缺失，请重新扫码' };
    try {
      const { cookie, nickname } = await completeQqMusicLogin(jar, redirectUrl);
      const authProfile: AuthProfile = { nickname };
      return { status: 'ok', credential: issueCredential('qq', cookie, authProfile), profile: authProfile };
    } catch (err) {
      return { status: 'error', message: err instanceof Error ? err.message : 'QQ 登录凭证交换失败，请重新扫码' };
    }
  }
  return { status: 'error', message: message || 'QQ 扫码登录失败' };
}

/* ---------------------------------------------------------------- 手动粘贴 Cookie 兜底 */

export async function credentialFromPastedCookie(platform: SourceId, rawCookie: string): Promise<{ credential: string; profile: AuthProfile }> {
  const cleaned = rawCookie.replace(/[\r\n]/g, ' ').trim();
  if (cleaned.length < 10 || cleaned.length > 8000) throw new UpstreamError('Cookie 长度不对，请复制完整的 Cookie 请求头');
  if (platform === 'netease') {
    const cookie = mapToCookieString(parseCookiePairs(cleaned));
    return neteaseProfileAndCredential(cookie);
  }
  if (platform === 'qq') {
    const map = parseCookiePairs(cleaned);
    const uin = normalizeQqUin(map.get('uin') || map.get('p_uin') || map.get('musicid') || '');
    if (!uin) throw new UpstreamError('Cookie 里缺少 uin，请复制 y.qq.com 网页登录后的完整 Cookie');
    const key = map.get('qm_keyst') || map.get('qqmusic_key') || map.get('musickey') || map.get('p_skey') || '';
    if (!key) throw new UpstreamError('Cookie 里缺少 qm_keyst / musickey，请确认已登录 QQ 音乐网页版');
    if (!map.get('qm_keyst')) { map.set('qm_keyst', key); map.set('qqmusic_key', key); map.set('musickey', key); }
    map.set('uin', uin);
    const cookie = mapToCookieString(map);
    // 试拉一次个人歌单验证可用性
    const res = await fetchQqCreatedLists(uin, cookie);
    const profile: AuthProfile = { nickname: res.nickname || `QQ音乐用户 ${uin}` };
    return { credential: issueCredential('qq', cookie, profile), profile };
  }
  throw new UpstreamError('扫码/粘贴 Cookie 读取「我喜欢的音乐」目前支持网易云和 QQ 音乐；其它三家可直接导入公开歌单链接');
}

function normalizeQqUin(raw: string): string {
  let s = raw.trim();
  if (/^o\d+$/.test(s)) s = s.slice(1);
  s = s.replace(/^0+/, '');
  return /^\d+$/.test(s) ? s : '';
}

/* ---------------------------------------------------------------- 拉取我的歌单列表 */

async function fetchQqCreatedLists(uin: string, cookie: string): Promise<{ nickname?: string; items: PlaylistSummary[] }> {
  const url = `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?${queryString({
    hostuin: uin, sin: 0, size: 50, format: 'json', inCharset: 'utf8', outCharset: 'utf-8',
  })}`;
  const res = rec(await fetchJson(url, { headers: { Referer: 'https://y.qq.com/', Cookie: cookie } }));
  if (num(res.code) !== 0) throw new UpstreamError(`QQ 歌单列表接口返回 ${num(res.code)}（Cookie 可能过期）`);
  const data = rec(res.data);
  const items: PlaylistSummary[] = [];
  const seen = new Set<string>();
  let nickname = '';
  const push = (p: PlaylistSummary) => {
    if (!p.id || !p.name || seen.has(p.id) || p.id === '0') return;
    seen.add(p.id);
    items.push(p);
  };
  for (const raw of arr(data.disslist)) {
    const r = rec(raw);
    const dissid = idStr(r.dissid) || idStr(r.tid);
    const dirid = idStr(r.dirid);
    const id = dissid && dissid !== '0' ? dissid : dirid;
    if (!nickname) nickname = str(r.nickname) || str(r.creator) || '';
    push({
      platform: 'qq',
      id: dissid && dissid !== '0' ? id : `dir:${dirid}`,
      name: firstNonEmpty(str(r.diss_name), str(r.title), str(r.dissname)),
      cover: cleanImg(firstNonEmpty(str(r.diss_cover), str(r.cover))),
      trackCount: num(r.song_cnt) ?? num(r.song_num) ?? num(r.song_count),
    });
  }
  for (const raw of arr(data.list)) {
    const r = rec(raw);
    const id = idStr(r.dissid);
    push({
      platform: 'qq',
      id,
      name: firstNonEmpty(str(r.dissname), str(r.title)),
      cover: cleanImg(str(r.imgurl)),
      trackCount: num(r.song_count) ?? num(r.song_num),
    });
  }
  return { nickname, items };
}

function firstNonEmpty(...vals: string[]): string {
  return vals.find(Boolean) || '';
}

function cleanImg(u: string): string | undefined {
  if (!u) return undefined;
  return u.startsWith('http://') ? `https://${u.slice(7)}` : u;
}

export async function listUserPlaylists(credentialToken: string): Promise<{ platform: SourceId; nickname: string; items: PlaylistSummary[] }> {
  const { platform, cookie, nickname } = readCredential(credentialToken);
  if (platform === 'netease') {
    const acc = await weapiPost<Record<string, unknown>>('/weapi/nuser/account/get', {}, cookie);
    const uid = num(rec(acc.profile).userId);
    if (!uid) throw new UpstreamError('网易云登录已失效，请重新扫码');
    const res = await weapiPost<Record<string, unknown>>('/weapi/user/playlist', {
      uid, limit: 100, offset: 0, includeVideo: false,
    }, cookie);
    const list = arr(res.playlist);
    if (num(res.code) !== 200 || !list.length) throw new UpstreamError('没读到网易云歌单，请确认歌单不为空或重新登录');
    const items = list.map((raw, idx): PlaylistSummary => {
      const r = rec(raw);
      const specialType = num(r.specialType) ?? 0;
      return {
        platform: 'netease',
        id: idStr(r.id),
        name: str(r.name) || `歌单 ${idx + 1}`,
        cover: cleanImg(str(r.coverImgUrl)),
        trackCount: num(r.trackCount),
        isLiked: specialType === 5 || (idx === 0 && str(r.name).includes('喜欢')),
      };
    }).filter((p) => Boolean(p.id));
    return { platform: 'netease', nickname: nickname || `网易云用户 ${uid}`, items };
  }

  if (platform === 'qq') {
    const map = parseCookiePairs(cookie);
    const uin = normalizeQqUin(map.get('uin') || map.get('p_uin') || map.get('musicid') || '');
    if (!uin) throw new UpstreamError('QQ Cookie 缺少 uin，请重新登录');
    const items: PlaylistSummary[] = [];
    // 「我喜欢的音乐」排第一个
    try {
      const fav = await fetchQqFavoritesPage(uin, cookie, 0, 1);
      items.push({
        platform: 'qq', id: 'profile:favorites', name: '我喜欢的音乐', trackCount: fav.total, isLiked: true,
        cover: fav.tracks[0]?.cover,
      });
    } catch {
      items.push({ platform: 'qq', id: 'profile:favorites', name: '我喜欢的音乐', isLiked: true });
    }
    const created = await fetchQqCreatedLists(uin, cookie);
    items.push(...created.items.filter((it) => it.id && it.name));
    return { platform: 'qq', nickname: created.nickname || nickname || `QQ音乐用户 ${uin}`, items };
  }

  throw new UpstreamError('该平台暂不支持读取个人歌单');
}

/* ---------------------------------------------------------------- 拉取某张个人歌单的曲目 */

async function fetchQqFavoritesPage(uin: string, cookie: string, offset: number, size: number): Promise<{ total: number; tracks: TrackRef[] }> {
  const url = `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${queryString({
    format: 'json', inCharset: 'utf8', outCharset: 'utf-8', platform: 'yqq.json', needNewCode: 0,
    loginUin: uin, hostUin: 0, notice: 0, g_tk: 5381, ct: 20, cid: 205360956, userid: uin, reqtype: 1, sin: offset, ein: offset + size - 1,
  })}`;
  const res = rec(await fetchJson(url, { headers: { Referer: 'https://y.qq.com/', Cookie: cookie } }));
  if (num(res.code) !== 0) throw new UpstreamError('读取 QQ「我喜欢的音乐」失败（Cookie 可能过期）');
  const data = rec(res.data);
  const tracks = arr(data.songlist).map((raw) => qqTrackOf(rec(rec(raw).data))).filter((t): t is TrackRef => t !== null);
  return { total: num(data.totalsong) ?? tracks.length, tracks };
}

async function fetchQqFavoritesAll(uin: string, cookie: string): Promise<PlaylistTracksResult> {
  const tracks: TrackRef[] = [];
  let total = 0;
  const pageSize = 50;
  for (let offset = 0; offset < MAX_IMPORT_TRACKS; offset += pageSize) {
    const page = await fetchQqFavoritesPage(uin, cookie, offset, pageSize);
    total = page.total || total;
    tracks.push(...page.tracks);
    if (!page.tracks.length || tracks.length >= total) break;
  }
  const sliced = tracks.slice(0, MAX_IMPORT_TRACKS);
  return {
    playlist: { platform: 'qq', id: 'profile:favorites', name: '我喜欢的音乐', isLiked: true, trackCount: total || sliced.length },
    tracks: sliced,
    totalCount: total || sliced.length,
    truncated: (total || sliced.length) > sliced.length,
  };
}

export async function fetchPersonalPlaylistTracks(
  platform: SourceId,
  listId: string,
  credentialToken: string,
  hintName?: string,
): Promise<PlaylistTracksResult> {
  const cred = readCredential(credentialToken);
  if (cred.platform !== platform) throw new UpstreamError('登录凭证与所选平台不一致');

  if (platform === 'netease') {
    return fetchPublicPlaylistTracks('netease', listId, { cookie: cred.cookie, cap: MAX_IMPORT_TRACKS, hintName });
  }
  if (platform === 'qq') {
    const map = parseCookiePairs(cred.cookie);
    const uin = normalizeQqUin(map.get('uin') || map.get('p_uin') || map.get('musicid') || '');
    if (!uin) throw new UpstreamError('QQ 凭证缺少 uin，请重新登录');
    if (listId === 'profile:favorites') {
      const res = await fetchQqFavoritesAll(uin, cred.cookie);
      if (hintName) res.playlist.name = hintName;
      return res;
    }
    if (listId.startsWith('dir:')) {
      const dirid = listId.slice(4);
      const url = `http://s.plcloud.music.qq.com/fcgi-bin/fcg_musiclist_getinfo.fcg?${queryString({
        uin, dirid, new: 0, dirinfo: 1, miniportal: 1, fromDir2Diss: 1, mobile: 1, from: 0, to: 500, format: 'json', g_tk: 5381,
      })}`;
      const res = rec(await fetchJson(url, { headers: { Referer: 'https://y.qq.com/w/myalbum.html', Cookie: cred.cookie } }));
      const code = num(res.code);
      if (code !== 0 && code !== null && res.code !== '0') throw new UpstreamError('读取 QQ 歌单曲目失败');
      const tracks = arr(res.SongList).map((raw): TrackRef | null => {
        const r = rec(raw);
        return qqTrackOf({
          songmid: r.songmid ?? r.songMid ?? r.mid, songname: r.songname ?? r.songName ?? r.title,
          albummid: r.albummid ?? r.albumMid, albumname: r.albumname, singer: r.singer ?? [{ name: r.singername ?? r.singerName }],
          interval: r.interval ?? r.duration,
        });
      }).filter((t): t is TrackRef => t !== null);
      return {
        playlist: { platform: 'qq', id: listId, name: hintName || str(res.Title) || 'QQ 歌单' },
        tracks: tracks.slice(0, MAX_IMPORT_TRACKS), totalCount: tracks.length, truncated: tracks.length > MAX_IMPORT_TRACKS,
      };
    }
    return fetchPublicPlaylistTracks('qq', listId, { cookie: cred.cookie, cap: MAX_IMPORT_TRACKS, hintName });
  }

  throw new UpstreamError('该平台暂不支持拉取个人歌单曲目');
}

export type { TrackRef };
