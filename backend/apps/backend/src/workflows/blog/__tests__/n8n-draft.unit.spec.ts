jest.mock("@medusajs/framework/workflows-sdk", () => ({
  createStep: jest.fn((_name, handler) => handler), createWorkflow: jest.fn(),
  StepResponse: class { constructor(public output: unknown) {} },
}))
import { mutateBlogPostStep } from "../mutate-blog-post"

const invoke = mutateBlogPostStep as unknown as (input: unknown, context: unknown) => Promise<{ output: any }>
const data = { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea" }

it("routes integration creation through the atomic draft service and never generic updates", async () => {
  const service = { createN8nDraft: jest.fn().mockResolvedValue({ blog_post: { id: "blog_1", status: "draft" }, replayed: false }), createBlogPosts: jest.fn(), updateBlogPosts: jest.fn() }
  const result = await invoke({ action: "create", data, n8n: { idempotencyKey: "source-article-1" } }, { container: { resolve: () => service } })
  expect(result.output).toMatchObject({ replayed: false, blog_post: { status: "draft" } })
  expect(service.createN8nDraft).toHaveBeenCalledWith(expect.objectContaining({ key_hash: expect.stringMatching(/^[a-f0-9]{64}$/), request_hash: expect.stringMatching(/^[a-f0-9]{64}$/), data: expect.objectContaining(data) }))
  expect(service.createBlogPosts).not.toHaveBeenCalled()
  expect(service.updateBlogPosts).not.toHaveBeenCalled()
})

it.each(["published", "draft", "archived"])("rejects status %s even at the creation workflow boundary", async (status) => {
  const service = { createN8nDraft: jest.fn() }
  await expect(invoke({ action: "create", data: { ...data, status }, n8n: { idempotencyKey: "source-article-1" } }, { container: { resolve: () => service } })).rejects.toThrow()
  expect(service.createN8nDraft).not.toHaveBeenCalled()
})
