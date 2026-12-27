import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import type { MedusaContainer, ILockingModule, INotificationModuleService } from "@medusajs/framework/types"
import { CHECKOUT_MODULE } from "../modules/checkout"
import CheckoutModuleService from "../modules/checkout/service"
import { orderEmailContent } from "../lib/order-email-content"

export async function queueOrderEmails(container: MedusaContainer, orderId: string) {
  const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "order", filters: { id: orderId }, fields: ["id", "metadata"] })
  if (data[0]?.metadata?.checkout_payment_mode !== "pay_later") return
  await container.resolve<ILockingModule>(Modules.LOCKING).execute("order-emails:" + orderId, async () => {
    const service = container.resolve<CheckoutModuleService>(CHECKOUT_MODULE)
    for (const audience of ["business", "customer"] as const) {
      const key = "pay-later:" + orderId + ":" + audience
      const [existing] = await service.listOrderEmails({ key })
      if (!existing) await service.createOrderEmails({ key, order_id: orderId, audience })
    }
  })
}
export async function deliverOrderEmail(container: MedusaContainer, id: string) {
  await container.resolve<ILockingModule>(Modules.LOCKING).execute("order-email:" + id, async () => {
    const service = container.resolve<CheckoutModuleService>(CHECKOUT_MODULE)
    const row = await service.retrieveOrderEmail(id)
    if (row.state === "sent") return
    const notifications = container.resolve<INotificationModuleService>(Modules.NOTIFICATION)
    const successful = await notifications.listNotifications({ resource_id: row.order_id })
    const sent = successful.find(entry => entry.status === "success" && String((entry as any).idempotency_key).startsWith(row.key + ":"))
    if (sent) { await service.updateOrderEmails({ id, state: "sent", last_error: null }); return }
    // Lost SMTP acknowledgements require reconciliation, never a blind resend.
    if (row.state === "sending" || row.state === "uncertain") {
      await service.updateOrderEmails({ id, state: "uncertain", last_error: "DELIVERY_UNCERTAIN" })
      return
    }
    if (row.attempts >= row.max_attempts || (row.next_attempt_at && new Date(row.next_attempt_at).getTime() > Date.now())) return
    const { data } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({
      entity: "order", filters: { id: row.order_id }, fields: ["*", "items.*", "shipping_address.*", "billing_address.*", "shipping_methods.*"],
    })
    if (!data[0]) return
    await service.updateOrderEmails({ id, state: "sending", attempts: row.attempts + 1 })
    try {
      await notifications.createNotifications({ ...orderEmailContent(data[0], row.audience), resource_id: row.order_id, idempotency_key: row.key + ":" + (row.attempts + 1) })
      await service.updateOrderEmails({ id, state: "sent", last_error: null, next_attempt_at: null })
    } catch (error) {
      const safeRejection = /Could not find a notification provider|not enabled|EAUTH|EDNS|ECONNREFUSED|:CONN:|:[45]\d\d\b/.test(String((error as Error).message))
      await service.updateOrderEmails({ id, state: safeRejection ? "failed" : "uncertain", last_error: safeRejection ? "SMTP_REJECTED" : "DELIVERY_UNCERTAIN", next_attempt_at: new Date(Date.now() + 60_000 * Math.pow(5, row.attempts)) })
      container.resolve(ContainerRegistrationKeys.LOGGER).warn("Order email " + id + " requires retry or reconciliation")
    }
  }, { timeout: 45 })
}
const sendOrderEmails = createStep("send-order-emails", async ({ id }: { id: string }, { container }) => {
  await queueOrderEmails(container, id)
  const rows = await container.resolve<CheckoutModuleService>(CHECKOUT_MODULE).listOrderEmails({ order_id: id })
  for (const row of rows) await deliverOrderEmail(container, row.id)
  return new StepResponse({ queued: true })
})
export const orderEmailsWorkflow = createWorkflow("order-emails", (input: { id: string }) => new WorkflowResponse(sendOrderEmails(input)))
