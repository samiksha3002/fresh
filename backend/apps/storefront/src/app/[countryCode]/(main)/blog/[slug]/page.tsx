import { breadcrumbs } from "@lib/util/structured-data"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { retrieveBlogPost } from "@lib/data/blog"
import { blogDate, readingMinutes, safeJsonLd } from "@lib/util/blog"
import { blogArticleMetadata, blogPosting } from "@lib/util/blog-seo"
import { renderBlogMarkdown } from "@lib/util/blog-markdown"
import BlogCover from "@modules/blog/components/cover"
import BlogShopNote from "@modules/blog/components/shop-note"
import RelatedProducts from "@modules/blog/components/related-products"

type Props = { params: Promise<{ countryCode: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { countryCode, slug } = await params
  const post = await retrieveBlogPost(slug)
  if (!post) notFound()
  return blogArticleMetadata(post, countryCode, await getRegionalCountries())
}

export default async function BlogArticlePage({ params }: Props) {
  const { countryCode, slug } = await params
  const post = await retrieveBlogPost(slug)
  if (!post) notFound()
  const { html, productHandles } = renderBlogMarkdown(post.content, countryCode)
  return <article className="pb-16 sm:pb-24">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(blogPosting(post, countryCode)) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbs(countryCode, [{ name: "The Kovea Edit", segments: ["blog"] }, { name: post.title, segments: ["blog", post.slug] }])) }} />
    <header className="content-container pt-9 sm:pt-12">
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--kt-secondary)]"><Link href={`/${countryCode}/blog`} className="hover:text-[var(--kt-primary)]">The Kovea Edit</Link><span aria-hidden="true" className="mx-3">/</span><span>Story</span></nav>
      <div className="mx-auto max-w-4xl py-12 text-center sm:py-16">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[var(--kt-accent)]">{post.category || "Skin & ritual"}</p>
        <h1 className="mt-6 break-words text-[38px] font-normal leading-[1.12] tracking-[-0.045em] sm:text-[54px] lg:text-[66px]">{post.title}</h1>
        {post.excerpt && <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[var(--kt-secondary)]">{post.excerpt}</p>}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[var(--kt-secondary)]"><span>By {post.author}</span><span aria-hidden="true">·</span><time dateTime={post.published_at}>{blogDate(post.published_at)}</time><span aria-hidden="true">·</span><span>{readingMinutes(post.content)} min read</span></div>
      </div>
      <div className="aspect-[4/3] overflow-hidden sm:aspect-[16/8]"><BlogCover key={post.cover_image_url} src={post.cover_image_url} alt={post.cover_image_alt || post.title} priority sizes="(max-width: 1279px) 100vw, 1200px" /></div>
    </header>
    <div className="content-container">
      <div className="mx-auto max-w-[760px] pt-12 sm:pt-16">
        <div className="blog-prose" dangerouslySetInnerHTML={{ __html: html }} />
        {!!post.tags.length && <ul aria-label="Article topics" className="mt-10 flex flex-wrap gap-2 border-t border-[var(--kt-border)] pt-7">{post.tags.map((tag, index) => <li key={`${tag}-${index}`} className="rounded-full border border-[var(--kt-border-strong)] px-4 py-2 text-[10px] uppercase tracking-[0.12em] text-[var(--kt-secondary)]">{tag}</li>)}</ul>}
        <Link href={`/${countryCode}/blog`} className="mt-8 inline-block border-b border-[var(--kt-border-strong)] pb-2 text-[10px] uppercase tracking-[0.18em]">← Back to the journal</Link>
      </div>
      <Suspense fallback={<p role="status" className="mt-12 text-sm text-[var(--kt-secondary)]">Finding the products in this story…</p>}><RelatedProducts handles={productHandles} countryCode={countryCode} /></Suspense>
      <BlogShopNote countryCode={countryCode} />
    </div>
  </article>
}
