import { AdminBlogQuery, CreateBlogPost, PublicBlogQuery, UpdateBlogPost } from "../validators"

const valid = { title: "Skin care", slug: "skin-care", content: "# Hello\nMarkdown", author: "Kovea" }

describe("blog validation", () => {
  it("accepts Markdown, metadata and all lifecycle statuses", () => {
    for (const status of ["draft", "published", "archived"]) {
      expect(CreateBlogPost.parse({ ...valid, status, tags: ["skin"], cover_image_url: "https://example.com/cover.jpg" }).status).toBe(status)
    }
  })

  it.each([
    { title: " " }, { slug: "Bad Slug" }, { slug: "-invalid" }, { content: " " },
    { author: "" }, { status: "pending" }, { cover_image_url: "javascript:alert(1)" },
    { tags: [""] }, { tags: Array(31).fill("tag") }, { published_at: new Date() },
    { id: "injected" }, { created_at: new Date() },
  ])("rejects invalid or server-controlled fields: %j", (change) => {
    expect(CreateBlogPost.safeParse({ ...valid, ...change }).success).toBe(false)
  })

  it("allows partial edits and nullable metadata but rejects empty updates", () => {
    expect(UpdateBlogPost.parse({ excerpt: null })).toEqual({ excerpt: null })
    expect(UpdateBlogPost.safeParse({}).success).toBe(false)
    expect(UpdateBlogPost.safeParse({ title: "" }).success).toBe(false)
  })

  it("bounds pagination and prevents public visibility/deletion overrides", () => {
    expect(PublicBlogQuery.parse({})).toEqual({ limit: 20, offset: 0 })
    expect(AdminBlogQuery.parse({ limit: "10", status: "draft" }).limit).toBe(10)
    for (const query of [{ limit: "101" }, { offset: "-1" }, { limit: "1.5" }, { status: "draft" }, { with_deleted: "true" }, { fields: "*" }]) {
      expect(PublicBlogQuery.safeParse(query).success).toBe(false)
    }
  })
})
