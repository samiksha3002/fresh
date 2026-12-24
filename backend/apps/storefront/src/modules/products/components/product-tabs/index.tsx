"use client"

import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useMemo } from "react"

type ProductTabsProps = {
  product: HttpTypes.StoreProduct
}

type Tab = {
  id: string
  label: string
  content: React.ReactNode
}

type ParsedSections = {
  description: string
  ingredients: string
  benefits: string
  howToUse: string
}

const SECTION_LABELS = {
  description: "Description",
  benefits: "Key Benefits",
  "how-to-use": "How to Use",
  ingredients: "Ingredients",
} as const

/**
 * Recognizes headings such as:
 * Description:
 * Benefits:
 * How to use:
 * Ingredients:
 *
 * Supports headings on separate lines or inline after existing text.
 */
function parseProductDescription(description?: string | null): ParsedSections {
  const result: ParsedSections = {
    description: "",
    ingredients: "",
    benefits: "",
    howToUse: "",
  }

  const text = (description || "").replace(/\r\n?/g, "\n").trim()

  if (!text) return result

  const headingAliases: Record<string, keyof ParsedSections> = {
    description: "description",
    "product description": "description",
    "about the product": "description",
    benefits: "benefits",
    "key benefits": "benefits",
    "product benefits": "benefits",
    "how to use": "howToUse",
    "how to apply": "howToUse",
    directions: "howToUse",
    "directions for use": "howToUse",
    usage: "howToUse",
    "usage instructions": "howToUse",
    ingredients: "ingredients",
    "key ingredients": "ingredients",
    "ingredient list": "ingredients",
    "full ingredients": "ingredients",
  }

  const aliases = Object.keys(headingAliases)
    .sort((a, b) => b.length - a.length)
    .map((heading) => heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")

  // A heading is recognized when it is on its own line,
  // or when it is explicitly written with a colon.
  const headingRegex = new RegExp(
    `(?:^|\\n)[\\t ]*(?:#{1,6}[\\t ]*)?(${aliases})[\\t ]*:?[\\t ]*(?=\\n|$)|[\\t ]+(${aliases})[\\t ]*:[\\t ]*`,
    "gi"
  )

  const matches = Array.from(text.matchAll(headingRegex))

  if (!matches.length) {
    result.description = text
    return result
  }

  let cursor = 0
  let currentSection: keyof ParsedSections = "description"

  for (const match of matches) {
    const start = match.index ?? 0
    const headingText = (match[1] || match[2] || "").trim().toLowerCase()

    const sectionKey = headingAliases[headingText]
    if (!sectionKey) continue

    // Keep the content before this heading in the previous section.
    const precedingContent = text.slice(cursor, start).trim()

    if (precedingContent) {
      result[currentSection] = [result[currentSection], precedingContent]
        .filter(Boolean)
        .join("\n\n")
        .trim()
    }

    currentSection = sectionKey
    cursor = start + match[0].length
  }

  const remaining = text.slice(cursor).trim()

  if (remaining) {
    result[currentSection] = [result[currentSection], remaining]
      .filter(Boolean)
      .join("\n\n")
      .trim()
  }

  return result
}

/**
 * Formats paragraphs and bullet points.
 */
const ProductText = ({ content }: { content: string }) => {
  const blocks = content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)

  return (
    <div className="space-y-4">
      {blocks.map((block, index) => {
        const lines = block
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)

        const isBulletList = lines.every((line) => /^[-•*]\s*/.test(line))

        if (isBulletList) {
          return (
            <ul
              key={index}
              className="list-disc space-y-2 pl-5 marker:text-[#96745c]"
            >
              {lines.map((line, lineIndex) => (
                <li
                  key={lineIndex}
                  className="text-[14px] leading-7 text-[#625b55] md:text-[15px]"
                >
                  {line.replace(/^[-•*]\s*/, "")}
                </li>
              ))}
            </ul>
          )
        }

        return (
          <p
            key={index}
            className="whitespace-pre-line text-[14px] leading-7 text-[#625b55] md:text-[15px]"
          >
            {block}
          </p>
        )
      })}
    </div>
  )
}

