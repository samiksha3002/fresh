import { randomUUID } from "node:crypto"
import { AbstractPaymentProvider, PaymentSessionStatus, PaymentActions, MedusaError } from "@medusajs/framework/utils"
import type { PaymentProviderInput, AuthorizePaymentInput, InitiatePaymentInput, GetPaymentStatusInput, CapturePaymentInput } from "@medusajs/framework/types"

export default class PayLaterProvider extends AbstractPaymentProvider {
  static identifier = "kovea-pay-later"
  constructor(container: Record<string, unknown>, options: Record<string, unknown>) { super(container, options) }
  async initiatePayment(_: InitiatePaymentInput) { return { id: randomUUID(), data: {}, status: PaymentSessionStatus.PENDING } }
  async authorizePayment(input: AuthorizePaymentInput) {
    // Only the authenticated Admin workflow constructs this context.
    // Store-supplied session data never authorizes a payment.
    const context = input.context as Record<string, unknown> | undefined
    const actor = context?.kovea_verified_by
    if (typeof actor !== "string" || !actor) return { status: PaymentSessionStatus.PENDING_AUTHORIZATION, data: {} }
    return { status: PaymentSessionStatus.AUTHORIZED, data: { verified_by: actor, external_reference: context?.external_reference } }
  }
  async capturePayment(input: CapturePaymentInput) {
    if (!input.data?.verified_by) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Verify receipt of external payment first")
    // Records receipt only: there is no bank, gateway or network call.
    return { data: input.data }
  }
  async getPaymentStatus(_: GetPaymentStatusInput) { return { status: PaymentSessionStatus.PENDING_AUTHORIZATION } }
  async updatePayment(_: PaymentProviderInput) { return { data: {} } }
  async deletePayment(_: PaymentProviderInput) { return { data: {} } }
  async cancelPayment(input: PaymentProviderInput) { return { data: input.data || {} } }
  async refundPayment(_: PaymentProviderInput): Promise<{ data: Record<string, unknown> }> {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Arrange an external refund and use the manual refund process")
  }
  async retrievePayment(input: PaymentProviderInput) { return { data: input.data || {} } }
  async getWebhookActionAndData() { return { action: PaymentActions.NOT_SUPPORTED } }
}
