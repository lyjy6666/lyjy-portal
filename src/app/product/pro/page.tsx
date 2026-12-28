import type { Metadata } from 'next';
import { PRODUCTS } from '@/data/products';
import { productFontVars } from '../fonts';
import ProductHub from './ProductHub';

export const metadata: Metadata = {
  title: '产品下载 · PRO',
  description: 'LYJY 自研产品下载中心：强力锁、Windows Toolbox、校园助手、试卷批注、自动签到与 AI 聊天。',
};

export default function ProductProPage() {
  return (
    <div className={productFontVars}>
      <ProductHub products={PRODUCTS} />
    </div>
  );
}
