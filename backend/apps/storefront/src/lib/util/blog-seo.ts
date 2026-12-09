import { regionalAlternates } from "./regional-alternates"
import type { Metadata } from "next"
import type { BlogPost } from "./blog"
import { safeBlogImage } from "./blog"
import { buildCanonicalUrl, CANONICAL_ORIGIN } from "./canonical-url"

export function blogArticleMetadata(post: BlogPost, countryCode: string, countries: string[] = []): Metadata {
  const url = buildCanonicalUrl({ countryCode, segments: ["blog", post.slug] })
  const title = post.seo_title || `${post.title} | Kovea Touch`
  const description = post.meta_description || post.excerpt?.slice(0, 160) || `Explore ${post.title} in the Kovea Touch skincare journal.`
  const image = safeBlogImage(post.cover_image_url)
  return {
    title, description, alternates: regionalAlternates({ countryCode, segments: ["blog", post.slug] }, countries),
    openGraph: { type: "article", siteName: "Kovea Touch", title, description, url,
      publishedTime: post.published_at, modifiedTime: post.updated_at, authors: [post.author],
      section: post.category || undefined, tags: post.tags,
      images: image ? [{ url: image, alt: post.cover_image_alt || post.title }] : [],
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : [] },
  }
}

export function blogPosting(post: BlogPost, countryCode: string) {
  const url = buildCanonicalUrl({ countryCode, segments: ["blog", post.slug] })
  const image = safeBlogImage(post.cover_image_url)
  return {
    "@context": "https://schema.org", "@type": "BlogPosting", "@id": `${url}#article`,
    headline: post.title, description: post.meta_description || post.excerpt || undefined,
    url, mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: post.published_at, dateModified: post.updated_at,
    author: { "@type": "Person", name: post.author },
    publisher: { "@type": "Organization", name: "Kovea Touch", url: CANONICAL_ORIGIN },
    ...(image ? { image: [image] } : {}),
    articleSection: post.category || undefined, keywords: post.tags.join(", "), inLanguage: "en",
  }
}
