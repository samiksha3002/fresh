import { generateEntityId, InjectManager, InjectTransactionManager, MedusaContext, MedusaError, MedusaService } from "@medusajs/framework/utils"
import type { Context } from "@medusajs/framework/types"
import BlogPost from "./models/blog-post"
import BlogDraftRequest from "./models/blog-draft-request"
import type { IdempotentDraftInput, IdempotentDraftResult } from "./types"
import { isUniqueConflict } from "./utils/is-unique-conflict"

class BlogModuleService extends MedusaService({ BlogPost, BlogDraftRequest }) {
  @InjectManager()
  async createN8nDraft(
    input: IdempotentDraftInput,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<IdempotentDraftResult> {
    const existing = await this.replayN8nDraft_(input, sharedContext)
    if (existing) return existing
    try {
      return await this.createN8nDraft_(input, sharedContext)
    } catch (error) {
      if (!isUniqueConflict(error)) throw error
      // The losing transaction is rolled back before reading the winner. The
      // unique index serializes simultaneous requests across processes.
      const replay = await this.replayN8nDraft_(input, sharedContext)
      if (replay) return replay
      throw new MedusaError(MedusaError.Types.CONFLICT, "A blog post with this slug already exists")
    }
  }

  @InjectTransactionManager()
  protected async replayN8nDraft_(
    input: IdempotentDraftInput,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<IdempotentDraftResult | null> {
    const [receipt] = await this.listBlogDraftRequests({ key_hash: input.key_hash }, { take: 1, withDeleted: true }, sharedContext)
    if (!receipt) return null
    if (receipt.request_hash !== input.request_hash) {
      throw new MedusaError(MedusaError.Types.CONFLICT, "This idempotency key was already used with a different request")
    }
    if (receipt.deleted_at) throw new MedusaError(MedusaError.Types.CONFLICT, "This idempotency key is no longer available")
    try {
      const post = await this.retrieveBlogPost(receipt.blog_post_id, { withDeleted: true }, sharedContext)
      if (post.deleted_at) throw new MedusaError(MedusaError.Types.CONFLICT, "The original article was deleted; this idempotency key cannot be reused")
      return { blog_post: post, replayed: true }
    } catch (error) {
      if (error?.type === MedusaError.Types.NOT_FOUND) {
        throw new MedusaError(MedusaError.Types.CONFLICT, "The original article is unavailable; this idempotency key cannot be reused")
      }
      throw error
    }
  }

  @InjectTransactionManager()
  protected async createN8nDraft_(
    input: IdempotentDraftInput,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<IdempotentDraftResult> {
    const id = generateEntityId(undefined, "blog")
    // Reserve first: concurrent retries collide before creating another article.
    // Both inserts share one transaction, so either both commit or neither does.
    await this.createBlogDraftRequests({ key_hash: input.key_hash, request_hash: input.request_hash, blog_post_id: id }, sharedContext)
    const post = await this.createBlogPosts({ ...input.data, id, status: "draft", published_at: null }, sharedContext)
    return { blog_post: post, replayed: false }
  }
}

export default BlogModuleService
