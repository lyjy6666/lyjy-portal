import type { ReactNode } from 'react';
import { isAnniversaryOpen } from '@/data/anniversary';
import { AnniversaryMusic } from '@/components/anniversary/Music';

/** 开没开放按服务器时间逐个请求判断，这一层和三个页面都不预先生成 */
export const dynamic = 'force-dynamic';

/**
 * 纪念日三个页面（星轨、时光机、时间胶囊）共用的一层：背景音乐挂在这里。
 * 它们之间都是无刷新跳转，这一层不会卸载，曲子就不会断；开关在各页顶栏的右上角。
 * 还没开放时（筹备页）不放音乐。
 */
export default function AnniversaryLayout({ children }: { children: ReactNode }) {
  return <AnniversaryMusic opened={isAnniversaryOpen()}>{children}</AnniversaryMusic>;
}
