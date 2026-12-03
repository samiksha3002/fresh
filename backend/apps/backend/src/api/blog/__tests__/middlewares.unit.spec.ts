import middlewares from "../../middlewares"

const routes = middlewares.routes!
const auth = routes.find((route) => route.matcher === "/admin/blog-posts*")!.middlewares![0] as Function

describe("blog middleware", () => {
  const request = (session = {}) => ({
    session,
    headers: {},
    scope: { resolve: (key: string) => key === "configModule"
      ? { projectConfig: { http: { jwtSecret: "unit-test-only" } } }
      : { error: jest.fn(), warn: jest.fn() } },
  })
  const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() })

  it.each([{}, { auth_context: { actor_id: "customer_1", actor_type: "customer" } }])(
    "rejects anonymous and customer access to admin APIs", async (session) => {
      const res = response()
      const next = jest.fn()
      await auth(request(session), res, next)
      expect(res.status).toHaveBeenCalledWith(401)
      expect(next).not.toHaveBeenCalled()
    }
  )

  it("accepts an authenticated admin user", async () => {
    const req = request({ auth_context: { actor_id: "user_1", actor_type: "user" } })
    const next = jest.fn()
    await auth(req, response(), next)
    expect(next).toHaveBeenCalledWith()
  })

  it("validates creation bodies and rejects attempts to inject timestamps", async () => {
    const validate = routes.find((route) => route.matcher === "/admin/blog-posts" && route.methods?.includes("POST"))!.middlewares![0] as Function
    const next = jest.fn()
    await validate({ body: { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea", published_at: "2020-01-01" } }, response(), next)
    expect(next).toHaveBeenCalledWith(expect.any(Error))
    next.mockClear()
    const req: any = { body: { title: "Skin", slug: "skin", content: "# Skin", author: "Kovea" } }
    await validate(req, response(), next)
    expect(next).toHaveBeenCalledWith()
    expect(req.validatedBody).toEqual(req.body)
  })

  it("rejects public queries that request drafts or soft deleted posts", async () => {
    const validate = routes.find((route) => route.matcher === "/store/blog-posts")!.middlewares![0] as Function
    for (const query of [{ status: "draft" }, { with_deleted: "true" }, { limit: "101" }]) {
      const next = jest.fn()
      await validate({ query }, response(), next)
      expect(next).toHaveBeenCalledWith(expect.any(Error))
    }
    const req: any = { query: { limit: "5" } }
    const next = jest.fn()
    await validate(req, response(), next)
    expect(next).toHaveBeenCalledWith()
    expect(req.validatedQuery).toEqual({ limit: 5, offset: 0 })
  })
})
