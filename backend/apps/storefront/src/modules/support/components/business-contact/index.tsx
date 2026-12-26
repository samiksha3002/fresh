import { businessContact as contact } from "@lib/business-contact"

export default function BusinessContact() {
  return <address className="not-italic space-y-2 text-sm leading-6 break-words">
    <p><a className="underline" href={`mailto:${contact.email}`}>{contact.email}</a></p>
    <p><a className="underline" href={`tel:${contact.telephone}`}>{contact.phone}</a></p>
    <p>{contact.address}</p>
  </address>
}