/**
 * Additional product details from Medusa.
 */
const ProductDetails = ({ product }: ProductTabsProps) => {
  const details = [
    { label: "Material", value: product.material },
    { label: "Country of origin", value: product.origin_country },
    { label: "Type", value: product.type?.value },
    {
      label: "Weight",
      value: product.weight ? `${product.weight} g` : null,
    },
    {
      label: "Dimensions",
      value:
        product.length && product.width && product.height
          ? `${product.length}L × ${product.width}W × ${product.height}H`
          : null,
    },
  ].filter((item) => item.value != null && item.value !== "")

  if (!details.length) return null

  return (
    <div className="mt-8 border-t border-black/[0.07] pt-6">
      <p className="mb-5 text-[10px] uppercase tracking-[0.18em] text-[#9a9088]">
        Product details
      </p>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {details.map((detail) => (
          <div key={detail.label}>
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#9a9088]">
              {detail.label}
            </p>
            <p className="mt-1 text-[14px] text-[#4f4944]">{detail.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Shipping and returns tab.
 */
const ShippingInfoTab = () => (
  <div className="space-y-4 text-sm leading-7 text-[#625b55]">
    <p>
      Shipping charges and available delivery options are shown at checkout.
      Delivery estimates depend on item availability and your selected shipping
      option.
    </p>
    <p>
      Most new, unopened items may be returned within 30 days of delivery,
      subject to our refund policy. Contact our team with your order number to
      request a return.
    </p>
    <div className="flex flex-wrap gap-5">
      <LocalizedClientLink
        href="/shipping-policy"
        className="underline underline-offset-4"
      >
        Shipping policy
      </LocalizedClientLink>
      <LocalizedClientLink
        href="/refund-policy"
        className="underline underline-offset-4"
      >
        Refund policy
      </LocalizedClientLink>
    </div>
  </div>
)

const ProductTabs = ({ product }: ProductTabsProps) => {
  const parsed = useMemo(
    () => parseProductDescription(product.description),
    [product.description]
  )

  const tabs = useMemo(() => {
    const items: Tab[] = []

    if (parsed.description.trim()) {
      items.push({
        id: "description",
        label: SECTION_LABELS.description,
        content: (
          <div>
            <ProductText content={parsed.description} />
            <ProductDetails product={product} />
          </div>
        ),
      })
    }

    if (parsed.benefits.trim()) {
      items.push({
        id: "benefits",
        label: SECTION_LABELS.benefits,
        content: <ProductText content={parsed.benefits} />,
      })
    }

    if (parsed.howToUse.trim()) {
      items.push({
        id: "how-to-use",
        label: SECTION_LABELS["how-to-use"],
        content: <ProductText content={parsed.howToUse} />,
      })
    }

    if (parsed.ingredients.trim()) {
      items.push({
        id: "ingredients",
        label: SECTION_LABELS.ingredients,
        content: <ProductText content={parsed.ingredients} />,
      })
    }

    items.push({
      id: "shipping",
      label: "Shipping & Returns",
      content: <ShippingInfoTab />,
    })

    return items
  }, [parsed, product])

  return (
    <section
      aria-label="Product information"
      className="border-t border-[#ded6cd]"
    >
      <div className="py-8">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#96745c]">
          A closer look
        </p>
        <h2 className="mt-2 font-serif text-3xl text-[#2b2724]">
          The details, thoughtfully considered.
        </h2>
      </div>
      {tabs.map((tab, index) => (
        <details
          key={tab.id}
          open={index === 0}
          className="group border-b border-[#ded6cd] py-5"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-[#2b2724] [&::-webkit-details-marker]:hidden">
            {tab.label}
            <span
              aria-hidden="true"
              className="text-xl font-light group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <div id={`product-panel-${tab.id}`} className="max-w-4xl pt-5 pb-2">
            {tab.content}
          </div>
        </details>
      ))}
    </section>
  )
}

export default ProductTabs
