import { BUSINESS_EMAIL } from "./business-contact"

const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, character => "&#" + character.charCodeAt(0) + ";")
export const orderReference = (order: any) => "KT-" + order.display_id
export function orderEmailContent(order: any, audience: "business" | "customer") {
  const money = (value: unknown) => new Intl.NumberFormat("en", { style: "currency", currency: order.currency_code }).format(Number(value || 0))
  const address = (value: any) => value ? [value.first_name + " " + (value.last_name || ""), value.address_1, value.address_2, value.city, value.province, value.postal_code, value.country_code?.toUpperCase(), value.phone].filter(Boolean).join(", ") : "Same as shipping"
  const reference = orderReference(order)
  const subject = audience === "business" ? "New Order Received \u2014 " + reference + " \u2014 Payment Pending" : "Thank you for your order \u2014 " + reference + " \u2014 Awaiting Payment"
  const rows = [
    ["Order reference", reference], ["Created", new Date(order.created_at).toISOString()],
    ["Customer", [order.shipping_address?.first_name, order.shipping_address?.last_name].filter(Boolean).join(" ")],
    ["Email", order.email], ["Phone / WhatsApp", order.shipping_address?.phone],
    ["Shipping address", address(order.shipping_address)],
    ...(audience === "business" ? [["Billing address", address(order.billing_address)]] : []),
    ["Products", order.items.map((item: any) => [item.title || item.product_title, "SKU: " + (item.variant_sku || "â€”"), "Variant / size: " + (item.variant_title || "Standard"), "Quantity: " + item.quantity, "Unit price: " + money(item.unit_price), "Line total: " + money(item.total)].join(" | ")).join("\n")],
    ["Subtotal", money(order.item_subtotal)], ["Discounts", money(order.discount_total)],
    ["Shipping", money(order.shipping_subtotal)], ["Taxes", money(order.tax_total)],
    ["Total", money(order.total) + " " + order.currency_code.toUpperCase()],
    ["Delivery method", order.shipping_methods.map((method: any) => method.name).join(", ")],
    ["Customer notes", order.metadata?.customer_notes || "None"], ["Payment status", "Awaiting Payment"],
  ]
  const explanation = "Our team will contact you to confirm your order and arrange payment. Order submission is not payment confirmation or dispatch confirmation."
  const adminLink = new URL("/app/orders/" + encodeURIComponent(order.id), process.env.MEDUSA_BACKEND_URL || "https://fresh-rmed.onrender.com").toString()
  const closing = "Kovea Touch | " + BUSINESS_EMAIL + " | +91 93074 68847 | https://www.koveatouch.com"
  return {
    to: audience === "business" ? BUSINESS_EMAIL : order.email,
    channel: "email", template: "pay-later-order-" + audience,
    provider_data: { reply_to: audience === "business" ? order.email : BUSINESS_EMAIL },
    content: {
      subject,
      text: [audience === "customer" ? "Thank you! Your order has been received." : subject, ...rows.map(([label, value]) => label + ": " + value), explanation, audience === "business" ? "Medusa Admin (sign-in required): " + adminLink : "", closing].filter(Boolean).join("\n\n"),
      html: '<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#2b2724"><div style="padding:24px;background:#f2ece5;letter-spacing:3px">KOVEA TOUCH</div><div style="padding:24px"><h1 style="font-size:24px">' + (audience === "customer" ? "Thank you! Your order has been received." : escape(subject)) + '</h1><table style="border-collapse:collapse;width:100%">' + rows.map(([label, value]) => '<tr><th style="text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #eee">' + escape(label) + '</th><td style="padding:10px;border-bottom:1px solid #eee;white-space:pre-line">' + escape(value) + '</td></tr>').join("") + '</table><p>' + escape(explanation) + '</p>' + (audience === "business" ? '<p><a href="' + escape(adminLink) + '">Open order in Medusa Admin (sign-in required)</a></p>' : "") + '<p>' + escape(closing) + '</p></div></div>',
    },
  }
}
