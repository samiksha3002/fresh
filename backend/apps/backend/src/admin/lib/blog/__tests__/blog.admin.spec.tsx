import { articleForm, articlePayload, emptyArticle, suggestSlug, validateArticle } from "../form"
import { blogApi, blogRequest } from "../api"
import { renderMarkdown } from "../markdown"

describe("article forms", () => {
  const valid = { ...emptyArticle, title: "Skin care", slug: "skin-care", content: "# Hello", author: "Kovea" }
  it("validates required fields, slug, URL and tag limits", () => {
    expect(validateArticle(valid)).toEqual({})
    expect(Object.keys(validateArticle(emptyArticle))).toEqual(expect.arrayContaining(["title", "slug", "author", "content"]))
    expect(validateArticle({ ...valid, slug: "Bad Slug", cover_image_url: "javascript:alert(1)", tags: Array.from({ length: 31 }, (_, i) => `tag${i}`).join(",") })).toMatchObject({ slug: expect.any(String), cover_image_url: expect.any(String), tags: expect.any(String) })
    expect(validateArticle({ ...valid, meta_description: "x".repeat(501) })).toHaveProperty("meta_description")
  })
  it("normalizes tags, nullable metadata and slug suggestions", () => {
    expect(articlePayload({ ...valid, tags: " skin, health, skin, , " })).toMatchObject({ tags: ["skin", "health"], category: null, seo_title: null })
    expect(suggestSlug("Café & Skin Care!")).toBe("cafe-skin-care")
    expect(suggestSlug("a".repeat(199) + " xyz")).toHaveLength(199)
    expect(articleForm()).toEqual(emptyArticle)
  })
})

describe("safe Markdown preview", () => {
  const preview = (value: string) => {
    const element = document.createElement("div")
    element.innerHTML = renderMarkdown(value)
    return element
  }
  it("renders Markdown headings, emphasis, lists, code and tables", () => {
    const element = preview("# Heading\n\n**Bold**\n\n- One\n\n```js\nalert(1)\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |")
    for (const selector of ["h1", "strong", "ul", "pre code", "table"]) expect(element.querySelector(selector)).not.toBeNull()
  })
  it.each([
    '<script>alert(1)</script><img src=x onerror="alert(1)">',
    "[click](javascript:alert%281%29)", "[click](JaVaScRiPt:alert%281%29)",
    "[click](data:text/html;base64,PHNjcmlwdD4=)", "[click](vbscript:msgbox%281%29)",
    "[click](jav&#x61;script:alert%281%29)", "[click](//evil.example)",
    "![cover](https://tracker.example/image.png)", '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  ])("does not create executable HTML or external image requests: %s", (value) => {
    const element = preview(value)
    expect(element.querySelector("script,img,iframe,svg,object,embed")).toBeNull()
    expect(element.querySelector("[onerror],[onclick]")).toBeNull()
    expect(element.querySelector("a")).toBeNull()
  })
  it("escapes image alt text and isolates allowed links", () => {
    const element = preview('![<svg onload=alert(1)>](https://example.com/a.png)\n\n[Safe](https://example.com)')
    expect(element.querySelector("svg,img")).toBeNull()
    expect(element.querySelector("a")?.getAttribute("rel")).toBe("noopener noreferrer")
    expect(element.querySelector("a")?.getAttribute("target")).toBe("_blank")
  })
})

describe("authenticated admin blog requests", () => {
  beforeEach(() => { global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ blog_posts: [], count: 0 }) }) })
  it("uses session credentials and encodes search and lifecycle actions", async () => {
    await blogApi.list({ q: "skin & care", status: "draft", offset: 20 })
    expect(fetch).toHaveBeenLastCalledWith("/admin/blog-posts?limit=20&offset=20&q=skin+%26+care&status=draft", expect.objectContaining({ credentials: "include" }))
    await blogApi.action("blog_1", "archive")
    expect(fetch).toHaveBeenLastCalledWith("/admin/blog-posts/blog_1", expect.objectContaining({ method: "POST", body: '{"status":"archived"}' }))
    await blogApi.action("blog_1", "unpublish")
    expect(fetch).toHaveBeenLastCalledWith("/admin/blog-posts/blog_1/unpublish", expect.objectContaining({ method: "POST", body: "{}" }))
  })
  it.each([[401, "session has expired"], [403, "permission"], [409, "slug is already in use"], [500, "Please try again"]])("explains HTTP %s errors", async (status, message) => {
    ;(fetch as jest.Mock).mockResolvedValue({ ok: false, status, json: async () => null })
    await expect(blogRequest("")).rejects.toThrow(message as string)
  })
})
