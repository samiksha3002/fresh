import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { ContainerRegistrationKeys, Modules, generateJwtToken } from "@medusajs/framework/utils"
import { createApiKeysWorkflow, linkSalesChannelsToApiKeyWorkflow, createSalesChannelsWorkflow, createStoresWorkflow, createRegionsWorkflow, createStockLocationsWorkflow, linkSalesChannelsToStockLocationWorkflow, createShippingProfilesWorkflow, createShippingOptionsWorkflow, createProductsWorkflow, createInventoryLevelsWorkflow, createTaxRegionsWorkflow, createPromotionsWorkflow } from "@medusajs/medusa/core-flows"
import { PAY_LATER_PROVIDER } from "../../src/lib/checkout-policy"
import { CHECKOUT_MODULE } from "../../src/modules/checkout"
import { queueOrderEmails, deliverOrderEmail } from "../../src/workflows/order-emails"
import retryOrderEmails from "../../src/jobs/pay-later-order-emails"
import { checkoutCompletionLimit } from "../../src/api/pay-later-guards"

jest.setTimeout(180_000)
medusaIntegrationTestRunner({
  inApp: true, moduleName: "kovea-pay-later",
  env: { CHECKOUT_PAYMENT_MODE: "pay_later", DISABLE_REDIS: "true" },
  testSuite: ({ api, getContainer, utils }) => {
    let headers: any, adminHeaders: any, regions: any[], variantId: string, serial = 0
    const contactEmail = () => "customer-" + serial + "@checkout.example.test"
    async function fixture() {
      serial++
      const container: any = getContainer()
      const link = container.resolve(ContainerRegistrationKeys.LINK)
      const { result: [channel] } = await createSalesChannelsWorkflow(container).run({ input: { salesChannelsData: [{ name: "Synthetic checkout channel" }] } })
      const { result: [key] } = await createApiKeysWorkflow(container).run({ input: { api_keys: [{ title: "Synthetic checkout key", type: "publishable", created_by: "" }] } })
      await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } })
      headers = { "x-publishable-api-key": key.token }
      const store = container.resolve(Modules.STORE)
      const stores = await store.listStores()
      const storeData = { supported_currencies: [{ currency_code: "usd", is_default: true }, { currency_code: "gbp" }, { currency_code: "aud" }], default_sales_channel_id: channel.id }
      if (stores.length) await store.updateStores({ id: stores[0].id, ...storeData })
      else await createStoresWorkflow(container).run({ input: { stores: [{ name: "Synthetic checkout store", ...storeData }] } })
      const countries = ["us", "gb", "au"]
      const { result } = await createRegionsWorkflow(container).run({ input: { regions: countries.map((country, index) => ({ name: country.toUpperCase(), currency_code: ["usd", "gbp", "aud"][index], countries: [country], payment_providers: [PAY_LATER_PROVIDER] })) } })
      regions = result.map((region: any, index: number) => ({ ...region, fixtureCountry: countries[index] }))
      await createTaxRegionsWorkflow(container).run({ input: countries.map(country_code => ({ country_code, provider_id: "tp_system", default_tax_rate: { rate: 10, code: "TEST10", name: "Synthetic tax" } })) })
      const { result: [location] } = await createStockLocationsWorkflow(container).run({ input: { locations: [{ name: "Synthetic test warehouse", address: { country_code: "us", city: "Test city", address_1: "1 Test Way" } }] } })
      await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" } })
      const profiles = await container.resolve(Modules.FULFILLMENT).listShippingProfiles({ type: "default" })
      const profile = profiles[0] || (await createShippingProfilesWorkflow(container).run({ input: { data: [{ name: "Test default", type: "default" }] } })).result[0]
      const fulfillmentSet = await container.resolve(Modules.FULFILLMENT).createFulfillmentSets({ name: "Synthetic shipping", type: "shipping", service_zones: [{ name: "Approved markets", geo_zones: countries.map(country_code => ({ type: "country", country_code })) }] })
      await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_set_id: fulfillmentSet.id } })
      await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: [channel.id] } })
      await createShippingOptionsWorkflow(container).run({ input: ["Standard", "Express"].map((name, index) => ({
        name, price_type: "flat", provider_id: "manual_manual", service_zone_id: fulfillmentSet.service_zones[0].id, shipping_profile_id: profile.id,
        type: { label: name, description: "Synthetic test delivery", code: name.toLowerCase() },
        prices: ["usd", "gbp", "aud"].map(currency_code => ({ currency_code, amount: index ? 10 : 5 })),
        rules: [{ attribute: "enabled_in_store", value: "true", operator: "eq" }, { attribute: "is_return", value: "false", operator: "eq" }],
      })) })
      const { result: [product] } = await createProductsWorkflow(container).run({ input: { products: [{
        title: "Synthetic test cream", handle: "synthetic-test-cream", status: "published", shipping_profile_id: profile.id,
        sales_channels: [{ id: channel.id }], options: [{ title: "Size", values: ["50ml"] }],
        variants: [{ title: "50ml", sku: "CHECKOUT-TEST-50", manage_inventory: true, allow_backorder: false, options: { Size: "50ml" }, prices: [{ currency_code: "usd", amount: 20 }, { currency_code: "gbp", amount: 18 }, { currency_code: "aud", amount: 30 }] }],
      }] } })
      variantId = product.variants![0].id
      const inventory = await container.resolve(Modules.INVENTORY).listInventoryItems()
      await createInventoryLevelsWorkflow(container).run({ input: { inventory_levels: inventory.map((item: any) => ({ inventory_item_id: item.id, location_id: location.id, stocked_quantity: 20 })) } })
      const user = await container.resolve(Modules.USER).createUsers({ email: "admin@checkout.example.test", first_name: "Test" })
      const token = generateJwtToken({ actor_id: user.id, actor_type: "user", auth_identity_id: "authid_test" }, { secret: process.env.JWT_SECRET!, expiresIn: "1h" })
      adminHeaders = { authorization: "Bearer " + token }
    }
    const address = (country: string) => ({ full_name: "Synthetic Customer", email: contactEmail(), phone: "+14155552671", address_1: "1 Test Way", address_2: "Test suite", city: "Test City", province: country === "us" ? "CA" : country === "gb" ? "London" : "NSW", postal_code: country === "us" ? "90210" : country === "gb" ? "SW1A 1AA" : "2000", country_code: country })
    async function cart(country = "us", quantity = 1, authorization?: string) {
      const region = regions.find(region => region.fixtureCountry === country)
      return (await api.post("/store/carts", { region_id: region.id, items: [{ variant_id: variantId, quantity }] }, { headers: { ...headers, ...(authorization ? { authorization } : {}) } })).data.cart
    }
    async function quote(cartId: string, country = "us", extra = {}) {
      return (await api.post("/store/pay-later/quote", { cart_id: cartId, address: address(country), notes: "Synthetic order notes", ...extra }, { headers })).data
    }
    async function complete(cartId: string, quoteId: string) {
      return api.post("/store/pay-later/complete", { cart_id: cartId, quote_id: quoteId }, { headers })
    }
    beforeEach(fixture)
    afterEach(async () => {
      await utils.waitWorkflowExecutions()
      // Allow event subscribers to finish before the harness restores its database.
      await new Promise(resolve => setTimeout(resolve, 150))
    })

    it.each([["us", "usd", 27.5], ["gb", "gbp", 25.3], ["au", "aud", 38.5]])("creates an unpaid %s order, saves details, reserves stock and recovers retries", async (country, currency, total) => {
      const c = await cart(country as string)
      const q = await quote(c.id, country as string)
      expect(q.cart.currency_code).toBe(currency)
      expect(q.cart.total).toBeCloseTo(total as number)
      expect(q.options).toHaveLength(2)
      const results = await Promise.all([complete(c.id, q.quote_id), complete(c.id, q.quote_id)])
      expect(results[0].data.receipt_token).toBe(results[1].data.receipt_token)
      const receipt = (await api.post("/store/pay-later/receipt", results[0].data, { headers })).data.order
      expect(receipt.display_id).toBeTruthy()
      expect(receipt.total).toBeCloseTo(total as number)
      expect(receipt.payment_collections[0].status).toBe("awaiting")
      const service: any = getContainer().resolve(CHECKOUT_MODULE)
      const sessions = await service.listCheckoutSessions({ cart_id: c.id })
      expect(sessions).toHaveLength(1)
      const order = (await api.get("/admin/orders/" + sessions[0].order_id, { headers: adminHeaders })).data.order
      expect(order.metadata.customer_notes).toBe("Synthetic order notes")
      expect(order.shipping_address.phone).toBe("+14155552671")
      expect(order.payment_status).not.toBe("captured")
      const reservations = await getContainer().resolve(Modules.INVENTORY).listReservationItems({})
      expect(reservations.length).toBeGreaterThan(0)
      await api.post("/admin/orders/" + order.id + "/fulfillments", { items: [{ id: order.items[0].id, quantity: 1 }] }, { headers: adminHeaders }).then(() => { throw Error("Unpaid fulfillment was allowed") }, (error: any) => expect(error.response.status).toBe(409))
      await api.post("/admin/pay-later/orders/" + order.id + "/record-payment", { verified: true, reference: "TEST-EXTERNAL-RECEIPT" }, { headers: adminHeaders })
      const paid = (await api.get("/admin/orders/" + order.id, { headers: adminHeaders })).data.order
      expect(paid.payment_status).toBe("captured")
      await api.post("/admin/pay-later/orders/" + order.id + "/record-payment", { verified: true, reference: "TEST-EXTERNAL-RECEIPT" }, { headers: adminHeaders })
      const again = (await api.get("/admin/orders/" + order.id, { headers: adminHeaders })).data.order
      expect(again.payment_collections[0].payments).toHaveLength(1)
    })

    it("preserves logged-in customer identity and existing discount calculations", async () => {
      const email = "member@checkout.example.test", password = "Synthetic-local-test-password-123"
      const registered = await api.post("/auth/customer/emailpass/register", { email, password })
      const created = await api.post("/store/customers", { email, first_name: "Synthetic", last_name: "Member" }, { headers: { ...headers, authorization: "Bearer " + registered.data.token } })
      const login = await api.post("/auth/customer/emailpass", { email, password })
      const c = await cart("us", 1, "Bearer " + login.data.token)
      expect(c.customer_id).toBe(created.data.customer.id)
      await createPromotionsWorkflow(getContainer()).run({ input: { promotionsData: [{
        code: "CHECKOUT10", type: "standard", status: "active", is_automatic: false,
        application_method: { type: "percentage", target_type: "items", allocation: "across", value: 10 },
      }] } })
      const q = await quote(c.id, "us", { promo_codes: ["CHECKOUT10"] })
      expect(q.cart.customer_id).toBe(created.data.customer.id)
      expect(q.cart.discount_subtotal).toBeCloseTo(2)
      expect(q.cart.total).toBeCloseTo(25.3)
      const placed = await complete(c.id, q.quote_id)
      const received = (await api.post("/store/pay-later/receipt", placed.data, { headers })).data.order
      const order = (await api.get("/admin/orders/" + received.id, { headers: adminHeaders })).data.order
      const { data: owners } = await getContainer().resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "order", fields: ["customer_id"], filters: { id: order.id } })
      expect(owners[0].customer_id).toBe(created.data.customer.id)
    })
    it("rejects invalid details, unsupported destinations and unavailable stock", async () => {
      const c = await cart()
      await api.post("/store/pay-later/quote", { cart_id: c.id, address: { ...address("us"), phone: "555123" } }, { headers }).then(() => { throw Error("Invalid phone accepted") }, (e: any) => expect(e.response.status).toBe(400))
      await api.post("/store/pay-later/quote", { cart_id: c.id, address: { ...address("us"), country_code: "de" } }, { headers }).then(() => { throw Error("Unsupported country accepted") }, (e: any) => expect(e.response.status).toBe(400))
      const next = jest.fn(), status = jest.fn().mockReturnThis(), json = jest.fn(), setHeader = jest.fn()
      const response = { status, json, setHeader } as any
      const scope = { resolve: () => ({ graph: async () => ({ data: [{ email: "limiter@checkout.example.test" }] }) }) }
      for (let index = 0; index < 5; index++) await checkoutCompletionLimit({ body: { cart_id: "cart_rate" + index }, scope } as any, response, next)
      expect(next).toHaveBeenCalledTimes(5)
      await checkoutCompletionLimit({ body: { cart_id: "cart_rate6" }, scope } as any, response, next)
      expect(status).toHaveBeenCalledWith(429)
      await checkoutCompletionLimit({ body: { cart_id: "cart_rate0" }, scope } as any, response, next)
      expect(next).toHaveBeenCalledTimes(6)
      await cart("us", 500).then(() => { throw Error("Unavailable stock accepted") }, (e: any) => expect(e.response.status).toBe(400))
    })
    it("recalculates a changed delivery method and refuses a stale cart quote", async () => {
      const c = await cart()
      const q = await quote(c.id)
      const second = await quote(c.id, "us", { shipping_option_id: q.options[1].id })
      expect(second.cart.total).not.toBe(q.cart.total)
      await complete(c.id, q.quote_id).then(() => { throw Error("Stale quote accepted") }, (e: any) => expect(e.response.status).toBe(409))
      await api.post("/store/carts/" + c.id + "/line-items/" + c.items[0].id, { quantity: 2 }, { headers })
      await complete(c.id, second.quote_id).then(() => { throw Error("Changed cart accepted") }, (e: any) => expect(e.response.status).toBe(409))
    })
    it("blocks bypasses and unauthorized payment changes, and cancellation releases reservations", async () => {
      const c = await cart(), q = await quote(c.id)
      await api.post("/store/carts/" + c.id + "/complete", {}, { headers }).then(() => { throw Error("Bypass accepted") }, (e: any) => expect(e.response.status).toBe(409))
      const collection = (await api.post("/store/payment-collections", { cart_id: c.id }, { headers })).data.payment_collection
      await api.post("/store/payment-collections/" + collection.id + "/payment-sessions", { provider_id: "pp_system_default" }, { headers }).then(() => { throw Error("Online-mode bypass accepted") }, (e: any) => expect(e.response.status).toBe(409))
      const result = await complete(c.id, q.quote_id)
      const order = (await api.post("/store/pay-later/receipt", result.data, { headers })).data.order
      await api.post("/admin/pay-later/orders/" + order.id + "/record-payment", { verified: true, reference: "TEST" }, { headers }).then(() => { throw Error("Unauthorized payment allowed") }, (e: any) => expect(e.response.status).toBe(401))
      await api.post("/admin/orders/" + order.id + "/cancel", {}, { headers: adminHeaders })
      const reservations = await getContainer().resolve(Modules.INVENTORY).listReservationItems({})
      expect(reservations).toHaveLength(0)
    })
    it("sends both routed templates, preserves orders on SMTP failure, retries boundedly and avoids successful duplicates", async () => {
      const container: any = getContainer(), service = container.resolve(CHECKOUT_MODULE)
      const notifications = container.resolve(Modules.NOTIFICATION)
      const mock = jest.spyOn(notifications, "createNotifications").mockRejectedValue(new Error("SMTP delivery failed: EAUTH:AUTH:535"))
      const listMock = jest.spyOn(notifications, "listNotifications").mockResolvedValue([])
      const c = await cart(), q = await quote(c.id), result = await complete(c.id, q.quote_id)
      const order = (await api.post("/store/pay-later/receipt", result.data, { headers })).data.order
      await utils.waitWorkflowExecutions()
      await queueOrderEmails(container, order.id)
      const rows = await service.listOrderEmails({ order_id: order.id })
      expect(rows).toHaveLength(2)
      for (const row of rows) {
        await deliverOrderEmail(container, row.id)
        expect(["pending", "failed", "uncertain"]).toContain((await service.retrieveOrderEmail(row.id)).state)
        await service.updateOrderEmails({ id: row.id, state: "failed", attempts: 0, max_attempts: 3, next_attempt_at: null })
      }
      const sent: any[] = []
      mock.mockImplementation(async (payload: any) => { sent.push(payload); return [] })
      try {
        for (const row of rows) { await deliverOrderEmail(container, row.id); await deliverOrderEmail(container, row.id) }
        expect(sent).toHaveLength(2)
        expect(sent.map(mail => mail.to).sort()).toEqual([contactEmail(), "koveatouchofficial@gmail.com"].sort())
        const business = sent.find(mail => mail.to === "koveatouchofficial@gmail.com")
        expect(business.provider_data.reply_to).toBe(contactEmail())
        expect(business.content.text).toContain("Awaiting Payment")
        expect(business.content.text).toContain("CHECKOUT-TEST-50")
        expect(business.content.html).toContain("/app/orders/")
        const row = rows[0]
        await service.updateOrderEmails({ id: row.id, state: "failed", attempts: 0, max_attempts: 3, next_attempt_at: null })
        mock.mockRejectedValue(new Error("SMTP delivery failed: EAUTH:AUTH:535"))
        for (let attempt = 0; attempt < 5; attempt++) { await service.updateOrderEmails({ id: row.id, next_attempt_at: null }); await deliverOrderEmail(container, row.id) }
        expect((await service.retrieveOrderEmail(row.id)).attempts).toBe(3)
        await api.post("/admin/pay-later/orders/" + order.id + "/notifications", { id: row.id, resolution: "retry" }, { headers }).then(() => { throw Error("Unauthorized retry allowed") }, (error: any) => expect(error.response.status).toBe(401))
        mock.mockImplementation(async (payload: any) => { sent.push(payload); return [] })
        await api.post("/admin/pay-later/orders/" + order.id + "/notifications", { id: row.id, resolution: "retry" }, { headers: adminHeaders })
        expect((await service.retrieveOrderEmail(row.id)).state).toBe("sent")
        expect((await service.retrieveOrderEmail(row.id)).attempts).toBe(4)
        const successCount = sent.length
        await api.post("/admin/pay-later/orders/" + order.id + "/notifications", { id: row.id, resolution: "retry" }, { headers: adminHeaders })
        expect(sent).toHaveLength(successCount)
        const stillThere = (await api.get("/admin/orders/" + order.id, { headers: adminHeaders })).data.order
        expect(stillThere.id).toBe(order.id)
        await service.updateOrderEmails({ id: row.id, state: "sending" })
        await deliverOrderEmail(container, row.id)
        expect((await service.retrieveOrderEmail(row.id)).state).toBe("uncertain")
        await api.post("/admin/pay-later/orders/" + order.id + "/notifications", { id: row.id, resolution: "retry" }, { headers: adminHeaders }).then(() => { throw Error("Uncertain send was retried blindly") }, (error: any) => expect(error.response.status).toBe(409))
        await api.post("/admin/pay-later/orders/" + order.id + "/notifications", { id: row.id, resolution: "confirmed_delivered" }, { headers: adminHeaders })
        expect(sent).toHaveLength(successCount)
        const [session] = await service.listCheckoutSessions({ order_id: order.id })
        await service.updateCheckoutSessions({ id: session.id, state: "completing", order_id: null, emails_queued: false })
        await retryOrderEmails(container)
        const recovered = await service.retrieveCheckoutSession(session.id)
        expect(recovered.order_id).toBe(order.id)
        expect(recovered.emails_queued).toBe(true)
      } finally { mock.mockRestore(); listMock.mockRestore() }
    })
  },
})
