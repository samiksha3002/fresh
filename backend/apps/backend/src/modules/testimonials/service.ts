import { MedusaService } from "@medusajs/framework/utils"
import Testimonial from "./models/testimonial"
import ProductInsight from "./models/product-insight"

class TestimonialsModuleService extends MedusaService({
  Testimonial,
  ProductInsight,
}) {}

export default TestimonialsModuleService
