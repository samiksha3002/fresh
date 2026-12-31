import { HttpTypes } from "@medusajs/types";

export const isSimpleProduct = (product: HttpTypes.StoreProduct): boolean => {
    // One variant leaves nothing to choose, even when its options are not loaded.
    return (product.variants?.length ?? 0) <= 1 ||
        (product.options?.length === 1 && product.options[0].values?.length === 1);
}

/** The variant's name, or "" for the store's placeholder on products without sizes. */
export const variantLabel = (title?: string | null): string =>
    title && !/^default(?: (?:variant|title))?$/i.test(title.trim()) ? title : "";
