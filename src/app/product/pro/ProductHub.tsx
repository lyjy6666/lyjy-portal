'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { Product } from '@/data/products';
import {
  PRODUCT_CATEGORIES,
  categoryOf,
  formatBytes,
  productAccent,
  productIcon,
  productStatus,
  type ProductCategoryId,
} from './product-meta';
import styles from './product-pro.module.css';

function ProductCard({ product, index }: { product: Product; index: number }) {
  const Icon = productIcon(product);
  const accent = productAccent(product);
  const status = productStatus(product);
  const size = formatBytes(product.bytes) ?? product.size;

  return (
    <Link
      href={`/product/pro/${product.slug}`}
      className={styles.productCard}
      style={{
        '--accent': accent.main,
        '--accent-soft': accent.soft,
        '--accent-ink': accent.ink,
        '--card-index': index,
      } as CSSProperties}
    >
      <div className={styles.cardTop}>
        <span className={styles.productIcon} aria-hidden="true">
          <Icon size={25} strokeWidth={1.8} />
        </span>
        <span className={styles.status} data-tone={status.tone}>
          <i aria-hidden="true" />
          {status.label}
        </span>
      </div>

      <div className={styles.cardBody}>
        <p className={styles.cardCategory}>{product.platform?.includes('Android') ? 'Windows / Android' : product.platform ?? 'Windows'}</p>
        <h2 className={styles.cardTitle}>{product.name}</h2>
        <p className={styles.cardTagline}>{product.tagline}</p>

        <div className={styles.cardMeta}>
          <span>{product.version ?? '最新版'}</span>
          <span>{size}</span>
          {product.variants?.length ? <span>{product.variants.length} 个版本</span> : null}
        </div>
      </div>

      <div className={styles.cardFeatures}>
        {product.features.slice(0, 2).map((feature) => (
          <span key={feature.title}>
            <ShieldCheck size={13} aria-hidden="true" />
            {feature.title}
          </span>
        ))}
      </div>

      <div className={styles.cardFoot}>
        <span>查看产品详情</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </div>
    </Link>
  );
}

export default function ProductHub({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProductCategoryId>('all');

  const counts = useMemo(() => {
    const result = Object.fromEntries(PRODUCT_CATEGORIES.map((item) => [item.id, 0])) as Record<ProductCategoryId, number>;
    for (const product of products) {
      result.all += 1;
      result[categoryOf(product)] += 1;
    }
    return result;
  }, [products]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return products.filter((product) => {
      if (category !== 'all' && categoryOf(product) !== category) return false;
      if (!keyword) return true;
      return [product.name, product.tagline, product.desc, product.platform, product.version]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(keyword);
    });
  }, [products, query, category]);

  const liveCount = products.filter((product) => !product.offline).length;

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true"><Box size={17} /></span>
          <span>LYJY <b>PRODUCTS</b></span>
        </Link>
        <nav className={styles.topnav} aria-label="产品下载导航">
          <Link href="/">返回导航</Link>
          <Link href="/product/qianglilock">旧版产品页</Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroContent}>
            <p className={styles.eyebrow}><Sparkles size={13} aria-hidden="true" /> LYJY 产品下载 · PRO</p>
            <h1>把好工具，<br /><span>装进你的日常。</span></h1>
            <p className={styles.heroDesc}>
              从课堂到桌面，从专注到自动化。这里收录 LYJY 自研的实用工具，每一款都写清楚用途、版本与下载校验。
            </p>
            <div className={styles.heroStats}>
              <div><strong>{products.length}</strong><span>款产品</span></div>
              <div><strong>{PRODUCT_CATEGORIES.length - 1}</strong><span>个分类</span></div>
              <div><strong>{liveCount}</strong><span>款可下载</span></div>
            </div>
          </div>
          <div className={styles.heroPanel} aria-hidden="true">
            <div className={styles.heroPanelTop}>
              <span className={styles.windowDots}><i /><i /><i /></span>
              <span>LYJY Product Library</span>
            </div>
            <div className={styles.heroPanelBody}>
              {products.slice(0, 4).map((product) => {
                const Icon = productIcon(product);
                const accent = productAccent(product);
                return (
                  <div key={product.slug} className={styles.heroPanelRow} style={{ '--accent': accent.main } as CSSProperties}>
                    <span><Icon size={16} /></span>
                    <div><b>{product.name}</b><small>{product.version ?? '最新版'}</small></div>
                    <ArrowRight size={14} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.catalog} aria-label="产品列表">
          <div className={styles.catalogHead}>
            <div>
              <p className={styles.eyebrow}>PRODUCT LIBRARY</p>
              <h2>找到适合你的那一款</h2>
            </div>
            <label className={styles.search}>
              <Search size={17} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索产品、功能或平台"
                aria-label="搜索产品"
              />
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label="清空搜索">
                  <X size={15} />
                </button>
              ) : null}
            </label>
          </div>

          <div className={styles.filters} role="tablist" aria-label="产品分类">
            {PRODUCT_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={category === item.id}
                data-active={category === item.id}
                onClick={() => setCategory(item.id)}
                className={styles.filter}
              >
                <span>{item.name}</span>
                <small>{counts[item.id]}</small>
              </button>
            ))}
          </div>

          {filtered.length ? (
            <div className={styles.grid}>
              {filtered.map((product, index) => (
                <ProductCard key={product.slug} product={product} index={index} />
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <Search size={28} aria-hidden="true" />
              <h3>没有找到匹配的产品</h3>
              <p>换个关键词，或者查看全部产品。</p>
              <button type="button" onClick={() => { setQuery(''); setCategory('all'); }}>重置筛选</button>
            </div>
          )}
        </section>
      </main>

      <footer className={styles.footer}>
        <div>
          <span className={styles.footerBrand}>LYJY PRODUCTS</span>
          <p>原产品页面仍保留在 /product/[slug]，新版仅通过 /product/pro 提供。</p>
        </div>
        <Link href="/">返回 LYJY 导航首页 <ArrowUpRight size={15} /></Link>
      </footer>
    </div>
  );
}
