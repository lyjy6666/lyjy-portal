import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

/**
 * 统一登录页、个人主页和免费音乐共用的窗口标题栏：左边是站标和名字，右边可以放一点东西和一个返回。
 * end 是右边「返回」前面的一小块位置（比如音乐页的皮肤切换），不放就没有。
 */
export default function AccountBar({ title, back, end }: {
  title: string;
  back?: { href: string; label: string };
  end?: ReactNode;
}) {
  return (
    <header className="cl-acc-bar">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="cl-acc-mark" src="/brand/lyjy-icon.svg" alt="" width={22} height={22} draggable={false} />
      <span className="cl-acc-bar-title">{title}</span>
      {back || end ? (
        <div className="cl-acc-bar-end">
          {end}
          {back ? (
            <Link href={back.href} className="cl-acc-btn cl-acc-btn--sm">
              <ArrowLeft size={14} /> {back.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

/** 桌面上的三团天光（天空蓝、暖杏、薄荷）：各自慢慢漂，是纯装饰 */
export function AccountGlows() {
  return (
    <>
      <span className="cl-acc-glow cl-acc-glow--sky" aria-hidden="true" />
      <span className="cl-acc-glow cl-acc-glow--sun" aria-hidden="true" />
      <span className="cl-acc-glow cl-acc-glow--mint" aria-hidden="true" />
    </>
  );
}
