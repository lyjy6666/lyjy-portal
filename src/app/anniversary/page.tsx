import type { Metadata } from 'next';
import AnniversaryStory from '@/components/anniversary/Story';
import Preparation from '@/components/anniversary/Preparation';
import { ARCHIVE, ANNIVERSARY_DAY, isAnniversaryOpen } from '@/data/anniversary';
import { formatDate } from '@/data/anniversaryDates';

/** 开没开放按服务器时间逐个请求判断，这一页不预先生成 */
export const dynamic = 'force-dynamic';

/** 关闭时连标题一起换，避免占位页露出「星轨 / 时光机」的字样 */
export function generateMetadata(): Metadata {
  if (!isAnniversaryOpen()) {
    return {
      title: '500 · 纪念日筹备中',
      description: `此处正在筹备 500 天纪念日，${formatDate(ANNIVERSARY_DAY)} 见。`,
    };
  }
  return {
    title: '500 · 星轨',
    description: `把 500 天画成一条线：${ARCHIVE.snapshots} 个存档、${ARCHIVE.lines} 条产品线、1 次合并、${ARCHIVE.services} 个入口。全部来自真实存档。`,
  };
}

export default function AnniversaryRoute() {
  return isAnniversaryOpen() ? <AnniversaryStory /> : <Preparation />;
}
