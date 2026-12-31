import { HttpTypes } from "@medusajs/types"
import { Text } from "@medusajs/ui"
import { variantLabel } from "@lib/util/product"

type LineItemOptionsProps = {
  variant: HttpTypes.StoreProductVariant | undefined
  "data-testid"?: string
  "data-value"?: HttpTypes.StoreProductVariant
}

const LineItemOptions = ({
  variant,
  "data-testid": dataTestid,
  "data-value": dataValue,
}: LineItemOptionsProps) => {
  const label = variantLabel(variant?.title)
  if (!label) return null

  return (
    <Text
      data-testid={dataTestid}
      data-value={dataValue}
      className="inline-block txt-medium text-ui-fg-subtle w-full overflow-hidden text-ellipsis"
    >
      Variant: {label}
    </Text>
  )
}

export default LineItemOptions
