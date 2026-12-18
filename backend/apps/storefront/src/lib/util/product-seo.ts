import regionalProductSeo from "./regional-product-seo.json"

type SeoCopy = Readonly<{ title: string; description: string }>

const approvedSeo: Readonly<Record<string, Readonly<Record<string, SeoCopy>>>> = regionalProductSeo

// Exact handles and country codes only. Unreviewed products retain their fallback.
export function getProductSeo(handle: string, countryCode: string, productTitle: string): SeoCopy {
  const countries = Object.prototype.hasOwnProperty.call(approvedSeo, handle)
    ? approvedSeo[handle] : undefined
  const approved = countries && Object.prototype.hasOwnProperty.call(countries, countryCode)
    ? countries[countryCode] : undefined

  return approved || {
    title: `${productTitle} | Kovea Touch`,
    description: productTitle,
  }
}
