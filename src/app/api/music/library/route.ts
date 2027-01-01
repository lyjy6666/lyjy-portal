import { NextRequest, NextResponse } from 'next/server';
import { normalizeLibrary } from '@/features/music/library';
import { ensureMusicLibraryTable, sql } from '@/lib/db';
import { requireProUser } from '@/lib/homeworkAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = { data: unknown; version: number | string };

/**
 * 免费音乐·收藏和歌单的云端那份。登录后才有：只接受验签过的 Authorization: Bearer。
 *   GET  → { library, version }            还没存过的回 { library: null, version: 0 }
 *   PUT  { library, baseVersion } → { library, version }
 *        baseVersion 是上次拿到/写下去时的 version；和服务器上的对不上回 409，
 *        并把服务器上那份一起带回来，前端合并后用新的 version 再写一次。
 */

type EnsureResult = { ok: true; uid: number } | { ok: false; res: NextResponse };

async function ensureUser(request: NextRequest): Promise<EnsureResult> {
  const uid = requireProUser(request);
  if (!uid) return { ok: false, res: NextResponse.json({ error: '请先登录' }, { status: 401 }) };
  try {
    await ensureMusicLibraryTable();
  } catch (err) {
    console.error('ensureMusicLibraryTable failed:', err);
    return { ok: false, res: NextResponse.json({ error: '数据表初始化失败' }, { status: 500 }) };
  }
  return { ok: true, uid };
}

const toLibrary = (row: Row) => normalizeLibrary(row.data);
const toVersion = (row: Row) => Number(row.version) || 1;

export async function GET(request: NextRequest) {
  const ensured = await ensureUser(request);
  if (!ensured.ok) return ensured.res;
  const { uid } = ensured;

  try {
    const rows = (await sql`SELECT data, version FROM music_libraries WHERE user_id = ${uid}`) as unknown as Row[];
    if (!rows.length) return NextResponse.json({ library: null, version: 0 });
    return NextResponse.json({ library: toLibrary(rows[0]), version: toVersion(rows[0]) });
  } catch (err) {
    console.error('读取音乐库失败:', err);
    return NextResponse.json({ error: '读取失败' }, { status: 500 });
  }
}

const BODY_MAX = 2_000_000;

export async function PUT(request: NextRequest) {
  const ensured = await ensureUser(request);
  if (!ensured.ok) return ensured.res;
  const { uid } = ensured;

  let body: { library?: unknown; baseVersion?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }
  const base = Number(body.baseVersion);
  if (!body.library || typeof body.library !== 'object' || Array.isArray(body.library) || !Number.isInteger(base) || base < 0) {
    return NextResponse.json({ error: '参数无效' }, { status: 400 });
  }
  // 客户端送来的一律先洗一遍：坏掉的歌、超长的名字、多出来的字段都不要
  const library = normalizeLibrary(body.library);
  const json = JSON.stringify(library);
  if (json.length > BODY_MAX) {
    return NextResponse.json({ error: '音乐库太大了' }, { status: 413 });
  }

  try {
    // 带着版本号写：期间别的设备写过的话一行都不会更新
    const updated = (await sql`
      UPDATE music_libraries
      SET data = ${json}::jsonb, version = music_libraries.version + 1, updated_at = NOW()
      WHERE user_id = ${uid} AND version = ${base}
      RETURNING version
    `) as unknown as Row[];
    if (updated.length) return NextResponse.json({ library, version: toVersion(updated[0]) });

    if (base === 0) {
      const inserted = (await sql`
        INSERT INTO music_libraries (user_id, data, version)
        VALUES (${uid}, ${json}::jsonb, 1)
        ON CONFLICT (user_id) DO NOTHING
        RETURNING version
      `) as unknown as Row[];
      if (inserted.length) return NextResponse.json({ library, version: 1 });
    }

    // 版本对不上：把服务器上现在这份带回去
    const current = (await sql`SELECT data, version FROM music_libraries WHERE user_id = ${uid}`) as unknown as Row[];
    if (!current.length) return NextResponse.json({ error: '版本冲突', library: null, version: 0 }, { status: 409 });
    return NextResponse.json({ error: '别的设备改过，已合并', library: toLibrary(current[0]), version: toVersion(current[0]) }, { status: 409 });
  } catch (err) {
    console.error('写入音乐库失败:', err);
    return NextResponse.json({ error: '写入失败' }, { status: 500 });
  }
}
