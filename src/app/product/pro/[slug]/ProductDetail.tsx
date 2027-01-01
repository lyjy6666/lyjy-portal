'use client';

import { useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  HardDrive,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import type { Product } from '@/data/products';
import AppPreview from '../../[slug]/AppPreview';
import MarkAlertSeen from '@/components/product/MarkAlertSeen';
import {
  PREVIEW_COPY,
  categoryName,
  formatBytes,
  productAccent,
  productIcon,
  productStatus,
} from '../product-meta';
import styles from '../product-pro.module.css';

type Variant = {
  label: string;
  downloadUrl: string;
  fileName?: string;
  bytes?: number;
  format?: string;
  sha256?: string;
};

function DownloadButton({ variant, primary = false }: { variant: Variant; primary?: boolean }) {
  const external = /^https?:/i.test(variant.downloadUrl);
  return (
    <a
      href={variant.downloadUrl}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      download={external ? undefined : variant.fileName || ''}
      className={`${styles.downloadButton} ${primary ? styles.downloadPrimary : ''}`}
    >
      {external ? <ExternalLink size={17} aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
      <span>
        <b>{variant.label}</b>
        <small>{[variant.format, formatBytes(variant.bytes)].filter(Boolean).join(' · ') || '获取安装包'}</small>
      </span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  );
}

function HashValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={styles.hashValue}>
      <code>{value}</code>
      <button type="button" onClick={copy} aria-label="复制 SHA-256 校验值">
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? '已复制' : '复制'}
      </button>
    </div>
  );
}

