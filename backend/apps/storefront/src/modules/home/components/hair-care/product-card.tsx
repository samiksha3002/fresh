"use client"

import Image from "next/image"
import styles from "@modules/products/components/product-preview/styles.module.css"
import { useState } from "react"
import { useParams } from "next/navigation"
import { ADDED, addProblem, addToCart } from "@lib/util/add-to-cart"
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
      if (cart)
        trackEcommerce("add_to_cart", cartEcommerceData(cart, variant.id, 1))
      setMessage(ADDED)
    } catch (error) {
      setMessage(addProblem(error))
    } finally {
      setAdding(false)
    }
  }

  return (
    <article
      data-testid="hair-product-card"
      className={styles.card}
    >
      <div className={styles.media}>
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
      <div className={styles.details}>
        <LocalizedClientLink
          href={`/products/${product.handle}`}
          className={styles.title}
        >
          {product.title}
        </LocalizedClientLink>
        <p className={styles.description}>
          {conciseDescription(product.description)}
        </p>
        <div className={styles.options}>
          <label className={styles.optionLabel}>
            Available size / option
            <select
              aria-label={`Size for ${product.title}`}
              value={variantId || ""}
              onChange={(event) => {
                setVariantId(event.target.value)
                setMessage("")
              }}
              disabled={adding || !variants.length}
              className={styles.select}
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
        <p className={styles.hairPrice} data-testid="hair-price">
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
          className={styles.purchase}
        >
          {adding ? "Adding…" : available ? "Add to cart" : "Out of stock"}
        </button>
        <p
          role="status"
          className={styles.status}
        >
          {message}
        </p>
      </div>
    </article>
  )
}
