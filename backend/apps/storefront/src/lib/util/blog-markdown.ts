import MarkdownIt from "markdown-it"
import { CANONICAL_ORIGIN } from "./canonical-url"

function localPath(href: string): string | null {
  if (href.startsWith("/") && !href.startsWith("//")) return href
  try {
    const url = new URL(href)
    if (url.origin === CANONICAL_ORIGIN) return url.pathname + url.search + url.hash
  } catch {}
  return null
}

function localizedHref(href: string, countryCode: string): string {
  const path = localPath(href)
  if (!path) return href
  const unprefixed = path.replace(/^\/[a-z]{2}(?=\/)/i, "")
  return /^\/(products|categories|collections|store|blog)(\/|\?|#|$)/.test(unprefixed) ? `/${countryCode}${unprefixed}` : path
}

function parser() {
  const markdown = new MarkdownIt({ html: false, linkify: false })
  markdown.validateLink = (href: string) => !/[\u0000-\u0020\u007f\\]/.test(href) && (
    /^(https?:|mailto:)/i.test(href) || /^(#|\/(?!\/))/.test(href)
  )
  // Article media is the validated cover image. Inline Markdown images are
  // escaped alt text, avoiding hidden tracking requests and untrusted embeds.
  markdown.renderer.rules.image = (tokens, index) => `<span class="blog-image-caption">${markdown.utils.escapeHtml(tokens[index].content)}</span>`
  return markdown
}

export function renderBlogMarkdown(content: string, countryCode: string): { html: string; productHandles: string[] } {
  const country = /^[a-z]{2}$/.test(countryCode) ? countryCode : "us"
  const markdown = parser()
  const handles = new Set<string>()
  markdown.renderer.rules.link_open = (tokens, index, options, _env, self) => {
    const token = tokens[index]
    const href = localizedHref(String(token.attrGet("href") || ""), country)
    token.attrSet("href", href)
    const match = href.match(/^\/[a-z]{2}\/products\/([a-zA-Z0-9_-]+)(?:[?#]|$)/)
    if (match && handles.size < 4) handles.add(match[1])
    if (/^https?:/i.test(href)) {
      token.attrSet("target", "_blank")
      token.attrSet("rel", "noopener noreferrer")
    }
    return self.renderToken(tokens, index, options)
  }
  // Article title is the page's only h1; Markdown h1s become section headings.
  markdown.renderer.rules.heading_open = (tokens, index, options, _env, self) => {
    if (tokens[index].tag === "h1") tokens[index].tag = "h2"
    return self.renderToken(tokens, index, options)
  }
  markdown.renderer.rules.heading_close = markdown.renderer.rules.heading_open
  return { html: markdown.render(content), productHandles: Array.from(handles) }
}
