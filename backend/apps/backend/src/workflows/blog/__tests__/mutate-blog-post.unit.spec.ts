jest.mock("@medusajs/framework/workflows-sdk", () => ({
  createStep: jest.fn((_name, handler) => handler),
  createWorkflow: jest.fn(),
  StepResponse: class { constructor(public output: unknown) {} },
}))

import { MedusaError } from "@medusajs/framework/utils"
import { mutateBlogPostStep } from "../mutate-blog-post"

const invoke = mutateBlogPostStep as unknown as (input: unknown, context: unknown) => Promise<{ output: any }>
const data = { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea" }

describe("blog mutations", () => {
  let service: any
  let context: any
  beforeEach(() => {
    service = {
      createBlogPosts: jest.fn(async (data) => ({ id: "blog_1", ...data })),
      retrieveBlogPost: jest.fn(async () => ({ id: "blog_1", status: "draft", published_at: null })),
      updateBlogPosts: jest.fn(async (data) => data),
      softDeleteBlogPosts: jest.fn(),
    }
    context = { container: { resolve: () => service } }
  })

  it("creates drafts without a publication timestamp", async () => {
    await invoke({ action: "create", data }, context)
    expect(service.createBlogPosts).toHaveBeenCalledWith({ ...data, published_at: null })
  })

  it("sets the publication timestamp when creating a published article", async () => {
    const { output } = await invoke({ action: "create", data: { ...data, status: "published" } }, context)
    expect(output.published_at).toBeInstanceOf(Date)
  })

  it("publishes a draft and preserves the timestamp on repeated publishing and edits", async () => {
    const { output } = await invoke({ action: "publish", id: "blog_1" }, context)
    expect(output).toMatchObject({ status: "published", published_at: expect.any(Date) })
    service.retrieveBlogPost.mockResolvedValue(output)
    await invoke({ action: "publish", id: "blog_1" }, context)
    expect(service.updateBlogPosts).toHaveBeenLastCalledWith(output)
    await invoke({ action: "update", id: "blog_1", data: { title: "Edited" } }, context)
    expect(service.updateBlogPosts).toHaveBeenLastCalledWith({ id: "blog_1", title: "Edited", published_at: output.published_at })
  })

  it.each(["unpublish", "archive"])("removes publication timestamp on %s", async (action) => {
    service.retrieveBlogPost.mockResolvedValue({ status: "published", published_at: new Date() })
    const input = action === "archive"
      ? { action: "update", id: "blog_1", data: { status: "archived" } }
      : { action, id: "blog_1" }
    const { output } = await invoke(input, context)
    expect(output).toMatchObject({ status: action === "archive" ? "archived" : "draft", published_at: null })
  })

  it("applies publishing semantics to CRUD status changes too", async () => {
    const { output } = await invoke({ action: "update", id: "blog_1", data: { status: "published" } }, context)
    expect(output.published_at).toBeInstanceOf(Date)
  })

  it("soft deletes existing articles and propagates missing articles", async () => {
    expect((await invoke({ action: "delete", id: "blog_1" }, context)).output).toEqual({ id: "blog_1", deleted: true })
    expect(service.softDeleteBlogPosts).toHaveBeenCalledWith("blog_1")
    service.retrieveBlogPost.mockRejectedValue(new MedusaError(MedusaError.Types.NOT_FOUND, "Missing"))
    await expect(invoke({ action: "publish", id: "missing" }, context)).rejects.toMatchObject({ type: "not_found" })
  })

  it.each([{ code: "23505" }, { driverException: { code: "23505" } }, { type: MedusaError.Types.DUPLICATE_ERROR },
    new MedusaError(MedusaError.Types.INVALID_DATA, "Blog post with slug: taken, already exists.")])(
    "returns a conflict for database-enforced slug collisions", async (error) => {
      service.createBlogPosts.mockRejectedValue(error)
      await expect(invoke({ action: "create", data }, context)).rejects.toMatchObject({ type: "conflict" })
      service.updateBlogPosts.mockRejectedValue(error)
      await expect(invoke({ action: "update", id: "blog_1", data: { slug: "taken" } }, context)).rejects.toMatchObject({ type: "conflict" })
    }
  )
})
