import { asValue } from "@medusajs/framework/awilix"
import { createMedusaContainer } from "@medusajs/framework/utils"
import { mutateBlogPostWorkflow } from "../mutate-blog-post"

it("runs the blog workflow with the real Medusa workflow engine", async () => {
  const container = createMedusaContainer()
  let post: any
  const deleted: string[] = []
  container.register({
    blog: asValue({
      createBlogPosts: async (data: any) => (post = { id: "blog_1", status: "draft", ...data }),
      retrieveBlogPost: async () => post,
      updateBlogPosts: async (data: any) => (post = { ...post, ...data }),
      softDeleteBlogPosts: async (id: string) => { deleted.push(id) },
    }),
  })
  const run = (input: any) => mutateBlogPostWorkflow(container).run({ input })
  expect((await run({ action: "create", data: { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea" } })).result).toMatchObject({ status: "draft", published_at: null })
  expect((await run({ action: "publish", id: "blog_1" })).result).toMatchObject({ status: "published", published_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) })
  expect((await run({ action: "unpublish", id: "blog_1" })).result).toMatchObject({ status: "draft", published_at: null })
  expect((await run({ action: "delete", id: "blog_1" })).result).toEqual({ id: "blog_1", deleted: true })
  expect(deleted).toEqual(["blog_1"])
}, 30000)