export default function ProductDetail({ product, related }: { product: Product; related: Product[] }) {
  const Icon = productIcon(product);
  const accent = productAccent(product);
  const status = productStatus(product);
  const previewCopy = product.preview ? PREVIEW_COPY[product.preview] : null;
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const variants: Variant[] = product.variants?.length
    ? product.variants
    : [{
        label: product.downloadLabel,
        downloadUrl: product.downloadUrl,
        fileName: product.fileName,
        bytes: product.bytes,
        format: product.format,
        sha256: product.sha256,
      }];
  const meta = [product.platform, product.size, product.format, product.version].filter(Boolean) as string[];
  const previewVars = {
    '--pt-line': 'rgba(148,163,184,.18)',
    '--pt-accent': accent.main,
    '--pt-accent-ink': '#08111f',
    '--pt-ink': '#e8eefb',
    '--pt-ink-dim': '#9aa8c0',
    '--pt-ink-faint': '#64748b',
  } as CSSProperties;

  return (
    <div
      className={styles.page}
      style={{ '--accent': accent.main, '--accent-soft': accent.soft, '--accent-ink': accent.ink } as CSSProperties}
    >
      {product.slug === 'windows-toolbox' ? <MarkAlertSeen id="windows-toolbox" /> : null}

      <header className={styles.topbar}>
        <Link href="/product/pro" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true"><Icon size={17} /></span>
          <span>LYJY <b>PRODUCTS</b></span>
        </Link>
        <nav className={styles.topnav} aria-label="产品下载导航">
          <Link href="/product/pro">全部产品</Link>
          <Link href="/">返回导航</Link>
        </nav>
      </header>

      <main className={styles.detailMain}>
        <div className={styles.breadcrumb}>
          <Link href="/product/pro">产品下载</Link>
          <span>/</span>
          <span>{categoryName(product)}</span>
          <span>/</span>
          <b>{product.name}</b>
        </div>

        {product.slug === 'windows-toolbox' ? (
          <div className={styles.securityBanner}>
            <TriangleAlert size={18} aria-hidden="true" />
            <p><b>安全更新提醒</b>：旧版本存在严重漏洞，请使用当前版本 {product.version}，旧版请勿继续使用。</p>
          </div>
        ) : null}

        <section className={styles.detailHero}>
          <div className={styles.detailIntro}>
            <div className={styles.detailIcon} aria-hidden="true"><Icon size={34} strokeWidth={1.7} /></div>
            <div className={styles.detailHeading}>
              <div className={styles.detailKicker}>
                <span>{categoryName(product)}</span>
                <span className={styles.status} data-tone={status.tone}><i aria-hidden="true" />{status.label}</span>
              </div>
              <h1>{product.name}</h1>
              <p>{product.tagline}</p>
            </div>
            <div className={styles.metaChips}>
              {meta.map((item) => <span key={item}>{item}</span>)}
            </div>
            <div className={styles.introFeatures}>
              {product.features.slice(0, 3).map((feature) => (
                <div key={feature.title}>
                  <span><Check size={14} aria-hidden="true" /></span>
                  <div><b>{feature.title}</b><p>{feature.text}</p></div>
                </div>
              ))}
            </div>
          </div>

          <aside className={styles.downloadPanel} id="download">
            <div className={styles.downloadPanelHead}>
              <div>
                <p className={styles.eyebrow}>DOWNLOAD</p>
                <h2>{product.offline ? '项目状态' : '获取安装包'}</h2>
              </div>
              <span className={styles.downloadIcon} aria-hidden="true"><Download size={20} /></span>
            </div>

            {product.offline ? (
              <div className={styles.offlineBox}>
                <h3>该项目已下线</h3>
                <p>{product.offlineNote ?? '不再提供下载，建议使用网页版替代产品。'}</p>
                <Link href="/toolbox/pro">前往网页版工具箱 <ArrowRight size={15} /></Link>
              </div>
            ) : (
              <>
                <div className={styles.downloadList}>
                  {variants.map((variant, index) => (
                    <DownloadButton key={`${variant.label}:${variant.downloadUrl}`} variant={variant} primary={index === 0} />
                  ))}
                </div>
                <p className={styles.downloadHint}>
                  {variants.every((variant) => variant.downloadUrl.startsWith('/downloads/'))
                    ? '站内直链下载，文件校验值见下方。'
                    : '部分版本将跳转至外部网盘获取。'}
                </p>
              </>
            )}

            <dl className={styles.downloadFacts}>
              {product.requirement ? <div><dt>运行环境</dt><dd>{product.requirement}</dd></div> : null}
              {product.updatedAt ? <div><dt>最近更新</dt><dd>{product.updatedAt}</dd></div> : null}
              {product.sha256 ? <div><dt>文件校验</dt><dd><a href="#file-info">查看 SHA-256</a></dd></div> : null}
            </dl>

            <div className={styles.safeNote}>
              <ShieldCheck size={17} aria-hidden="true" />
              <p>下载后建议先核对 SHA-256，再运行程序。未签名软件可能被 SmartScreen 提示。</p>
            </div>
          </aside>
        </section>

        <div className={styles.detailLayout}>
          <div className={styles.detailContent}>
            {product.preview && previewCopy ? (
              <section className={styles.contentSection}>
                <div className={styles.sectionHead}>
                  <div><p className={styles.eyebrow}>PREVIEW</p><h2>界面预览</h2></div>
                  <span>示意图</span>
                </div>
                <div className={styles.previewFrame} style={previewVars}>
                  <AppPreview kind={product.preview} />
                </div>
                <div className={styles.previewCopy}>
                  <h3>{previewCopy.title}</h3>
                  <p>{previewCopy.desc}</p>
                  <ul>{previewCopy.points.map((point) => <li key={point}><Check size={14} aria-hidden="true" />{point}</li>)}</ul>
                </div>
              </section>
            ) : null}

            <section className={styles.contentSection}>
              <div className={styles.sectionHead}>
                <div><p className={styles.eyebrow}>ABOUT</p><h2>产品简介</h2></div>
              </div>
              <p className={styles.aboutText}>{product.desc}</p>
            </section>

            <section className={styles.contentSection}>
              <div className={styles.sectionHead}>
                <div><p className={styles.eyebrow}>FEATURES</p><h2>功能特性</h2></div>
                <span>{product.features.length} 项</span>
              </div>
              <div className={styles.featureGrid}>
                {product.features.map((feature, index) => (
                  <article key={feature.title} className={styles.featureCard}>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <h3>{feature.title}</h3>
                    <p>{feature.text}</p>
                  </article>
                ))}
              </div>
            </section>

            {product.steps?.length ? (
              <section className={styles.contentSection}>
                <div className={styles.sectionHead}>
                  <div><p className={styles.eyebrow}>GET STARTED</p><h2>安装与使用</h2></div>
                  <span>{product.steps.length} 步</span>
                </div>
                <ol className={styles.steps}>
                  {product.steps.map((step, index) => (
                    <li key={step}>
                      <span>{index + 1}</span>
                      <p>{step}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}

            {(product.sha256 || product.bytes || product.fileName || product.variants?.length) ? (
              <section className={styles.contentSection} id="file-info">
                <div className={styles.sectionHead}>
                  <div><p className={styles.eyebrow}>VERIFICATION</p><h2>文件校验</h2></div>
                  <FileCheck2 size={19} aria-hidden="true" />
                </div>
                <div className={styles.fileList}>
                  {(product.variants?.length ? product.variants : [product]).map((item) => {
                    const file = item as Variant;
                    return (
                      <article key={file.label ?? product.name} className={styles.fileCard}>
                        <h3>{file.label ?? product.name}</h3>
                        <dl>
                          {file.fileName ? <div><dt>文件名</dt><dd>{file.fileName}</dd></div> : null}
                          {file.bytes ? <div><dt>大小</dt><dd>{formatBytes(file.bytes)} <small>（{file.bytes.toLocaleString('en-US')} 字节）</small></dd></div> : null}
                          {file.sha256 ? <div><dt>SHA-256</dt><dd><HashValue value={file.sha256} /></dd></div> : null}
                        </dl>
                      </article>
                    );
                  })}
                </div>
                <p className={styles.commandHint}>Windows 可使用 <code>certutil -hashfile 文件名 SHA256</code> 核对。</p>
              </section>
            ) : null}

            {product.faq?.length ? (
              <section className={styles.contentSection}>
                <div className={styles.sectionHead}>
                  <div><p className={styles.eyebrow}>FAQ</p><h2>常见问题</h2></div>
                </div>
                <div className={styles.faqList}>
                  {product.faq.map((item, index) => {
                    const open = openFaq === index;
                    return (
                      <article key={item.q} className={styles.faqItem} data-open={open}>
                        <button type="button" onClick={() => setOpenFaq(open ? null : index)} aria-expanded={open}>
                          <span>{item.q}</span>
                          <ChevronDown size={17} aria-hidden="true" />
                        </button>
                        {open ? <p>{item.a}</p> : null}
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>

          <aside className={styles.detailSidebar}>
            <section className={styles.sideCard}>
              <p className={styles.eyebrow}>PRODUCT INFO</p>
              <h3>产品信息</h3>
              <dl>
                <div><dt><Monitor size={14} />平台</dt><dd>{product.platform ?? 'Windows'}</dd></div>
                <div><dt><HardDrive size={14} />大小</dt><dd>{product.size}</dd></div>
                <div><dt><CalendarDays size={14} />更新</dt><dd>{product.updatedAt ?? '—'}</dd></div>
                <div><dt><Sparkles size={14} />版本</dt><dd>{product.version ?? '最新版'}</dd></div>
              </dl>
            </section>

            <section className={styles.sideCard}>
              <p className={styles.eyebrow}>COMPATIBILITY</p>
              <h3>安装前确认</h3>
              <ul className={styles.checkList}>
                <li><Check size={14} />{product.requirement ?? '确认系统版本符合要求'}</li>
                <li><Check size={14} />下载后核对文件校验值</li>
                <li><Check size={14} />未签名程序可能触发安全提示</li>
              </ul>
              {product.platform?.includes('Windows') ? (
                <p className={styles.mobileTip}><Smartphone size={15} />手机可浏览详情，建议在电脑端下载使用。</p>
              ) : null}
            </section>

            <Link href={`/product/${product.slug}`} className={styles.oldVersionLink}>
              <ArrowLeft size={15} /> 查看原版产品页
            </Link>
          </aside>
        </div>

        {related.length ? (
          <section className={styles.related}>
            <div className={styles.sectionHead}>
              <div><p className={styles.eyebrow}>MORE TOOLS</p><h2>你可能还需要</h2></div>
              <Link href="/product/pro">查看全部 <ArrowRight size={15} /></Link>
            </div>
            <div className={styles.relatedGrid}>
              {related.map((item) => {
                const RelatedIcon = productIcon(item);
                const relatedAccent = productAccent(item);
                return (
                  <Link key={item.slug} href={`/product/pro/${item.slug}`} style={{ '--accent': relatedAccent.main, '--accent-soft': relatedAccent.soft } as CSSProperties}>
                    <span><RelatedIcon size={20} /></span>
                    <div><b>{item.name}</b><small>{item.tagline}</small></div>
                    <ArrowUpRight size={16} />
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}
      </main>

      <footer className={styles.footer}>
        <div>
          <span className={styles.footerBrand}>LYJY PRODUCTS</span>
          <p>原产品页面仍保留在 /product/[slug]，新版仅通过 /product/pro 提供。</p>
        </div>
        <Link href="/product/pro">返回产品库 <ArrowUpRight size={15} /></Link>
      </footer>
    </div>
  );
}
