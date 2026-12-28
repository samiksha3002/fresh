import ProductCardEvents from "@modules/common/components/product-card-events"
import { productViewData } from "@lib/util/ecommerce"

import { Text } from "@medusajs/ui"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { getProductPrice } from "@lib/util/get-product-price"

import Thumbnail from "../thumbnail"
import PreviewPrice from "./price"
import Image from "next/image"
import styles from "./styles.module.css"

export default function ProductPreview({
  product,
  isFeatured,
  region,
  spacious = false,
}: {
  product: HttpTypes.StoreProduct
  isFeatured?: boolean
  region: HttpTypes.StoreRegion
  spacious?: boolean
}) {
  const { cheapestPrice } = getProductPrice({
    product,
  })

  const brand =
    product.metadata?.brand && typeof product.metadata.brand === "string"
      ? product.metadata.brand
      : null

  return (
    <LocalizedClientLink
      href={`/products/${product.handle}`}
      className="group block h-full"
    >
      <ProductCardEvents data={productViewData(product)} />
      <article
        data-testid="product-wrapper"
        className={styles.card}
      >
        {/* Product image */}
        <div
          className={styles.media}
        >
          <div className={styles.imageFrame}>
            {spacious && (product.thumbnail || product.images?.[0]?.url) ? (
              <div className={styles.imageFrame}>
                <Image
                  src={(product.thumbnail || product.images![0].url)!}
                  alt={product.title}
                  fill
                  sizes="(max-width: 767px) 48vw, (max-width: 1280px) 32vw, 410px"
                  className="object-contain"
                />
              </div>
            ) : (
              <Thumbnail
                thumbnail={product.thumbnail}
                images={product.images}
                size="full"
                isFeatured={isFeatured}
              />
            )}
          </div>
        </div>

        {/* Product information */}
        <div className={styles.details}>
          {brand && (
            <Text className={styles.brand}>
              {brand}
            </Text>
          )}

          <Text
            className={styles.title}
            data-testid="product-title"
          >
            {product.title}
          </Text>

          <div className={styles.priceRow}>
            {cheapestPrice && <PreviewPrice price={cheapestPrice} />}
          </div>

          <div className={styles.action}>
            View Product
          </div>
        </div>
      </article>
    </LocalizedClientLink>
  )
}
