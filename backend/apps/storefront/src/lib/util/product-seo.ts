import regionalProductSeo from "./regional-product-seo.json"

type SeoCopy = Readonly<{ title: string; description: string }>

const approvedSeo: Readonly<Record<string, Readonly<Record<string, SeoCopy>>>> = regionalProductSeo

const MAX_DESCRIPTION = 155
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "")
// Catalog text uses these as section labels rather than copy.
const label = /^(?:(?:product )?description|about(?: the product)?|(?:key )?(?:features|benefits)(?: ?(?:&|and) ?benefits)?|product benefits)\s*(?::|-|$)\s*/i
const nonCopy = /^(?:legal disclaimer|disclaimer|note|quantity|size|how to (?:use|apply)|directions(?: for use)?|usage(?: instructions)?|(?:key |full )?ingredients?(?: list)?)\s*(?::|$)/i

// Some catalog copy mixes Hindi and English; keep it out of English snippets.
const mixedLanguage = /\b(?:karta|karti|karte|karke|hai|aur|ke liye)\b/i

// Reuse only text already shown on the product page; never generate claims.
export function productMetaDescription(title: string, description?: string | null) {
  const fallback = `Shop ${title.replace(/[\s.:…]+$/, "")} at Kovea Touch. See available sizes, current price and delivery information.`
  const sentences: string[] = []
  let skipping = false
  for (const raw of (description || "").replace(/<[^>]*>/g, " ").split(/\r?\n/)) {
    let line = raw.replace(/^[\s#*•-]+/, "").replace(/[\s*]+/g, " ").replace(/^.*\babout the product:\s*/i, "").trim()
    while (label.test(line)) {
      line = line.replace(label, "")
      skipping = false
    }
    // Later sections are instructions, ingredient lists or legal text.
    if (nonCopy.test(line)) {
      if (sentences.length) break
      skipping = true
    }
    if (skipping) continue
    line = line.replace(/\s*legal disclaimer:.*$/i, "").trim()
    if (!line || normalize(title).includes(normalize(line))) continue
    sentences.push(/[.!?…:]$/.test(line) ? line : `${line}.`)
  }
  const text = sentences.join(" ")
  if (text.length < 50 || mixedLanguage.test(text)) return fallback
  if (text.length <= MAX_DESCRIPTION) return text
  const cut = text.slice(0, MAX_DESCRIPTION)
  // Ignore list numbers such as "1." when looking for a sentence end.
  const sentence = cut.match(/^.{69,}[a-z)%+][.!?](?= )/i)
  return sentence ? sentence[0] : `${cut.slice(0, MAX_DESCRIPTION - 1).replace(/[\s,;:]+\S*$/, "")}…`
}

// Exact handles and country codes only. Unreviewed products use their own copy.
export function getProductSeo(handle: string, countryCode: string, productTitle: string, productDescription?: string | null): SeoCopy {
  const countries = Object.prototype.hasOwnProperty.call(approvedSeo, handle)
    ? approvedSeo[handle] : undefined
  const approved = countries && Object.prototype.hasOwnProperty.call(countries, countryCode)
    ? countries[countryCode] : undefined

  return approved || {
    title: `${productTitle} | Kovea Touch`,
    description: productMetaDescription(productTitle, productDescription),
  }
}
