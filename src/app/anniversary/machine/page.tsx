import { Suspense } from 'react';
import type { Metadata } from 'next';
import TimeMachine from '@/components/anniversary/TimeMachine';
import Preparation from '@/components/anniversary/Preparation';
import { isAnniversaryOpen } from '@/data/anniversary';

/** 开没开放按服务器时间逐个请求判断，这一页不预先生成 */
export const dynamic = 'force-dynamic';

/** 关闭时连标题一起换，避免占位页露出「星轨 / 时光机」的字样 */
export function generateMetadata(): Metadata {
  if (!isAnniversaryOpen()) {
    return {
      title: '500 · 纪念日筹备中',
      description: '此处正在筹备 500 天纪念日，2026.12.18 见。',
    };
  }
  return {
    title: '500 · 时光机',
    description: '13 个还能启动的旧存档，加上 V3.0 到 V8.0 的七个线上版本。点一个日期，直接走进那一天。',
  };
}

export default function TimeMachineRoute() {
  if (!isAnniversaryOpen()) return <Preparation />;
  // 地址里的 ?v= 要在浏览器里读，外面包一层以便静态预渲染
  return (
    <Suspense fallback={null}>
      <TimeMachine />
    </Suspense>
  );
}
