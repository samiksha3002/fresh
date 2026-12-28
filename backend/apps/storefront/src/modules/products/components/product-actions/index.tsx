"use client"

import { addToCart, recentlyAdded } from "@lib/util/add-to-cart"
import {
  cartEcommerceData,
  productViewData,
  trackEcommerce,
} from "@lib/util/ecommerce"
import EcommerceEvent from "@modules/common/components/ecommerce-event"
import { useIntersection } from "@lib/hooks/use-in-view"
import { HttpTypes } from "@medusajs/types"
import { Button } from "@medusajs/ui"
import Divider from "@modules/common/components/divider"
import OptionSelect from "@modules/products/components/product-actions/option-select"
import { isEqual } from "lodash"
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import ProductPrice from "../product-price"
import MobileActions from "./mobile-actions"

type ProductActionsProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  disabled?: boolean
  compact?: boolean
}

const optionsAsKeymap = (
  variantOptions: HttpTypes.StoreProductVariant["options"]
): Record<string, string> => {
  return (
    variantOptions?.reduce((acc: Record<string, string>, varopt) => {
      if (varopt.option_id && varopt.value) {
        acc[varopt.option_id] = varopt.value
      }
      return acc
    }, {} as Record<string, string>) ?? {}
  )
}

export default function ProductActions({
  product,
  disabled,
  compact = false,
}: ProductActionsProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const params = useParams()

  const countryCode = params.countryCode as string

  const [options, setOptions] = useState<Record<string, string | undefined>>(
    () => {
      const variant =
        product.variants?.find(
          (item) => item.id === searchParams.get("v_id")
        ) || (product.variants?.length === 1 ? product.variants[0] : undefined)
      return variant ? optionsAsKeymap(variant.options) : {}
    }
  )
  const [isAdding, setIsAdding] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [cartError, setCartError] = useState("")
  const [optimisticAdded, setOptimisticAdded] = useState(() =>
    recentlyAdded(product.variants?.map((variant) => variant.id) ?? [])
  )

  const selectedVariant = useMemo(() => {
    if (!product.variants?.length) return undefined

    return product.variants.find((variant) =>
      isEqual(optionsAsKeymap(variant.options), options)
    )
  }, [product.variants, options])

  const isValidVariant = useMemo(() => {
    if (!selectedVariant) return false

    return isEqual(optionsAsKeymap(selectedVariant.options), options)
  }, [selectedVariant, options])

  const setOptionValue = useCallback((optionId: string, value: string) => {
    setOptions((prev) => ({
      ...prev,
      [optionId]: value,
    }))
  }, [])

  const hasVariantChoice = (product.variants?.length ?? 0) > 1

  // Keep the selected variant in the URL without navigating when unchanged.
  // A single variant is not a choice: replacing the URL would render the page
  // again on every visit, and leaving during that render could stop the next
  // visit to the same product from opening.
  useEffect(() => {
    if (compact || !hasVariantChoice) return
    const currentVariantId = searchParams.get("v_id")
    const nextVariantId = isValidVariant ? selectedVariant?.id : null

    if (currentVariantId === nextVariantId) return

    const nextParams = new URLSearchParams(searchParams.toString())

    if (nextVariantId) {
      nextParams.set("v_id", nextVariantId)
    } else {
      nextParams.delete("v_id")
    }

    const queryString = nextParams.toString()
    const nextUrl = queryString ? `${pathname}?${queryString}` : pathname

    router.replace(nextUrl, { scroll: false })
  }, [
    selectedVariant?.id,
    isValidVariant,
    pathname,
    router,
    searchParams,
    compact,
    hasVariantChoice,
  ])

  const inStock = useMemo(() => {
    if (!selectedVariant) return false
    if (!selectedVariant.manage_inventory) return true
    if (selectedVariant.allow_backorder) return true

    return (selectedVariant.inventory_quantity ?? 0) > 0
  }, [selectedVariant])

  const priced =
    typeof selectedVariant?.calculated_price?.calculated_amount === "number"
  const maxQuantity =
    selectedVariant?.manage_inventory && !selectedVariant.allow_backorder
      ? Math.max(0, selectedVariant.inventory_quantity ?? 0)
      : 99
  const canPurchase =
    inStock &&
    isValidVariant &&
    priced &&
    quantity > 0 &&
    quantity <= maxQuantity &&
    !disabled &&
    !isAdding
  useEffect(() => {
    setQuantity(1)
    setCartError("")
  }, [selectedVariant?.id])

  const actionsRef = useRef<HTMLDivElement>(null)
  const inView = useIntersection(actionsRef, "0px")

  const handleAddToCart = useCallback(
    async (buyNow = false) => {
      if (
        !selectedVariant?.id ||
        !isValidVariant ||
        !inStock ||
        !priced ||
        quantity > maxQuantity ||
        disabled ||
        isAdding
      ) {
        return
      }

      setIsAdding(true)
      setOptimisticAdded(false)
      setCartError("")

      try {
        const updatedCart = await addToCart({
          variantId: selectedVariant.id,
          quantity,
          countryCode,
        })

        setOptimisticAdded(true)
        trackEcommerce(
          "add_to_cart",
          cartEcommerceData(updatedCart, selectedVariant.id, quantity)
        )
        if (buyNow) router.push(`/${countryCode}/checkout`)
      } catch (error) {
        console.error("Add to cart failed:", error)
        setOptimisticAdded(false)
        setCartError(
          "Could not add this item. Please check availability and try again."
        )
      } finally {
        setIsAdding(false)
      }
    },
    [
      selectedVariant?.id,
      isValidVariant,
      inStock,
      disabled,
      isAdding,
      countryCode,
      priced,
      quantity,
      maxQuantity,
      router,
    ]
  )

  useEffect(() => {
    if (!optimisticAdded) return

    const timeoutId = setTimeout(() => {
      setOptimisticAdded(false)
    }, 2500)

    return () => clearTimeout(timeoutId)
  }, [optimisticAdded])

  return (
    <div className="flex flex-col gap-y-2" ref={actionsRef}>
      {!compact && (
        <EcommerceEvent
          name="view_item"
          data={productViewData(product, selectedVariant)}
          dedupeKey={product.id}
        />
      )}
      {(product.variants?.length ?? 0) > 1 && (
        <div className="flex flex-col gap-y-4">
          {(product.options || []).map((option) => (
            <div key={option.id}>
              <OptionSelect
                option={option}
                current={options[option.id]}
                updateOption={setOptionValue}
                title={option.title ?? ""}
                data-testid="product-options"
                disabled={!!disabled || isAdding}
              />
            </div>
          ))}
          <Divider />
        </div>
      )}

      {(selectedVariant && !priced) ||
      !product.variants?.some(
        (variant) =>
          typeof variant.calculated_price?.calculated_amount === "number"
      ) ? (
        <p className="text-sm text-ui-fg-subtle">
          Currently unavailable in this region
        </p>
      ) : (
        <ProductPrice product={product} variant={selectedVariant} />
      )}

      {!compact && (
        <>
          {selectedVariant?.sku && (
            <p className="text-xs text-[#8a7e73]">SKU: {selectedVariant.sku}</p>
          )}
          {selectedVariant?.title &&
            !/^default(?: variant)?$/i.test(selectedVariant.title) && (
              <p className="text-xs text-[#6d655f]">
                Pack / size: {selectedVariant.title}
              </p>
            )}
          <div className="my-3 flex items-center justify-between gap-4">
            <label
              htmlFor="product-quantity"
              className="text-xs text-[#6d655f]"
            >
              Quantity
            </label>
            <div className="flex h-11 items-center border border-[#ded6cd]">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1 || isAdding}
                onClick={() => setQuantity((value) => value - 1)}
                className="h-full w-11 disabled:opacity-30"
              >
                &minus;
              </button>
              <input
                id="product-quantity"
                aria-label="Quantity"
                type="number"
                min="1"
                max={Math.max(1, maxQuantity)}
                value={quantity}
                disabled={isAdding}
                onChange={(event) =>
                  setQuantity(
                    Math.max(
                      1,
                      Math.min(
                        Math.max(1, maxQuantity),
                        Math.trunc(Number(event.target.value) || 1)
                      )
                    )
                  )
                }
                className="h-full w-12 border-0 bg-transparent text-center text-sm"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= maxQuantity || isAdding}
                onClick={() => setQuantity((value) => value + 1)}
                className="h-full w-11 disabled:opacity-30"
              >
                +
              </button>
            </div>
          </div>
        </>
      )}
      <Button
        onClick={() => handleAddToCart()}
        disabled={!canPurchase}
        variant="primary"
        className={
          compact
            ? "h-10 w-full"
            : "h-12 w-full rounded-none bg-[#2b2724] text-xs uppercase tracking-[0.16em] hover:bg-[#4f4034]"
        }
        isLoading={isAdding}
        data-testid="add-product-button"
      >
        {optimisticAdded
          ? "Added!"
          : !selectedVariant
          ? "Select variant"
          : !inStock
          ? "Out of stock"
          : !priced
          ? "Unavailable in this region"
          : "Add to cart"}
      </Button>

      {!compact && (
        <Button
          type="button"
          onClick={() => handleAddToCart(true)}
          disabled={!canPurchase}
          variant="secondary"
          className="h-12 w-full rounded-none border border-[#96745c] bg-transparent text-xs uppercase tracking-[0.16em] text-[#6f513b]"
          data-testid="buy-now-button"
        >
          Buy now
        </Button>
      )}
      {cartError && (
        <p role="alert" className="text-sm text-red-700">
          {cartError}
        </p>
      )}
      {isAdding && (
        <p role="status" className="text-xs text-[#6f513b]">
          Adding to your cart…
        </p>
      )}
      {optimisticAdded && (
        <p role="status" className="text-xs text-[#6f513b]">
          Added to your cart.
        </p>
      )}
      {!compact && (
        <MobileActions
          product={product}
          variant={selectedVariant}
          options={options}
          updateOptions={setOptionValue}
          inStock={
            inStock && isValidVariant && priced && quantity <= maxQuantity
          }
          handleAddToCart={() => handleAddToCart()}
          isAdding={isAdding}
          show={!inView}
          optionsDisabled={!!disabled || isAdding}
        />
      )}
    </div>
  )
}
