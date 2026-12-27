import { MedusaService } from "@medusajs/framework/utils"
import CheckoutSession from "./models/checkout-session"
import OrderEmail from "./models/order-email"

export default class CheckoutModuleService extends MedusaService({ CheckoutSession, OrderEmail }) {}
