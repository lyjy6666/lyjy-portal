import { NextResponse } from 'next/server';
import { healthCheck } from '@/lib/music';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * 免费音乐·体检。部署后打开一次：每个平台从这台服务器（Netlify，在海外）
 * 能不能搜、能不能拿到播放地址，各用了多久。结果不缓存，每次都现场测。
 */
export async function GET() {
  const result = await healthCheck();
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
