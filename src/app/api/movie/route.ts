import { NextRequest, NextResponse } from 'next/server';
import { collect, NO_STORE } from './collector';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const result = await collect(request);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE });
  }
  return new NextResponse(result.body, {
    headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
