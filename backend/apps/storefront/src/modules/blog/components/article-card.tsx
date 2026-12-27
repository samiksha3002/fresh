import Link from "next/link"
import { blogDate, readingMinutes } from "@lib/util/blog"
import type { BlogPost } from "@lib/util/blog"
import BlogCover from "./cover"

export default function ArticleCard({ post, countryCode, featured = false }: { post: BlogPost; countryCode: string; featured?: boolean }) {
  return <article className={featured ? "group grid overflow-hidden border border-[var(--kt-border)] bg-white md:grid-cols-[1.2fr_1fr]" : "group flex h-full flex-col"}>
    <Link href={`/${countryCode}/blog/${post.slug}`} aria-label={`Read ${post.title}`} className={`block overflow-hidden ${featured ? "aspect-[4/3] md:aspect-auto md:min-h-[420px]" : "aspect-[4/3]"}`}>
      <BlogCover key={post.cover_image_url} src={post.cover_image_url} alt={post.cover_image_alt || post.title} priority={featured} sizes={featured ? "(max-width: 767px) 100vw, 760px" : undefined} />
    </Link>
    <div className={featured ? "flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-14" : "flex flex-1 flex-col pt-6"}>
      <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--kt-accent)]">{post.category || "Skin & ritual"}</p>
      <h2 className={`mt-4 font-normal leading-[1.2] tracking-[-0.035em] ${featured ? "text-3xl lg:text-[42px]" : "text-2xl"}`}><Link href={`/${countryCode}/blog/${post.slug}`} className="hover:text-[var(--kt-accent)]">{post.title}</Link></h2>
      {post.excerpt && <p className="mt-4 text-sm leading-7 text-[var(--kt-secondary)]">{post.excerpt}</p>}
      <div className="mt-6 flex flex-wrap gap-x-3 gap-y-2 text-xs text-[var(--kt-secondary)]"><span>{post.author}</span><span aria-hidden="true">·</span><time dateTime={post.published_at}>{blogDate(post.published_at)}</time><span aria-hidden="true">·</span><span>{readingMinutes(post.content)} min read</span></div>
      <Link href={`/${countryCode}/blog/${post.slug}`} className="mt-7 inline-flex w-fit items-center gap-4 border-b border-[var(--kt-border-strong)] pb-2 text-[10px] font-medium uppercase tracking-[0.18em]">Read the story <span aria-hidden="true">↗</span></Link>
    </div>
  </article>
}
