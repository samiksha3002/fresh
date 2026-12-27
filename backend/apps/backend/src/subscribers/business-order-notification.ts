import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { sendBusinessOrderNotificationWorkflow } from "../workflows/send-business-order-notification"

export default async function businessOrderNotification({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const { data: orders } = await container.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "order", fields: ["metadata"], filters: { id: data.id } })
  if (orders[0]?.metadata?.checkout_payment_mode === "pay_later") return
  try {
    await sendBusinessOrderNotificationWorkflow(container).run({ input: { id: data.id } })
  } catch {
    // The order is already placed. Log the ID only, never customer or provider details.
    container.resolve(ContainerRegistrationKeys.LOGGER).error(`Business notification was not delivered for order ${data.id}`)
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
  context: { subscriberId: "kovea-business-order-notification" },
}
