import styles from "./styles.module.css"
import ItemsTemplate from "./items"
import Summary from "./summary"
import EmptyCartMessage from "../components/empty-cart-message"
import AddingToCart from "../components/adding-to-cart"
import { AddingState, countItems } from "@lib/util/adding-marker"
import SignInPrompt from "../components/sign-in-prompt"
import Divider from "@modules/common/components/divider"
import { HttpTypes } from "@medusajs/types"

const CartTemplate = ({
  cart,
  customer,
  adding = null,
}: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
  adding?: AddingState
}) => {
  return (
    <div className={styles.cart}>
      <div className={styles.container} data-testid="cart-container">
        {adding && <AddingToCart state={adding} count={countItems(cart)} />}
        {cart?.items?.length ? (
          <div className={styles.columns}>
            <div className={styles.items}>
              {!customer && (
                <>
                  <SignInPrompt />
                  <Divider />
                </>
              )}
              <ItemsTemplate cart={cart} />
            </div>
            <div className={styles.summary}>
              <div className="flex flex-col gap-y-3 lg:sticky lg:top-4">
                {cart && cart.region && (
                  <>
                    <div className="bg-white py-0">
                      <Summary cart={cart as any} />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div>
            {adding !== "adding" && <EmptyCartMessage />}
          </div>
        )}
      </div>
    </div>
  )
}

export default CartTemplate
