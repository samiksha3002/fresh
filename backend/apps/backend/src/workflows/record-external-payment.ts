import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import type { ILockingModule, IPaymentModuleService, IOrderModuleService, RemoteQueryFunction } from "@medusajs/framework/types"
import { capturePaymentWorkflow } from "@medusajs/medusa/core-flows"
import { PAY_LATER_PROVIDER } from "../lib/checkout-policy"

const recordPayment = createStep("record-payment", async (input: { order_id: string; actor_id: string; reference: string }, { container }) => {
  const result = await container.resolve<ILockingModule>(Modules.LOCKING).execute("external-payment:" + input.order_id, async () => {
    const { data } = await container.resolve<RemoteQueryFunction>(ContainerRegistrationKeys.QUERY).graph({
      entity: "order", filters: { id: input.order_id },
      fields: ["id", "status", "metadata", "payment_collections.*", "payment_collections.payment_sessions.*", "payment_collections.payments.*"],
    })
    const order = data[0] as any
    if (!order || order.status === "canceled" || order.metadata?.checkout_payment_mode !== "pay_later") throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This order cannot receive a Pay Later payment")
    const collection = order.payment_collections.find((collection: any) => collection.payment_sessions?.some((session: any) => session.provider_id === PAY_LATER_PROVIDER))
    if (!collection) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Manual payment session not found")
    if (collection.status === "completed") return { recorded: true }
    const session = collection.payment_sessions.find((session: any) => session.provider_id === PAY_LATER_PROVIDER)
    const payment = await container.resolve<IPaymentModuleService>(Modules.PAYMENT).authorizePaymentSession(session.id, {
      kovea_verified_by: input.actor_id, external_reference: input.reference,
    })
    if (!payment) throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Payment could not be recorded")
    await capturePaymentWorkflow(container).run({ input: { payment_id: payment.id, captured_by: input.actor_id } })
    await container.resolve<IOrderModuleService>(Modules.ORDER).updateOrders(order.id, {
      metadata: { ...order.metadata, payment_state: "externally_verified", external_payment_reference: input.reference, external_payment_verified_by: input.actor_id },
    })
    return { recorded: true }
  }, { timeout: 45 })
  return new StepResponse(result)
})
export const recordExternalPaymentWorkflow = createWorkflow("record-external-payment", (input: { order_id: string; actor_id: string; reference: string }) => new WorkflowResponse(recordPayment(input)))
