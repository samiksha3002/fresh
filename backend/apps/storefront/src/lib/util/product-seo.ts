import { marketName } from "./market-name"
import productIntros from "./product-intros.json"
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

// Conditions, drug actions and clinical wording stay out of snippets. This is
// deliberately broad: a neutral line is better than an unapproved claim.
// "Acne-prone" and "blemish-prone" describe a skin type, so they are allowed.
const medicalClaim = new RegExp([
  "(?:acne|blemish(?:es)?)(?!-prone)", "breakouts?", "pimples?", "(?:anti-?)?dandruff",
  "hair[ -]?(?:fall|loss|growth|thinning)", "regrow\\w*", "grow(?:th)? of hair", "thinning", "baldness", "alopecia",
  "(?:hyper)?pigment\\w*", "discolou?ration", "dark (?:spots?|marks?)", "fad(?:e|es|ing)", "freckles", "melasma", "redness",
  "(?:anti-?)?inflam\\w*", "itch\\w*", "eczema", "psoriasis", "\\w*dermatitis", "scar(?:s|ring)?", "lice", "scabies",
  "(?:anti)?fung\\w*", "\\w*bacteria\\w*", "infections?",
  "treat(?:s|ed|ing|ments?)?", "heal(?:s|ed|ing)?", "cur(?:e|es|ed|ing)", "reliev\\w*", "kills?",
  "clinical\\w*", "medicat\\w*", "medicines?", "prescri\\w*", "rx", "supplements?",
].map(term => `\\b${term}\\b`).join("|"), "i")

// Distinctive catalog brands, checked against other brands' product copy.
const brands = [
  "ANUA", "Beauty of Joseon", "Be ?Bodywise", "Benton", "Benzac", "Biore", "celimax", "Centellian ?24", "CeraVe",
  "Cos De BAHA", "COSRX", "Differin", "Dr\\.? Althea", "Dr\\.? Melaxin", "Dr\\.? Sheth's", "Fixderma", "Goodal",
  "haruharu", "IMAGE Skincare", "Isntree", "JUMISO", "Kiehl's", "La Roche[- ]Posay", "L'Oreal", "Mamaearth",
  "medicube", "Minimalist", "Naturium", "Neutrogena", "NIVEA", "Nizoral", "PanOxyl", "Pilgrim", "RoC", "Sebamed",
  "Selsun", "SKIN1004", "SkinCeuticals", "SOME BY MI", "Stridex", "Supergoop", "The Derma Co", "The Ordinary",
  "TOCOBO", "Torriden", "Vaseline", "WishCare",
].map(name => new RegExp(`\\b${name}\\b`, "i"))
const plainText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'")

function unsuitable(text: string, title: string) {
  const copy = plainText(text)
  const name = plainText(title)
  // The product's own name is not a claim, and the neutral line repeats it.
  const claims = copy.toLowerCase().replace(name.toLowerCase().trim(), "")
  return medicalClaim.test(claims) || brands.some(brand => brand.test(copy) && !brand.test(name))
}

// Keeps the neutral line different in each market, like the prices it refers to.
const marketDetails: Readonly<Record<string, string>> = {
  us: " See available sizes, current USD price and US delivery information.",
  gb: " See available sizes, current GBP price and UK delivery information.",
  au: " See available sizes, current AUD price and Australian delivery information.",
}

// Reuse only text already shown on the product page; never generate claims.
export function productMetaDescription(title: string, description?: string | null, countryCode?: string) {
  const shop = `Shop ${title.replace(/[\s.:…]+$/, "")} at Kovea Touch.`
  const details = countryCode && Object.prototype.hasOwnProperty.call(marketDetails, countryCode)
    ? marketDetails[countryCode] : " See available sizes, current price and delivery information."
  const fallback = shop.length + details.length <= MAX_DESCRIPTION ? shop + details : shop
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
  if (text.length <= MAX_DESCRIPTION) return unsuitable(text, title) ? fallback : text
  const cut = text.slice(0, MAX_DESCRIPTION)
  // Ignore list numbers such as "1." when looking for a sentence end.
  const sentence = cut.match(/^.{69,}[a-z)%+][.!?](?= )/i)
  const snippet = sentence ? sentence[0] : `${cut.slice(0, MAX_DESCRIPTION - 1).replace(/[\s,;:]+\S*$/, "")}…`
  return unsuitable(snippet, title) ? fallback : snippet
}

// Imported titles lost some spaces ("Oil200ml", "Pads70Pads") and do not name the
// market, so three regional pages shared one title. Product names that really
// are written without a space keep their spelling.
function importedTitle(title: string, countryCode: string) {
  return title
    .replace(/([a-z%])(?<!Atobarrier|Centellian)(\d)/g, "$1 $2")
    .replace(/(\d)(Pads)\b/g, "$1 $2")
    .replace(/\| Kovea Touch$/, `| ${marketName(countryCode)}`)
}

// A short, checked line shown under the product name. It says what the product
// is in the words shoppers search for, which many catalog descriptions leave out.
export function getProductIntro(handle?: string | null) {
  const intros: Readonly<Record<string, string>> = productIntros
  return handle && Object.prototype.hasOwnProperty.call(intros, handle) ? intros[handle] : undefined
}

// Exact handles and country codes only. Unreviewed products use their own copy.
export function getProductSeo(handle: string, countryCode: string, productTitle: string, productDescription?: string | null, metadata?: Record<string, unknown> | null): SeoCopy {
  const countries = Object.prototype.hasOwnProperty.call(approvedSeo, handle)
    ? approvedSeo[handle] : undefined
  const approved = countries && Object.prototype.hasOwnProperty.call(countries, countryCode)
    ? countries[countryCode] : undefined

  const title = metadata?.seo_title
  const description = metadata?.seo_description
  const verified = metadata?.rs_source_product_id && metadata?.rs_publication_content_verified === true &&
    typeof title === "string" && title.length >= 15 && title.length <= 90 && !/[<>\r\n]/.test(title) &&
    typeof description === "string" && description.length >= 50 && description.length <= 160 && !/[<>\r\n]/.test(description) &&
    !unsuitable(title + " " + description, productTitle.replace(/\bSKIN\s+1004\b/gi, "SKIN1004"))
      ? { title: importedTitle(title, countryCode), description } : undefined
  return approved || verified || {
    title: `${productTitle} | ${marketName(countryCode)}`,
    description: productMetaDescription(productTitle, productDescription, countryCode),
  }
}
