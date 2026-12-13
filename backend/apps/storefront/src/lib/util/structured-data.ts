import { CANONICAL_ORIGIN, buildCanonicalUrl } from "./canonical-url"

// Identity is established by the storefront name, canonical origin and public logo.
export const organization = {
  "@type": "Organization", "@id": `${CANONICAL_ORIGIN}/#organization`,
  name: "Kovea Touch", url: CANONICAL_ORIGIN,
  logo: `${CANONICAL_ORIGIN}/brownlogo.png`,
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
