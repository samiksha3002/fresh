import { regionalAlternates } from "@lib/util/regional-alternates"
import { getRegionalCountries } from "@lib/data/regional-indexing"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { listBlogPosts } from "@lib/data/blog"
import { BLOG_PAGE_SIZE, blogPageNumber } from "@lib/util/blog"
import ArticleCard from "@modules/blog/components/article-card"
import BlogShopNote from "@modules/blog/components/shop-note"

type Props = { params: Promise<{ countryCode: string }>; searchParams: Promise<{ page?: string | string[] }> }

async function articles(rawPage?: string | string[]) {
  const page = blogPageNumber(rawPage)
  if (page === null) notFound()
  const data = await listBlogPosts((page - 1) * BLOG_PAGE_SIZE)
  if (page > 1 && !data.blog_posts.length) notFound()
  return { ...data, page }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { countryCode } = await params
  const { page } = await articles((await searchParams).page)
  const alternates = regionalAlternates({ countryCode, segments: ["blog"], searchParams: page > 1 ? { page: String(page) } : {} }, await getRegionalCountries())
  const url = alternates.canonical
  const title = `The Kovea Edit${page > 1 ? ` — Page ${page}` : ""} | Skincare Journal | Kovea Touch`
  const description = "Thoughtful skincare stories, everyday rituals and a closer look at the ingredients in your routine. Explore the Kovea Touch journal."
  return { title, description, alternates,
    openGraph: { type: "website", siteName: "Kovea Touch", title, description, url },
    twitter: { card: "summary", title, description },
  }
}

export default async function BlogPage({ params, searchParams }: Props) {
  const { countryCode } = await params
  const { blog_posts: posts, count, page } = await articles((await searchParams).page)
  const featured = page === 1 ? posts[0] : undefined
  const rest = featured ? posts.slice(1) : posts
  return <div className="pb-16 sm:pb-24">
    <header className="border-b border-[var(--kt-border)]">
      <div className="content-container py-14 sm:py-20 lg:py-24">
        <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[var(--kt-accent)]">The Kovea Edit</p>
        <div className="mt-7 grid items-end gap-6 lg:grid-cols-[1.3fr_0.7fr] lg:gap-16">
          <h1 className="max-w-3xl text-[42px] font-normal leading-[1.08] tracking-[-0.05em] sm:text-6xl lg:text-[76px]">A little knowledge.<br /><span className="text-[var(--kt-secondary)]">A more thoughtful ritual.</span></h1>
          <p className="max-w-md text-sm leading-7 text-[var(--kt-secondary)]">Skincare stories, considered ingredients and everyday moments of care. A journal for getting to know your skin.</p>
        </div>
      </div>
    </header>
    <div className="content-container pt-10 sm:pt-14">
      {featured && <ArticleCard post={featured} countryCode={countryCode} featured />}
      {!posts.length && <section className="border border-[var(--kt-border)] bg-white px-6 py-20 text-center"><p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kt-accent)]">Good things take care</p><h2 className="mt-5 text-3xl tracking-[-0.03em]">Our journal is taking shape.</h2><p className="mt-4 text-sm leading-7 text-[var(--kt-secondary)]">Thoughtful stories are on their way. In the meantime, discover your next daily essential.</p></section>}
      {!!rest.length && <section className={featured ? "mt-14 sm:mt-20" : ""} aria-labelledby="latest-stories">
        <div className="mb-8 flex items-baseline justify-between border-b border-[var(--kt-border)] pb-5"><h2 id="latest-stories" className="text-2xl tracking-[-0.03em]">{page > 1 ? `Journal — page ${page}` : "More from the journal"}</h2><span className="text-xs text-[var(--kt-secondary)]">{count} {count === 1 ? "story" : "stories"}</span></div>
        <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{rest.map((post) => <ArticleCard key={post.id} post={post} countryCode={countryCode} />)}</div>
      </section>}
      {count > BLOG_PAGE_SIZE && <nav aria-label="Journal pagination" className="mt-14 flex items-center justify-between border-t border-[var(--kt-border)] pt-7 text-xs uppercase tracking-[0.12em]">
        {page > 1 ? <Link rel="prev" href={`/${countryCode}/blog${page === 2 ? "" : `?page=${page - 1}`}`}>← Newer stories</Link> : <span />}
        <span>Page {page} of {Math.ceil(count / BLOG_PAGE_SIZE)}</span>
        {page * BLOG_PAGE_SIZE < count ? <Link rel="next" href={`/${countryCode}/blog?page=${page + 1}`}>Older stories →</Link> : <span />}
      </nav>}
      <BlogShopNote countryCode={countryCode} />
    </div>
  </div>
}
