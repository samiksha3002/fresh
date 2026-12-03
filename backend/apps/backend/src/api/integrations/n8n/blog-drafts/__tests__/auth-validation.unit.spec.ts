import { assertN8nBlogDraftToken, authenticateN8nBlogDraft } from "../auth"
import { CreateN8nBlogDraft, N8nBlogDraftQuery, n8nIdempotencyKey } from "../validators"
import { n8nDraftInput } from "../../../../../workflows/blog/n8n-draft-input"

const token = "test-only-" + "a".repeat(64)
const original = process.env.N8N_BLOG_DRAFT_TOKEN
const body = { title: "Skin care", slug: "skin-care", content: "# Hello", author: "Kovea" }
const req = (authorization?: string, rawHeaders: string[] = []) => ({ headers: { authorization }, rawHeaders })

beforeEach(() => { process.env.N8N_BLOG_DRAFT_TOKEN = token })
afterAll(() => { if (original === undefined) delete process.env.N8N_BLOG_DRAFT_TOKEN; else process.env.N8N_BLOG_DRAFT_TOKEN = original })

describe("dedicated n8n authentication", () => {
  it.each([undefined, "", "Bearer", "Basic anything", "Bearer wrong", `Bearer ${"b".repeat(token.length)}`, `Bearer ${token} extra`, `Bearer ${token},other`])("rejects missing, malformed or incorrect authorization", (header) => {
    expect(() => assertN8nBlogDraftToken(req(header))).toThrow("Unauthorized")
  })
  it.each([undefined, "", "short", " ".repeat(64), "a".repeat(4097)])("fails closed for absent or unsafe token configuration", (configured) => {
    if (configured === undefined) delete process.env.N8N_BLOG_DRAFT_TOKEN
    else process.env.N8N_BLOG_DRAFT_TOKEN = configured
    expect(() => assertN8nBlogDraftToken(req(`Bearer ${token}`))).toThrow("Unauthorized")
  })
  it("accepts the dedicated token and rejects duplicate authorization headers", () => {
    expect(() => assertN8nBlogDraftToken(req(`Bearer ${token}`))).not.toThrow()
    expect(() => assertN8nBlogDraftToken(req(`bearer ${token}`))).not.toThrow()
    expect(() => assertN8nBlogDraftToken(req(`Bearer ${token}`, ["Authorization", `Bearer ${token}`, "authorization", "Bearer other"]))).toThrow("Unauthorized")
  })
  it("returns a generic error through middleware without logging tokens", () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {})
    const error = jest.spyOn(console, "error").mockImplementation(() => {})
    const next = jest.fn(), setHeader = jest.fn()
    try {
      authenticateN8nBlogDraft(req("Bearer invalid") as any, { setHeader } as any, next)
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ type: "unauthorized", message: "Unauthorized" }))
      expect(JSON.stringify(next.mock.calls)).not.toContain(token)
      expect(log).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
      expect(setHeader).toHaveBeenCalledWith("Cache-Control", "no-store")
    } finally { log.mockRestore(); error.mockRestore() }
  })
})

describe("n8n validation and draft-only inputs", () => {
  it("reuses blog field validation and accepts Markdown/metadata", () => {
    expect(CreateN8nBlogDraft.parse({ ...body, tags: ["skin"], cover_image_url: "https://example.com/cover.jpg" })).toMatchObject(body)
    expect(CreateN8nBlogDraft.safeParse({ ...body, slug: "Bad Slug" }).success).toBe(false)
    expect(CreateN8nBlogDraft.safeParse({ ...body, title: " " }).success).toBe(false)
    expect(CreateN8nBlogDraft.safeParse({ ...body, cover_image_url: "javascript:alert(1)" }).success).toBe(false)
  })
  it.each([
    { status: "published" }, { status: "draft" }, { status: "archived" }, { published_at: "2026-01-01" },
    { publish: true }, { action: "publish" }, { id: "existing" }, { updated_at: "2026-01-01" },
    { n8n: {} }, { key_hash: "injected" }, { request_hash: "injected" },
  ])("rejects status, publication and other server field overrides: %j", (override) => {
    expect(CreateN8nBlogDraft.safeParse({ ...body, ...override }).success).toBe(false)
    expect(() => n8nDraftInput({ ...body, ...override }, "source-article-1")).toThrow()
  })
  it("rejects query overrides", () => {
    expect(N8nBlogDraftQuery.safeParse({ status: "published" }).success).toBe(false)
    expect(N8nBlogDraftQuery.safeParse({ publish: "true" }).success).toBe(false)
  })
  it("requires a bounded idempotency header and rejects duplicates", () => {
    expect(n8nIdempotencyKey({ headers: { "idempotency-key": "source-article-1" }, rawHeaders: [] } as any)).toBe("source-article-1")
    for (const key of [undefined, "", "short", "source key", "x".repeat(201), ["source-1", "source-2"]]) {
      expect(() => n8nIdempotencyKey({ headers: { "idempotency-key": key }, rawHeaders: [] } as any)).toThrow("Idempotency-Key")
    }
    expect(() => n8nIdempotencyKey({ headers: { "idempotency-key": "source-article-1" }, rawHeaders: ["Idempotency-Key", "source-article-1", "idempotency-key", "source-article-1"] } as any)).toThrow("Idempotency-Key")
  })
  it("hashes canonical validated content, treats default metadata consistently and never stores the key/token", () => {
    const first = n8nDraftInput(body, "source-article-1")
    const equivalent = n8nDraftInput({ author: body.author, content: body.content, slug: body.slug, title: " Skin care ", excerpt: null, tags: [] }, "source-article-1")
    expect(first.request_hash).toBe(equivalent.request_hash)
    expect(first.key_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(first.request_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(n8nDraftInput({ ...body, content: "Changed" }, "source-article-1").request_hash).not.toBe(first.request_hash)
    expect(JSON.stringify(first)).not.toContain("source-article-1")
    expect(JSON.stringify(first)).not.toContain(token)
  })
})
