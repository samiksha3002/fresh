import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { orderEmailsWorkflow } from "../workflows/order-emails"
export default async function payLaterOrderEmails({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  await orderEmailsWorkflow(container).run({ input: { id: data.id } })
}
export const config: SubscriberConfig = { event: "order.placed", context: { subscriberId: "pay-later-order-emails", attempts: 3 } }
