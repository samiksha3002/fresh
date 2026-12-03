jest.mock("@medusajs/framework/workflows-sdk", () => ({
  createStep: jest.fn(), createWorkflow: jest.fn(),
}))
jest.mock("../../../workflows/blog/mutate-blog-post", () => ({ mutateBlogPostWorkflow: jest.fn() }))

import { mutateBlogPostWorkflow } from "../../../workflows/blog/mutate-blog-post"
import { GET as listPublic } from "../../store/blog-posts/route"
import { GET as getPublic } from "../../store/blog-posts/[slug]/route"
import { GET as listAdmin, POST as create } from "../../admin/blog-posts/route"
import { GET as getAdmin, POST as update, DELETE as remove } from "../../admin/blog-posts/[id]/route"
import { POST as publish } from "../../admin/blog-posts/[id]/publish/route"
import { POST as unpublish } from "../../admin/blog-posts/[id]/unpublish/route"

describe("blog API handlers", () => {
  let service: any
  let req: any
  let res: any
  let run: jest.Mock
  beforeEach(() => {
    service = {
      listAndCountBlogPosts: jest.fn().mockResolvedValue([[{ slug: "skin", status: "published" }], 1]),
      listBlogPosts: jest.fn().mockResolvedValue([]),
      retrieveBlogPost: jest.fn().mockResolvedValue({ id: "blog_1", status: "draft" }),
    }
    req = { query: {}, params: { id: "blog_1", slug: "skin" }, scope: { resolve: () => service }, validatedBody: { title: "Skin" } }
    res = { json: jest.fn(), status: jest.fn().mockReturnThis() }
    run = jest.fn().mockResolvedValue({ result: { id: "blog_1" } })
    ;(mutateBlogPostWorkflow as unknown as jest.Mock).mockReturnValue({ run })
  })

  it("always filters public lists by published status and bounds pagination", async () => {
    req.query = { limit: "5", offset: "10" }
    await listPublic(req, res)
    expect(service.listAndCountBlogPosts).toHaveBeenCalledWith({ status: "published" }, {
      take: 5, skip: 10, order: { published_at: "DESC", id: "DESC" },
    })
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ count: 1, limit: 5, offset: 10 }))
  })

  it("returns 404 for missing, draft or archived public slugs", async () => {
    await expect(getPublic(req, res)).rejects.toMatchObject({ type: "not_found" })
    expect(service.listBlogPosts).toHaveBeenCalledWith({ slug: "skin", status: "published" }, { take: 1 })
    service.listBlogPosts.mockResolvedValue([{ slug: "skin", status: "published" }])
    await getPublic(req, res)
    expect(res.json).toHaveBeenCalledWith({ blog_post: { slug: "skin", status: "published" } })
  })

  it("allows admin lists to include drafts and filter status", async () => {
    req.query = { status: "draft" }
    await listAdmin(req, res)
    expect(service.listAndCountBlogPosts).toHaveBeenCalledWith({ status: "draft" }, expect.anything())
    await getAdmin(req, res)
    expect(res.json).toHaveBeenLastCalledWith({ blog_post: { id: "blog_1", status: "draft" } })
  })

  it("searches title, slug, author and category while preserving status and pagination", async () => {
    req.query = { q: "skin%_", status: "draft", limit: "5", offset: "20" }
    await listAdmin(req, res)
    expect(service.listAndCountBlogPosts).toHaveBeenCalledWith({
      status: "draft",
      $or: ["title", "slug", "author", "category"].map((field) => ({ [field]: { $ilike: "%skin\\%\\_%" } })),
    }, { take: 5, skip: 20, order: { created_at: "DESC", id: "DESC" } })
  })

  it.each([
    ["create", create], ["update", update], ["publish", publish], ["unpublish", unpublish], ["delete", remove],
  ])("executes %s through the blog workflow", async (action, handler) => {
    await handler(req, res)
    expect(run).toHaveBeenCalledWith({ input: {
      action,
      ...(action !== "create" && { id: "blog_1" }),
      ...(["create", "update"].includes(action) && { data: req.validatedBody }),
    } })
    if (action === "create") expect(res.status).toHaveBeenCalledWith(201)
  })
})
