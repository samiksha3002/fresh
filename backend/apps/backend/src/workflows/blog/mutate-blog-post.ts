import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { MedusaError } from "@medusajs/framework/utils"
import { BLOG_MODULE } from "../../modules/blog"
import BlogModuleService from "../../modules/blog/service"
import type { CreateBlogPostInput, UpdateBlogPostInput } from "../../api/blog/validators"
import type { IdempotentDraftResult } from "../../modules/blog/types"
import { n8nDraftInput } from "./n8n-draft-input"

type Input =
  | { action: "create"; data: CreateBlogPostInput; n8n?: { idempotencyKey: string } }
  | { action: "update"; id: string; data: UpdateBlogPostInput }
  | { action: "publish" | "unpublish" | "delete"; id: string }

type Output = Awaited<ReturnType<BlogModuleService["retrieveBlogPost"]>> | { id: string; deleted: boolean } | IdempotentDraftResult

export const mutateBlogPostStep = createStep<Input, Output, Output>("mutate-blog-post", async (input: Input, { container }) => {
  const service: BlogModuleService = container.resolve(BLOG_MODULE)
  try {
    if (input.action === "create") {
      if (input.n8n) {
        return new StepResponse(await service.createN8nDraft(n8nDraftInput(input.data, input.n8n.idempotencyKey)))
      }
      const post = await service.createBlogPosts({
        ...input.data,
        published_at: input.data.status === "published" ? new Date() : null,
      })
      return new StepResponse(post)
    }

    const current = await service.retrieveBlogPost(input.id)
    if (input.action === "delete") {
      await service.softDeleteBlogPosts(input.id)
      return new StepResponse({ id: input.id, deleted: true })
    }

    const data = input.action === "update" ? input.data : {
      status: input.action === "publish" ? "published" as const : "draft" as const,
    }
    const status = data.status ?? current.status
    const post = await service.updateBlogPosts({
      id: input.id,
      ...data,
      published_at: status === "published" ? current.published_at ?? new Date() : null,
    })
    return new StepResponse(post)
  } catch (error) {
    // The database unique constraint also covers concurrent requests.
    if (error?.code === "23505" || error?.driverException?.code === "23505" ||
        error?.type === MedusaError.Types.DUPLICATE_ERROR ||
        (error?.type === MedusaError.Types.INVALID_DATA &&
          /^Blog post with slug: .*, already exists\.$/.test(error.message))) {
      throw new MedusaError(MedusaError.Types.CONFLICT, "A blog post with this slug already exists")
    }
    throw error
  }
})

export const mutateBlogPostWorkflow = createWorkflow("mutate-blog-post", (input: Input) => {
  const result = mutateBlogPostStep(input)
  return new WorkflowResponse(result)
})
