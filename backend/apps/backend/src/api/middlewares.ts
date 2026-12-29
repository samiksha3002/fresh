import { checkoutRateLimit, checkoutCompletionLimit, enforcePaymentMode, requireVerifiedPayment } from "./pay-later-guards"
import { restrictProductMarkets, restrictCartMarkets } from "./rs-market-guards"
import { authenticate, defineMiddlewares, validateAndTransformBody, validateAndTransformQuery } from "@medusajs/framework/http"
import { AdminBlogQuery, CreateBlogPost, EmptyBlogAction, PublicBlogQuery, UpdateBlogPost } from "./blog/validators"
import { businessEnquiryLimit } from "./business-enquiry-limit"
import { authenticateN8nBlogDraft } from "./integrations/n8n/blog-drafts/auth"
import { CreateN8nBlogDraft, N8nBlogDraftQuery } from "./integrations/n8n/blog-drafts/validators"

export default defineMiddlewares({
  routes: [
    { matcher: "/store/products", method: "GET", middlewares: [restrictProductMarkets] },
    { matcher: "/store/products/:id", method: "GET", middlewares: [restrictProductMarkets] },
    { matcher: "/store/carts", method: "POST", middlewares: [restrictCartMarkets] },
    { matcher: "/store/carts/:id", method: "POST", middlewares: [restrictCartMarkets] },
    { matcher: "/store/carts/:id/line-items", method: "POST", middlewares: [restrictCartMarkets] },
    { matcher: "/store/carts/:id/line-items/:line_id", method: "POST", middlewares: [restrictCartMarkets] },
    { matcher: "/store/carts/:id/complete", method: "POST", middlewares: [restrictCartMarkets] },
    { matcher: "/store/pay-later/*", method: "POST", bodyParser: { sizeLimit: "16kb" }, middlewares: [checkoutRateLimit] },
    { matcher: "/store/pay-later/complete", method: "POST", middlewares: [checkoutCompletionLimit] },
    { matcher: "/store/carts/:id/complete", method: "POST", middlewares: [enforcePaymentMode] },
    { matcher: "/store/payment-collections/:id/payment-sessions", method: "POST", middlewares: [enforcePaymentMode] },
    { matcher: "/admin/pay-later/*", middlewares: [authenticate("user", ["session", "bearer"])] },
    { matcher: "/admin/orders/:id/fulfillments", method: "POST", middlewares: [requireVerifiedPayment] },
    {
      matcher: "/store/business-enquiries",
      method: "POST",
      bodyParser: { sizeLimit: "16kb" },
      middlewares: [businessEnquiryLimit],
    },
    {
      matcher: "/store/product-reviews",
      method: "POST",
      bodyParser: { sizeLimit: "16kb" },
      middlewares: [],
    },
    {
      matcher: "/integrations/n8n/blog-drafts",
      middlewares: [authenticateN8nBlogDraft],
    },
    {
      matcher: "/integrations/n8n/blog-drafts",
      method: "POST",
      bodyParser: { sizeLimit: "1mb" },
      middlewares: [validateAndTransformQuery(N8nBlogDraftQuery, {}), validateAndTransformBody(CreateN8nBlogDraft)],
    },
    {
      matcher: "/admin/blog-posts*",
      middlewares: [authenticate("user", ["session", "bearer", "api-key"])],
    },
    {
      matcher: "/admin/blog-posts",
      method: "POST",
      middlewares: [validateAndTransformBody(CreateBlogPost)],
    },
    {
      matcher: "/admin/blog-posts/:id",
      method: "POST",
      middlewares: [validateAndTransformBody(UpdateBlogPost)],
    },
    {
      matcher: "/admin/blog-posts/:id/publish",
      method: "POST",
      middlewares: [validateAndTransformBody(EmptyBlogAction)],
    },
    {
      matcher: "/admin/blog-posts/:id/unpublish",
      method: "POST",
      middlewares: [validateAndTransformBody(EmptyBlogAction)],
    },
    {
      matcher: "/admin/blog-posts",
      method: "GET",
      middlewares: [validateAndTransformQuery(AdminBlogQuery, {})],
    },
    {
      matcher: "/store/blog-posts",
      method: "GET",
      middlewares: [validateAndTransformQuery(PublicBlogQuery, {})],
    },
    {
      matcher: "/store/carts/*",

      middlewares: [
        async (req, res, next) => {
          const start = Date.now()

          res.on("finish", () => {
            console.log(
              `[API TIMING] ${req.method} ${req.originalUrl} → ${res.statusCode} → ${
                Date.now() - start
              }ms`
            )
          })

          next()
        },
      ],
    },
  ],
})
