import { Text } from "@medusajs/ui"
import { VariantPrice } from "types/global"
import styles from "./styles.module.css"

export default function PreviewPrice({ price }: { price: VariantPrice }) {
  if (!price) {
    return null
  }

  return (
    <>
      {price.price_type === "sale" && (
        <Text
          className={styles.originalPrice}
          data-testid="original-price"
        >
          {price.original_price}
        </Text>
      )}
      <Text
        className={styles.price}
        data-testid="price"
      >
        {price.calculated_price}
      </Text>
    </>
  )
}
