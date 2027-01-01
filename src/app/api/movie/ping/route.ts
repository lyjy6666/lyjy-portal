import { NextRequest, NextResponse } from 'next/server';
import { collect, NO_STORE } from '../collector';

export const dynamic = 'force-dynamic';

// 测量服务器实际拉取分类列表的耗时。失败时仍保留页面约定的测速结果格式。
export async function GET(request: NextRequest) {
  const started = Date.now();
  const result = await collect(request, true);
  const ms = Date.now() - started;
  return NextResponse.json(
    result.ok
      ? { ok: true, ms, status: result.status }
      : { ok: false, ms, status: result.probeStatus, error: result.error },
    { headers: NO_STORE },
  );
}
