import dynamic from "next/dynamic"
import { Transition } from "@headlessui/react"
import { Button, clx } from "@medusajs/ui"
import React, { Fragment, useCallback, useMemo, useRef } from "react"

import useToggleState from "@lib/hooks/use-toggle-state"
import ChevronDown from "@modules/common/icons/chevron-down"

import { getProductPrice } from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"
import { isSimpleProduct } from "@lib/util/product"

// Only products with several variants ever open this.
const loadOptionsDialog = () => import("./options-dialog")
const OptionsDialog = dynamic(loadOptionsDialog, { ssr: false })

type MobileActionsProps = {
  product: HttpTypes.StoreProduct
  variant?: HttpTypes.StoreProductVariant
  options: Record<string, string | undefined>
  updateOptions: (title: string, value: string) => void
  inStock?: boolean
  handleAddToCart: () => void
  isAdding?: boolean
  show: boolean
  optionsDisabled: boolean
}

const MobileActions: React.FC<MobileActionsProps> = ({
  product,
  variant,
  options,
  updateOptions,
  inStock,
  handleAddToCart,
  isAdding,
  show,
  optionsDisabled,
}) => {
  const { state, open, close } = useToggleState()
  const opened = useRef(false)
  if (state) opened.current = true
  const actionsObserver = useRef<ResizeObserver | null>(null)

  const setActionsRef = useCallback((element: HTMLDivElement | null) => {
    actionsObserver.current?.disconnect()
    actionsObserver.current = null
    if (!element) {
      document.documentElement.style.removeProperty("--mobile-cart-height")
      return
    }

    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--mobile-cart-height",
        `${element.getBoundingClientRect().height}px`
      )
    }
    const observer = new ResizeObserver(updateHeight)
    actionsObserver.current = observer
    updateHeight()
    observer.observe(element)
  }, [])

  const price = getProductPrice({
    product: product,
    variantId: variant?.id,
  })

  const selectedPrice = useMemo(() => {
    if (!price) {
      return null
    }
    const { variantPrice, cheapestPrice } = price

    return variant ? variantPrice || null : cheapestPrice || null
  }, [price, variant])

  const isSimple = isSimpleProduct(product)

  return (
    <>
      <div
        className={clx("lg:hidden inset-x-0 bottom-0 fixed z-50", {
          "pointer-events-none": !show,
        })}
      >
        <Transition
          as={Fragment}
          show={show}
          enter="ease-in-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-300"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div
            ref={setActionsRef}
            className="bg-white flex flex-col gap-y-3 justify-center items-center text-large-regular px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] h-full w-full border-t border-gray-200"
            data-testid="mobile-actions"
          >
            <div className="flex w-full min-w-0 items-center justify-between gap-x-2 text-xs">
              <span className="truncate" data-testid="mobile-title">
                {product.title}
              </span>
              <span>—</span>
              {selectedPrice ? (
                <div className="flex items-end gap-x-2 text-ui-fg-base">
                  {selectedPrice.price_type === "sale" && (
                    <p>
                      <span className="line-through text-small-regular">
                        {selectedPrice.original_price}
                      </span>
                    </p>
                  )}
                  <span
                    className={clx({
                      "text-ui-fg-interactive":
                        selectedPrice.price_type === "sale",
                    })}
                  >
                    {selectedPrice.calculated_price}
                  </span>
                </div>
              ) : (
                <div></div>
              )}
            </div>
            <div
              className={clx("grid grid-cols-2 w-full gap-x-4", {
                "!grid-cols-1": isSimple,
              })}
            >
              {!isSimple && (
                <Button
                  onClick={open}
                  onPointerDown={loadOptionsDialog}
                  variant="secondary"
                  className="w-full"
                  aria-label={variant ? `Change options: ${Object.values(options).join(" / ")}` : "Select options"}
                  data-testid="mobile-actions-button"
                >
                  <div className="flex items-center justify-between w-full">
                    <span>
                      {variant
                        ? Object.values(options).join(" / ")
                        : "Select Options"}
                    </span>
                    <ChevronDown />
                  </div>
                </Button>
              )}
              <Button
                onClick={handleAddToCart}
                disabled={
                  !inStock || !variant || !!optionsDisabled || !!isAdding
                }
                className="w-full"
                isLoading={isAdding}
                data-testid="mobile-cart-button"
              >
                {!variant
                  ? "Select variant"
                  : typeof variant.calculated_price?.calculated_amount !==
                    "number"
                  ? "Unavailable in this region"
                  : !inStock
                  ? "Out of stock"
                  : "Add to cart"}
              </Button>
            </div>
          </div>
        </Transition>
      </div>
      {opened.current && (
        <OptionsDialog
          product={product}
          options={options}
          updateOptions={updateOptions}
          optionsDisabled={optionsDisabled}
          open={state}
          close={close}
        />
      )}
    </>
  )
}

export default MobileActions
