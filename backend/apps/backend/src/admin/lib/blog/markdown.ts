import MarkdownIt from "markdown-it"

// Raw HTML is escaped, never executed. No HTML plugins or user-defined attributes.
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true })
markdown.validateLink = (url: string) => {
  if (/[\u0000-\u0020\u007f\\]/.test(url)) return false
  return /^(https?:|mailto:)/i.test(url) || /^(#|\/(?!\/)|\.\.?\/)/.test(url)
}
// Preview images as text to avoid loading arbitrary tracking URLs in the admin.
markdown.renderer.rules.image = (tokens, index) =>
  `<span>[Image: ${markdown.utils.escapeHtml(tokens[index].content)}]</span>`
markdown.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  tokens[index].attrSet("rel", "noopener noreferrer")
  tokens[index].attrSet("target", "_blank")
  return self.renderToken(tokens, index, options)
}

export function renderMarkdown(content: string): string {
  return markdown.render(content)
}
