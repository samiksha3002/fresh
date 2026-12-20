import { model } from "@medusajs/framework/utils"

const ProductInsight = model.define("product_insight", {
  id: model.id().primaryKey(),
  product_id: model.text(),
  content: model.text(),
  source_field: model.text(),
  source_text: model.text(),
  batch_id: model.text(),
  status: model.enum(["draft", "approved", "rejected"]).default("draft"),
}).indexes([{ on: ["product_id", "status"] }])

export default ProductInsight
