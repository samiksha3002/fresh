import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Container, Heading, Button, Input, Text, Checkbox } from "@medusajs/ui"
import type { DetailWidgetProps, AdminOrder } from "@medusajs/framework/types"
import { useEffect, useState } from "react"

type Email = { id: string; audience: string; state: string; attempts: number }
const PayLaterOrder = ({ data: order }: DetailWidgetProps<AdminOrder>) => {
  const [rows, setRows] = useState<Email[]>([])
  const [reference, setReference] = useState("")
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const manual = order.metadata?.checkout_payment_mode === "pay_later"
  const base = "/admin/pay-later/orders/" + order.id
  const load = () => fetch(base + "/notifications", { credentials: "include" }).then(r => r.json()).then(data => setRows(data.notifications || [])).catch(() => setMessage("Could not load email status"))
  useEffect(() => { if (manual) void load() }, [order.id, manual])
  if (!manual) return null
  const paid = order.payment_status === "captured"
  async function action(path: string, body: object) {
    setBusy(true); setMessage("")
    try {
      const response = await fetch(base + path, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      if (!response.ok) throw new Error("Action failed. Refresh the order and check its current status.")
      setMessage("Saved. Refresh the order to see its updated payment state.")
      await load()
    } catch (error) { setMessage((error as Error).message) }
    finally { setBusy(false) }
  }
  return <Container className="space-y-4">
    <Heading level="h2">Pay Later — {paid ? "Payment recorded" : "Awaiting Payment"}</Heading>
    <Text>Customer notes: {String(order.metadata?.customer_notes || "None")}</Text>
    {!paid && order.status !== "canceled" && <div className="space-y-3">
      <Text>Use only after verifying receipt in your bank or payment records. This records payment and never charges the customer.</Text>
      <Input aria-label="External payment reference" placeholder="External payment reference" value={reference} onChange={event => setReference(event.target.value)} maxLength={150} />
      <label className="flex gap-2"><Checkbox checked={verified} onCheckedChange={value => setVerified(value === true)} />I verified that the full order amount was received.</label>
      <Button disabled={busy || !verified || reference.trim().length < 3} onClick={() => action("/record-payment", { verified: true, reference })}>Record verified payment</Button>
    </div>}
    <Heading level="h3">Order email delivery</Heading>
    {rows.map(row => <div key={row.id} className="flex flex-wrap items-center gap-3">
      <Text>{row.audience}: {row.state} ({row.attempts} attempts)</Text>
      {row.state === "failed" && <Button size="small" disabled={busy} onClick={() => action("/notifications", { id: row.id, resolution: "retry" })}>Retry failed email</Button>}
      {row.state === "uncertain" && <><Text>Check the recipient inbox or Hostinger logs before choosing:</Text><Button size="small" disabled={busy} onClick={() => action("/notifications", { id: row.id, resolution: "confirmed_delivered" })}>Confirmed delivered</Button><Button size="small" disabled={busy} onClick={() => action("/notifications", { id: row.id, resolution: "confirmed_not_delivered" })}>Confirmed not delivered ? retry</Button></>}
    </div>)}
    <p role="status">{message}</p>
  </Container>
}
export default PayLaterOrder
export const config = defineWidgetConfig({ zone: "order.details.side.after" })
