import { model } from "@medusajs/framework/utils"

export default model.define("checkout_session", {
  id: model.id().primaryKey(),
  cart_id: model.text().unique(),
  quote_id: model.text().nullable(),
  fingerprint: model.text().nullable(),
  expires_at: model.dateTime().nullable(),
  receipt_token: model.text().unique(),
  emails_queued: model.boolean().default(false),
  order_id: model.text().nullable(),
  state: model.enum(["ready", "completing", "completed"]).default("ready"),
})
