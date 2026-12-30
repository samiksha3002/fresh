import { CANONICAL_ORIGIN, buildCanonicalUrl } from "./canonical-url"
import { businessContact } from "../business-contact"

// Identity is established by the storefront name, canonical origin and public logo.
export const organization = {
  "@type": "Organization", "@id": `${CANONICAL_ORIGIN}/#organization`,
  name: "Kovea Touch", alternateName: ["KoveaTouch", "koveatouch.com"], url: CANONICAL_ORIGIN,
  description: "Kovea Touch is an online skincare and hair care store based in Nagpur, India. It sells products from many skincare and hair care brands and delivers to the United States, the United Kingdom and Australia.",
  // The About page says "Est. 2021".
  foundingDate: "2021",
  logo: `${CANONICAL_ORIGIN}/brownlogo.png`,
  email: businessContact.email,
  telephone: businessContact.telephone,
  sameAs: [businessContact.instagram, businessContact.facebook],
  address: { "@type": "PostalAddress", streetAddress: "Madhavbhag Building, Opposite D-Mart, Shree Krishna Nagar", addressLocality: "Nagpur", addressRegion: "Maharashtra", postalCode: "440024", addressCountry: "IN" },
  contactPoint: [{ "@type": "ContactPoint", contactType: "customer support", email: businessContact.email, telephone: businessContact.telephone, areaServed: ["US", "GB", "AU"], availableLanguage: ["English"] }],
  // Repeats the Refund Policy page. Keep the two the same.
  hasMerchantReturnPolicy: {
    "@type": "MerchantReturnPolicy", applicableCountry: ["US", "GB", "AU"], returnPolicyCountry: "IN",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 30,
    itemCondition: "https://schema.org/NewCondition", refundType: "https://schema.org/FullRefund",
    itemDefectReturnFees: "https://schema.org/FreeReturn", merchantReturnLink: `${CANONICAL_ORIGIN}/us/refund-policy`,
  },
}

// Tells search engines which name to show for the site. "Kovea" alone is an
// unrelated camping equipment brand, so it is not listed as another name.
export const website = {
  "@type": "WebSite", "@id": `${CANONICAL_ORIGIN}/#website`,
  name: organization.name, alternateName: organization.alternateName, url: `${CANONICAL_ORIGIN}/`,
  inLanguage: "en", publisher: { "@id": organization["@id"] },
}

export function articleAuthor(name: string) {
  const normalized = name.trim().toLowerCase()
  if (normalized === "kovea touch") return organization
  if (["kovea editorial", "kovea touch team", "kovea touch editorial team"].includes(normalized)) {
    return { "@type": "Organization", name: name.trim(), parentOrganization: { "@id": organization["@id"] } }
  }
  return { "@type": "Person", name }
}

export function breadcrumbs(countryCode: string, items: { name: string; segments: string[] }[]) {
  return {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", segments: [] }, ...items].map((item, index) => ({
      "@type": "ListItem", position: index + 1, name: item.name,
      item: buildCanonicalUrl({ countryCode, segments: item.segments }),
    })),
  }
}
