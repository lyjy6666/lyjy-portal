import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PRODUCTS, getProduct } from '@/data/products';
import { productFontVars } from '../../fonts';
import ProductDetail from './ProductDetail';
import { categoryOf } from '../product-meta';

export function generateStaticParams() {
  return PRODUCTS.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return {};
  return {
    title: `${product.name} · 产品下载 PRO`,
    description: product.tagline,
  };
}

export default async function ProductProDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) notFound();

  const related = PRODUCTS
    .filter((item) => item.slug !== product.slug)
    .sort((a, b) => Number(categoryOf(b) === categoryOf(product)) - Number(categoryOf(a) === categoryOf(product)))
    .slice(0, 3);

  return (
    <div className={productFontVars}>
      <ProductDetail product={product} related={related} />
    </div>
  );
}
