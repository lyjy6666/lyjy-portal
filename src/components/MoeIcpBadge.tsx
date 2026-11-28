import Link from 'next/link';

/**
 * 萌国 ICP 备案号。
 * 全站统一入口：文案/链接只在这里维护，各页面页脚引用即可。
 * 注意用 ASCII 直引号的标准 <a>；不要用弯引号 “ ”，那会导致属性解析失败。
 */
export const MOE_ICP_URL = 'https://icp.gov.moe/?keyword=20266123';
export const MOE_ICP_TEXT = '萌 ICP 备 20266123 号';

export default function MoeIcpBadge({
  className = '',
  separator = false,
}: {
  className?: string;
  /** 前面加一个竖线分隔符（用于已有 © 行的页脚） */
  separator?: boolean;
}) {
  return (
    <span className={className}>
      {separator ? <span className="mx-2 opacity-40">|</span> : null}
      <Link
        href={MOE_ICP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:underline"
        title="萌国 ICP 备案查询"
      >
        {MOE_ICP_TEXT}
      </Link>
    </span>
  );
}
