import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { Modules } from "@medusajs/framework/utils"
import type { INotificationModuleService } from "@medusajs/framework/types"
import { businessNotification } from "../lib/business-contact"

export const enquirySubjects = {
  enquiry: "New customer enquiry",
  support: "New order support request",
  return: "New return or refund request",
  consultation: "New consultation request",
  newsletter: "New newsletter or welcome offer request",
}

export type BusinessEnquiry = {
  name: string
  email: string
  phone?: string
  message: string
  kind: keyof typeof enquirySubjects
  orderNumber?: string
  concern?: string
  preferredTime?: string
}

const sendBusinessEnquiry = createStep("send-business-enquiry", async (input: BusinessEnquiry, { container }) => {
  const notifications = container.resolve<INotificationModuleService>(Modules.NOTIFICATION)
  // Rejects when no email provider is configured or the provider refuses the message.
  await notifications.createNotifications(
    businessNotification("business-enquiry", enquirySubjects[input.kind], [
      ["Name", input.name],
      ["Email", input.email],
      ["Phone", input.phone],
      ["Order number", input.orderNumber],
      ["Concern", input.concern],
      ["Preferred time", input.preferredTime],
      ["Message", input.message],
    ], input.email)
  )
  return new StepResponse({ delivered: true })
})

export const sendBusinessEnquiryWorkflow = createWorkflow(
  "send-business-enquiry-workflow",
  (input: BusinessEnquiry) => new WorkflowResponse(sendBusinessEnquiry(input))
)
