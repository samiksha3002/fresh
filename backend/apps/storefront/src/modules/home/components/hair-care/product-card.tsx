"use client"

import Image from "next/image"
import { useState } from "react"
import { useParams } from "next/navigation"
import { addToCart } from "@lib/data/cart"
import { cartEcommerceData, trackEcommerce } from "@lib/util/ecommerce"
import {
  productImages,
  variantAvailable,
  conciseDescription,
  ShowcaseProduct,
} from "@lib/util/catalog-discovery"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export default function HairProductCard({
  product,
}: {
  product: ShowcaseProduct
}) {
  const { countryCode } = useParams<{ countryCode: string }>()
  const variants = product.variants || []
  const [variantId, setVariantId] = useState(
    () => variants.find(variantAvailable)?.id || variants[0]?.id
  )
  const variant = variants.find((item) => item.id === variantId)
  const images = productImages(product)
  const [image, setImage] = useState(0)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState("")
  const price = variant?.calculated_price
  const available = !!variant && variantAvailable(variant)

  async function add() {
    if (!variant || !available || adding) return
    setAdding(true)
    setMessage("")
    try {
      const cart = await addToCart({
        variantId: variant.id,
        quantity: 1,
        countryCode,
      })
      trackEcommerce("add_to_cart", cartEcommerceData(cart, variant.id, 1))
      setMessage("Added to your cart")
    } catch {
      setMessage("Unable to add this item. Please try again.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <article
      data-testid="hair-product-card"
      className="flex h-full flex-col border border-[#ded8cf] bg-white"
    >
      <div className="relative aspect-[4/5] bg-[#faf9f6]">
        <LocalizedClientLink
          href={`/products/${product.handle}`}
          className="absolute inset-0"
          aria-label={product.title}
        >
          {images[image] ? (
            <Image
              src={images[image]}
              alt={`${product.title}${
                images.length > 1
                  ? ` — image ${image + 1} of ${images.length}`
                  : ""
              }`}
              fill
              sizes="(max-width: 767px) 82vw, (max-width: 1023px) 45vw, 300px"
              className="object-contain"
            />
          ) : (
            <span className="flex h-full items-center justify-center text-sm">
              Image unavailable
            </span>
          )}
        </LocalizedClientLink>
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label={`Previous image of ${product.title}`}
              onClick={() =>
                setImage((image + images.length - 1) % images.length)
              }
              className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#ded8cf] bg-white text-xl"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label={`Next image of ${product.title}`}
              onClick={() => setImage((image + 1) % images.length)}
              className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#ded8cf] bg-white text-xl"
            >
              ›
            </button>
            <div
              className="absolute bottom-0 left-0 flex w-full justify-center"
              aria-label="Product images"
            >
              {images.map((url, index) => (
                <button
                  type="button"
                  key={url}
                  aria-label={`Show image ${index + 1} of ${product.title}`}
                  aria-pressed={index === image}
                  onClick={() => setImage(index)}
                  className="flex h-11 w-8 items-center justify-center"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      index === image ? "bg-[#302b27]" : "bg-[#b8aca0]"
                    }`}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <LocalizedClientLink
          href={`/products/${product.handle}`}
          className="min-h-12 text-sm font-medium leading-6 text-[#302b27] hover:underline"
        >
          {product.title}
        </LocalizedClientLink>
        <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[#766d62]">
          {conciseDescription(product.description)}
        </p>
        <div className="mt-4 flex-1">
          <label className="block text-[10px] uppercase tracking-[0.14em] text-[#766d62]">
            Available size / option
            <select
              aria-label={`Size for ${product.title}`}
              value={variantId || ""}
              onChange={(event) => {
                setVariantId(event.target.value)
                setMessage("")
              }}
              disabled={adding || !variants.length}
              className="mt-2 w-full border border-[#ded8cf] bg-white p-2 text-xs normal-case tracking-normal text-[#302b27]"
            >
              {!variants.length && <option value="">Unavailable</option>}
              {variants.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                  disabled={!variantAvailable(item)}
                >
                  {item.options?.map((option) => option.value).join(" / ") ||
                    item.title ||
                    "Standard"}
                  {!variantAvailable(item) ? " — unavailable" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="my-4 text-sm font-medium" data-testid="hair-price">
          {typeof price?.calculated_amount === "number" && price.currency_code
            ? new Intl.NumberFormat(
                countryCode === "gb"
                  ? "en-GB"
                  : countryCode === "au"
                  ? "en-AU"
                  : "en-US",
                { style: "currency", currency: price.currency_code }
              ).format(price.calculated_amount)
            : "Price unavailable"}
        </p>
        <button
          type="button"
          onClick={add}
          disabled={!available || adding}
          data-testid="hair-add-to-cart"
          className="min-h-11 w-full border border-[#302b27] bg-[#302b27] px-3 py-3 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#67513f] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {adding ? "Adding…" : available ? "Add to cart" : "Out of stock"}
        </button>
        <p
          role="status"
          className="mt-2 min-h-5 text-xs leading-5 text-[#67513f]"
        >
          {message}
        </p>
      </div>
    </article>
  )
}
