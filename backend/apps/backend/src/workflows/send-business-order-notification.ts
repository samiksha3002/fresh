import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import type { INotificationModuleService, RemoteQueryFunction } from "@medusajs/framework/types"
import { businessNotification } from "../lib/business-contact"

const sendBusinessOrderNotification = createStep("send-business-order-notification", async (input: { id: string }, { container }) => {
  const query = container.resolve<Omit<RemoteQueryFunction, symbol>>(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "email", "currency_code", "total", "items.*"],
    filters: { id: input.id },
  })
  const order = data[0]
  if (!order) throw new Error("Order not found for business notification")

  const notifications = container.resolve<INotificationModuleService>(Modules.NOTIFICATION)
  await notifications.createNotifications({
    ...businessNotification("business-order-placed", `New order #${order.display_id}`, [
      ["Order", `#${order.display_id} (${order.id})`],
      ["Customer email", order.email],
      ["Items", (order.items ?? []).map((item) => `${item?.quantity} x ${item?.title}`).join("\n")],
      ["Total", `${Number(order.total).toFixed(2)} ${order.currency_code.toUpperCase()}`],
    ], order.email ?? undefined),
    idempotency_key: `business-order:${order.id}`,
  })
  return new StepResponse({ delivered: true })
})

export const sendBusinessOrderNotificationWorkflow = createWorkflow(
  "send-business-order-notification-workflow",
  (input: { id: string }) => new WorkflowResponse(sendBusinessOrderNotification(input))
)
