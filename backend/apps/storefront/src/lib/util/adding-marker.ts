// A short-lived, non-personal note that an item is on its way to the cart. It
// lets the cart page say so even when it is opened before the item is saved.
export const ADDING_COOKIE = "_kovea_adding"
export const ADDING_SECONDS = 30

export type AddingState = "adding" | "failed" | null

// "adding.<items in the cart before the click>" or "failed"
export const addingValue = (before: number) => `adding.${before}`

export function readAdding(
  value: string | undefined,
  count: number
): AddingState {
  if (value === "failed") return "failed"
  const before = value?.match(/^adding\.(\d{1,5})$/)?.[1]
  return before !== undefined && count <= Number(before) ? "adding" : null
}

export const countItems = (
  cart?: { items?: { quantity: number }[] | null } | null
) => cart?.items?.reduce((total, item) => total + item.quantity, 0) || 0
