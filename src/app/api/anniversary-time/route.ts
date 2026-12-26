// 筹备页的倒计时以服务器的时间为准：访客改自己设备的时间，不会让倒计时变样
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({ now: Date.now() });
}
