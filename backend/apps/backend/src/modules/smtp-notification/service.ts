import { AbstractNotificationProviderService, MedusaError } from "@medusajs/framework/utils"
import type { NotificationTypes } from "@medusajs/framework/types"
import nodemailer, { type Transporter } from "nodemailer"

type Options = { host: string; port: number; user: string; password: string; from: string }

class SmtpNotificationProviderService extends AbstractNotificationProviderService {
  static identifier = "smtp"
  private readonly from: string
  private readonly transporter: Transporter

  constructor(_: Record<string, unknown>, options: Options) {
    super()
    this.from = options.from
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.port === 465,
      requireTLS: true,
      auth: { user: options.user, pass: options.password },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    })
  }

  async send(
    notification: NotificationTypes.ProviderSendNotificationDTO
  ): Promise<NotificationTypes.ProviderSendNotificationResultsDTO> {
    const { content, provider_data: providerData } = notification
    if (!content?.subject || !(content.html || content.text)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Email content is required")
    }
    const replyTo = providerData?.reply_to
    const deliveryKey = (notification as NotificationTypes.ProviderSendNotificationDTO & { idempotency_key?: string }).idempotency_key
    try {
      const result = await this.transporter.sendMail({
        from: notification.from?.trim() || this.from,
        to: notification.to,
        replyTo: typeof replyTo === "string" ? { name: "", address: replyTo } : undefined,
        messageId: deliveryKey?.startsWith("pay-later:") ? "<" + deliveryKey.replace(/[^a-zA-Z0-9:-]/g, "") + "@koveatouch.com>" : undefined,
        subject: content.subject,
        text: content.text,
        html: content.html,
      })
      return { id: result.messageId }
    } catch (error) {
      // The code identifies the cause without exposing credentials or message content.
      const code = (error as { code?: string }).code ?? "UNKNOWN"
      throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE,  "SMTP delivery failed: " + code + ":" + String((error as { command?: string }).command || "").replace(/[^A-Z]/g, "") + ":" + Number((error as { responseCode?: number }).responseCode || 0))
    }
  }
}

export default SmtpNotificationProviderService
