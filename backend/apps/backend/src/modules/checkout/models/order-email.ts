import { model } from "@medusajs/framework/utils"

export default model.define("order_email", {
  id: model.id().primaryKey(),
  key: model.text().unique(),
  order_id: model.text(),
  audience: model.enum(["business", "customer"]),
  state: model.enum(["pending", "sending", "sent", "failed", "uncertain"]).default("pending"),
  attempts: model.number().default(0),
  max_attempts: model.number().default(3),
  next_attempt_at: model.dateTime().nullable(),
  last_error: model.text().nullable(),
})
