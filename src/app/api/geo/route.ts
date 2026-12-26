import { NextRequest, NextResponse } from 'next/server';

/**
 * 服务端 IP 定位：前端调此同源接口，由服务端请求 ip-api.com，
 * 避免浏览器 https 页面直连 http 的混合内容 / CORS 问题。
 */
export async function GET(request: NextRequest) {
  try {
    const forwarded = request.headers.get('x-forwarded-for');
    const ip = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || '';

    // 本地 / 内网地址没有真实地理位置，直接标记为不可用，让前端回退默认城市
    if (!ip || ip === '::1' || ip === '127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
      return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,city,regionName,lat,lon`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    const data = await res.json();

    if (data.status !== 'success' || typeof data.lat !== 'number') {
      return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'no-store' } });
    }

    return NextResponse.json(
      {
        available: true,
        lat: data.lat,
        lon: data.lon,
        city: data.city,
        region: data.regionName,
        place: data.city || data.region || '当前位置',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
