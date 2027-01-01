import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { pickBest } from '@/lib/music/aiPick';
import { cleanKeyword } from '@/lib/music/params';

export const runtime = 'nodejs';

/**
 * 免费音乐·AI 从搜索结果里挑出用户真正想找的那首（Agnes）。
 *   ?keyword=晴天
 * 永远回 200：挑不出来就 best 是空数组，页面当作没有这一块。失败原因不打到接口上，免得把模型那边的细节露出去。
 */

/** 每个 IP 一分钟最多问几次。函数实例各记各的，只能算尽力而为 */
const WINDOW_MS = 60_000;
const PER_IP = 30;
const hits = new Map<string, number[]>();

function overLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= PER_IP) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    // 表太大了就把这一分钟的清掉
    for (const [key, times] of hits) if (!times.some((time) => now - time < WINDOW_MS)) hits.delete(key);
  }
  return false;
}

function clientKey(request: NextRequest): string {
  const raw = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'local';
  // 只留哈希：记它是为了限次数，不需要知道是谁
  return createHash('sha256').update(raw).digest('base64url');
}

export async function GET(request: NextRequest) {
  const keyword = cleanKeyword(request.nextUrl.searchParams.get('keyword'));
  if (!keyword) {
    return NextResponse.json({ best: [] }, { status: 400 });
  }
  if (overLimit(clientKey(request))) {
    return NextResponse.json({ best: [], limited: true });
  }

  try {
    const pick = await pickBest(keyword);
    return NextResponse.json({ best: pick.best, why: pick.why, model: pick.model });
  } catch {
    return NextResponse.json({ best: [] });
  }
}
