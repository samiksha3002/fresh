import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import type { ILockingModule } from "@medusajs/framework/types"
import { CHECKOUT_MODULE } from "../modules/checkout"
import CheckoutModuleService from "../modules/checkout/service"
import { deliverOrderEmail } from "./order-emails"

type Input = { order_id: string; id: string; resolution: "retry" | "confirmed_delivered" | "confirmed_not_delivered" }
const retryEmail = createStep("retry-email", async (input: Input, { container }) => {
  const service = container.resolve<CheckoutModuleService>(CHECKOUT_MODULE)
  await container.resolve<ILockingModule>(Modules.LOCKING).execute("order-email:" + input.id, async () => {
    const current = await service.retrieveOrderEmail(input.id)
    if (current.order_id !== input.order_id) throw new MedusaError(MedusaError.Types.NOT_FOUND, "Notification not found")
    if (current.state === "sent") return
    if (current.state === "sending" || current.state === "uncertain") {
      if (input.resolution === "retry") throw new MedusaError(MedusaError.Types.CONFLICT, "Reconcile uncertain delivery before retrying")
      await service.updateOrderEmails({ id: current.id, state: input.resolution === "confirmed_delivered" ? "sent" : "failed", max_attempts: current.attempts + 3, next_attempt_at: null, last_error: null })
    } else await service.updateOrderEmails({ id: current.id, max_attempts: current.attempts + 3, next_attempt_at: null })
  })
  await deliverOrderEmail(container, input.id)
  return new StepResponse({ queued: true })
})
export const retryOrderEmailWorkflow = createWorkflow("retry-order-email", (input: Input) => new WorkflowResponse(retryEmail(input)))
