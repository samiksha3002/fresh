export const BUSINESS_EMAIL = "koveatouchofficial@gmail.com"

type Row = [label: string, value: string | number | null | undefined]

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

// The recipient is always the business inbox. The sender is left to the email
// provider, which owns sender verification. Rendered content is sent instead of
// a provider template ID, so no template has to exist in the email provider.
export const businessNotification = (
  template: string,
  subject: string,
  rows: Row[]
) => {
  const filled = rows.filter(([, value]) => value !== undefined && value !== null && value !== "")
  return {
    to: BUSINESS_EMAIL,
    channel: "email",
    template,
    content: {
      subject,
      text: filled.map(([label, value]) => `${label}: ${value}`).join("\n"),
      html: `<h2>${escapeHtml(subject)}</h2>${filled
        .map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong><br>${escapeHtml(String(value)).replace(/\r?\n/g, "<br>")}</p>`)
        .join("")}`,
    },
  }
}
