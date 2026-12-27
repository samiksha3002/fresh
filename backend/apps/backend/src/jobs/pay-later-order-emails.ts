import type { MedusaContainer } from "@medusajs/framework/types"
import { CHECKOUT_MODULE } from "../modules/checkout"
import CheckoutModuleService from "../modules/checkout/service"
import { queueOrderEmails, deliverOrderEmail } from "../workflows/order-emails"
import { readExistingOrder } from "../workflows/pay-later-checkout"

export default async function retryOrderEmails(container: MedusaContainer) {
  const service = container.resolve<CheckoutModuleService>(CHECKOUT_MODULE)
  // Recover a crash after Medusa committed the order but before its receipt was saved.
  const interrupted = await service.listCheckoutSessions({ state: "completing" }, { take: 100, order: { updated_at: "ASC" } })
  for (const session of interrupted) {
    const order_id = await readExistingOrder(container, session.cart_id)
    if (order_id) await service.updateCheckoutSessions({ id: session.id, state: "completed", order_id })
    else if (Date.now() - new Date(session.updated_at).getTime() > 10 * 60_000) await service.updateCheckoutSessions({ id: session.id, state: "ready" })
  }
  // Durable checkpoint avoids scanning every historical order on every minute.
  const sessions = await service.listCheckoutSessions({ state: "completed", emails_queued: false }, { take: 100, order: { created_at: "ASC" } })
  for (const session of sessions) {
    if (!session.order_id) continue
    await queueOrderEmails(container, session.order_id)
    await service.updateCheckoutSessions({ id: session.id, emails_queued: true })
  }
  const rows = await service.listOrderEmails({ state: ["pending", "failed", "sending"] }, { take: 100, order: { updated_at: "ASC" } })
  for (const row of rows) await deliverOrderEmail(container, row.id)
}
export const config = { name: "pay-later-order-emails", schedule: "* * * * *" }
