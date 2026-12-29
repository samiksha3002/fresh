import { assertCartMarket, countryProductExclusions } from "../rs-market-eligibility"
import { matchingCountry, productAllowedInCountry, rsImportedIds, RS_MARKET_POLICY } from "../../lib/rs-market-policy"
import { restrictProductMarkets } from "../../api/rs-market-guards"

const id = [...rsImportedIds][0]
const product = { id, metadata: { rs_market_clearance: { us: { status: "cleared", policy: RS_MARKET_POLICY, evidence_sha256: "a".repeat(64) } } } }
function fixture(originalOnly = false) {
  const cart = { id: "cart_test", region_id: "reg_us", shipping_address: { country_code: "us" }, items: [{ product_id: originalOnly ? "prod_original" : id }] }
  const graph = jest.fn(async ({ entity, filters }: any) => {
    if (entity === "cart") return { data: [cart] }
    if (entity === "region") return { data: [{ id: filters.id, countries: [{ iso_2: filters.id === "reg_us" ? "us" : "gb" }] }] }
    if (entity === "variant") return { data: [{ id: "variant_test", product_id: id }] }
    if (entity === "product") return { data: [product] }
    throw Error("Unexpected entity")
  })
  return { cart, graph, container: { resolve: () => ({ graph }) } as any }
}

test("ordinary existing products retain their current behavior; imported products fail closed", () => {
  expect(productAllowedInCountry({ id: "prod_original" }, undefined)).toBe(true)
  expect(productAllowedInCountry({ id }, "us")).toBe(false)
  expect(productAllowedInCountry(product, "us")).toBe(true)
  expect(productAllowedInCountry(product, "gb")).toBe(false)
  expect(productAllowedInCountry(product, undefined)).toBe(false)
  expect(productAllowedInCountry({ id, metadata: { rs_market_clearance: { us: { status: "cleared" } } } }, "us")).toBe(false)
})
test("region and delivery country must agree; ambiguous or malformed context cannot select a market", () => {
  expect(matchingCountry(["us"], ["US"])).toBe("us")
  expect(matchingCountry(["us"], ["gb"])).toBeUndefined()
  expect(matchingCountry(["us", "gb"])).toBeUndefined()
  expect(matchingCountry(["us"], [["us"]])).toBeUndefined()
})
test("product discovery excludes every uncleared imported product before pagination", async () => {
  const { container } = fixture()
  expect(await countryProductExclusions(container, { region_id: "reg_us" })).not.toContain(id)
  expect(await countryProductExclusions(container, { region_id: "reg_gb" })).toContain(id)
  expect(await countryProductExclusions(container, { region_id: "reg_us", country_code: "gb" })).toContain(id)
  expect((await countryProductExclusions(container, {})).length).toBe(392)
  expect(await countryProductExclusions(container, { cart_id: "cart_test", region_id: "reg_gb" })).toContain(id)
})
test("cleared US carts work; a delivery-country or region change cannot bypass eligibility", async () => {
  const { container } = fixture()
  await expect(assertCartMarket(container, "cart_test")).resolves.toBeUndefined()
  await expect(assertCartMarket(container, "cart_test", { shipping_address: { country_code: "gb" } })).rejects.toThrow("cannot be sold")
  await expect(assertCartMarket(container, "cart_test", { region_id: "reg_gb" })).rejects.toThrow("cannot be sold")
  await expect(assertCartMarket(container, "cart_test", { country_code: "au" })).rejects.toThrow("cannot be sold")
})
test("incoming variants are checked against authoritative products, including initial cart creation", async () => {
  const { container } = fixture(true)
  await expect(assertCartMarket(container, "cart_test", { variant_id: "variant_test", shipping_address: { country_code: "gb" }, metadata: product.metadata })).rejects.toThrow("cannot be sold")
  await expect(assertCartMarket(container, undefined, { items: [{ variant_id: "variant_test" }], region_id: "reg_gb" })).rejects.toThrow("cannot be sold")
  await expect(assertCartMarket(container, undefined, { items: [{ variant_id: "variant_test" }], region_id: "reg_us" })).resolves.toBeUndefined()
})
test("original-only carts require no additional product or region reads", async () => {
  const { container, graph } = fixture(true)
  await assertCartMarket(container, "cart_test")
  expect(graph).toHaveBeenCalledTimes(1)
})
test("visibility preserves root channel/category/search filters and intersects requested IDs", async () => {
  const { container } = fixture()
  const filters = { id: [id], status: "published", sales_channel_id: ["sc_existing"], categories: { id: ["pcat_existing"] }, q: "oil", $and: [{ handle: "oil" }] }
  const req = { scope: container, query: { region_id: "reg_gb" }, filterableFields: structuredClone(filters) } as any
  const next = jest.fn()
  await restrictProductMarkets(req, {} as any, next)
  expect(next).toHaveBeenCalledTimes(1)
  expect(req.filterableFields).toMatchObject({ ...filters, $and: expect.any(Array) })
  expect(req.filterableFields.$and[0]).toEqual(filters.$and[0])
  expect(req.filterableFields.$and[1].id.$nin).toContain(id)
})
