jest.mock("../../../../../workflows/blog/mutate-blog-post", () => ({ mutateBlogPostWorkflow: jest.fn() }))

import { POST } from "../route"
import middlewares from "../../../../middlewares"
import { mutateBlogPostWorkflow } from "../../../../../workflows/blog/mutate-blog-post"

const token = "test-only-" + "a".repeat(64)
const original = process.env.N8N_BLOG_DRAFT_TOKEN
const data = { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea" }
let run: jest.Mock
let req: any
let res: any

beforeEach(() => {
  process.env.N8N_BLOG_DRAFT_TOKEN = token
  run = jest.fn().mockResolvedValue({ result: { blog_post: { id: "blog_1", slug: "skin", status: "draft", content: "Private article content" }, replayed: false } })
  ;(mutateBlogPostWorkflow as unknown as jest.Mock).mockReturnValue({ run })
  req = { headers: { authorization: `Bearer ${token}`, "idempotency-key": "source-article-1" }, rawHeaders: [], validatedBody: data, query: {}, scope: {} }
  res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() }
})
afterAll(() => { if (original === undefined) delete process.env.N8N_BLOG_DRAFT_TOKEN; else process.env.N8N_BLOG_DRAFT_TOKEN = original })

it("uses the existing creation workflow and returns only safe review metadata", async () => {
  await POST(req, res)
  expect(run).toHaveBeenCalledWith({ input: { action: "create", data, n8n: { idempotencyKey: "source-article-1" } } })
  expect(res.status).toHaveBeenCalledWith(201)
  expect(res.json).toHaveBeenCalledWith({ id: "blog_1", slug: "skin", status: "draft", admin_edit_url: "/app/blog-posts/blog_1", replayed: false })
  expect(JSON.stringify(run.mock.calls)).not.toContain(token)
  expect(JSON.stringify(res.json.mock.calls)).not.toContain(token)
})

it("returns 200 and current metadata for retries without updating an existing published article", async () => {
  run.mockResolvedValue({ result: { blog_post: { id: "blog_1", slug: "editor-changed-slug", status: "published" }, replayed: true } })
  await POST(req, res)
  expect(res.status).toHaveBeenCalledWith(200)
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: "blog_1", slug: "editor-changed-slug", status: "published", replayed: true }))
})

it("fails closed even if the handler is called without auth middleware", async () => {
  delete req.headers.authorization
  await expect(POST(req, res)).rejects.toMatchObject({ type: "unauthorized" })
  expect(run).not.toHaveBeenCalled()
})

it.each(["body", "query"])("rejects %s publication overrides before invoking a workflow", async (where) => {
  if (where === "body") req.validatedBody = { ...data, status: "published" }
  else req.query = { status: "published" }
  await expect(POST(req, res)).rejects.toThrow()
  expect(run).not.toHaveBeenCalled()
})

it("requires idempotency and never promotes workflow conflicts to success", async () => {
  delete req.headers["idempotency-key"]
  await expect(POST(req, res)).rejects.toMatchObject({ type: "invalid_data" })
  expect(run).not.toHaveBeenCalled()
  req.headers["idempotency-key"] = "source-article-1"
  run.mockRejectedValue({ type: "conflict", message: "Different request" })
  await expect(POST(req, res)).rejects.toMatchObject({ type: "conflict" })
})

it("registers dedicated auth before validation and bounds the request body", () => {
  const routes = middlewares.routes!.filter((route) => route.matcher === "/integrations/n8n/blog-drafts")
  expect(routes).toHaveLength(2)
  expect(routes[0].methods).toBeUndefined()
  expect(routes[1].methods).toEqual(["POST"])
  expect(routes[1].bodyParser).toEqual({ sizeLimit: "1mb" })
})
