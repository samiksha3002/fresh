import Image from "next/image"
import type { HttpTypes } from "@medusajs/types"
import { getDiscoveryCatalog } from "@lib/data/discovery"
import { listIndexableCategories } from "@lib/data/regional-indexing"
import { categoryPath } from "@lib/util/category-path"
import {
  inKBeautyEdit,
  variantAvailable,
  showcaseProduct,
} from "@lib/util/catalog-discovery"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import ProductPreview from "@modules/products/components/product-preview"
import HairProductCard from "../hair-care/product-card"

const heading =
  "font-serif text-4xl font-normal leading-tight tracking-tight md:text-5xl"
const eyebrow = "mb-4 text-[10px] uppercase tracking-[0.24em] text-[#867563]"
const concernImages: Record<string, string> = {
  acne: "/acne.jpg",
  aging: "/aging.jpg",
  "oily-skin": "/oily sceen.jpg",
  "body-pigmentation": "/pigmentation.jpg",
  "large-pores/texture": "/largepore.jpeg",
}
const link =
  "inline-block border-b border-[#8b7865] pb-2 text-xs uppercase tracking-[0.14em]"

export default async function HomeDiscovery({
  countryCode,
  region,
}: {
  countryCode: string
  region: HttpTypes.StoreRegion
}) {
  const [products, categories] = await Promise.all([
    getDiscoveryCatalog(countryCode),
    listIndexableCategories(),
  ])
  const eligible = products.filter((product) =>
    product.variants?.some(
      (variant) =>
        typeof variant.calculated_price?.calculated_amount === "number"
    )
  )
  const populated = categories
    .map((category) => ({
      ...category,
      products: eligible.filter((product) =>
        product.categories?.some((item) => item.handle === category.handle)
      ),
    }))
    .filter((category) => category.products.length)
  const hair = populated.find((category) =>
    /hair/i.test(category.name || category.handle)
  )
  const hairProducts = [...(hair?.products || [])]
    .sort(
      (a, b) =>
        Number(!!b.variants?.some(variantAvailable)) -
        Number(!!a.variants?.some(variantAvailable))
    )
    .slice(0, 8)
  const skin = populated.filter((category) => category !== hair)
  const korean = eligible.filter(inKBeautyEdit).slice(0, 4)
  const featured = eligible
    .filter((product) => !hair?.products.some((item) => item.id === product.id))
    .slice(0, 3)

  return (
    <>
      {hair && hairProducts.length > 0 && (
        <section
          aria-labelledby="hair-heading"
          data-testid="hair-showcase"
          className="border-y border-[#ded8cf] bg-[#f5f2eb] py-16 md:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className={eyebrow}>The hair & scalp edit</p>
                <h2 id="hair-heading" className={heading}>
                  Hair Care
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-7 text-[#766d62]">
                  Make room for your hair ritual. Explore shampoos, scalp care
                  and everyday essentials.
                </p>
              </div>
              <LocalizedClientLink
                href={categoryPath(hair.handle)}
                className={link}
              >
                Shop all Hair Care →
              </LocalizedClientLink>
            </div>
            <ul
              aria-label="Hair Care products"
              tabIndex={0}
              className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4 motion-safe:scroll-smooth md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-4"
            >
              {hairProducts.map((product) => (
                <li
                  key={product.id}
                  className="w-[82%] shrink-0 snap-start md:w-auto"
                >
                  <HairProductCard product={showcaseProduct(product)} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section
          data-testid="featured-edit"
          className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24"
        >
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className={eyebrow}>Selected for your shelf</p>
              <h2 className={heading}>Featured Products</h2>
            </div>
            <LocalizedClientLink href="/store" className={link}>
              Explore the store →
            </LocalizedClientLink>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-6">
            {featured.map((product) => (
              <li key={product.id}>
                <ProductPreview product={product} region={region} spacious />
              </li>
            ))}
          </ul>
        </section>
      )}

      {skin.length > 0 && (
        <section
          aria-labelledby="skin-heading"
          className="bg-[#eee8df] py-16 md:py-24"
          data-testid="skin-concerns-edit"
        >
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <p className={eyebrow}>A little more personal</p>
            <h2 id="skin-heading" className={heading}>
              Skin Concerns
            </h2>
            <p className="mt-4 mb-10 max-w-xl text-sm leading-7 text-[#766d62]">
              Find your starting point. Browse the collections that fit your
              routine.
            </p>
            <div className="grid gap-6 md:grid-cols-2">
              {skin.slice(0, 2).map((category, index) => (
                <LocalizedClientLink
                  key={category.handle}
                  href={categoryPath(category.handle)}
                  className={`group relative flex min-h-[320px] overflow-hidden bg-[#faf8f4] md:min-h-[420px] ${
                    index ? "md:mt-16" : ""
                  }`}
                >
                  <div className="relative w-3/5">
                    {(category.products[0].thumbnail ||
                      category.products[0].images?.[0]?.url) && (
                      <Image
                        src={
                          concernImages[category.handle] ||
                          (category.products[0].thumbnail ||
                            category.products[0].images![0].url)!
                        }
                        alt={category.name || "Skincare collection"}
                        fill
                        sizes="(max-width: 767px) 60vw, 360px"
                        className={`${
                          concernImages[category.handle]
                            ? "object-cover"
                            : "object-contain"
                        } transition-transform duration-500 motion-safe:group-hover:scale-105`}
                      />
                    )}
                  </div>
                  <div className="flex w-2/5 flex-col justify-end p-4 pb-8 md:p-6">
                    <span className="text-[10px] uppercase tracking-widest text-[#867563]">
                      The collection
                    </span>
                    <h3 className="mt-3 break-words font-serif text-2xl md:text-3xl">
                      {category.name}
                    </h3>
                    <span className="mt-6 text-xs underline underline-offset-8">
                      Discover →
                    </span>
                  </div>
                </LocalizedClientLink>
              ))}
            </div>
            <nav
              aria-label="More populated collections"
              className="mt-10 flex flex-wrap gap-3"
            >
              {skin.slice(2).map((category) => (
                <LocalizedClientLink
                  key={category.handle}
                  href={categoryPath(category.handle)}
                  className="border border-[#c5b8a8] px-5 py-3 text-sm hover:bg-white"
                >
                  {category.name} →
                </LocalizedClientLink>
              ))}
            </nav>
          </div>
        </section>
      )}

      {korean.length > 0 && (
        <section
          data-testid="k-beauty-edit"
          className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-[0.8fr_1.2fr] md:px-8 md:py-24"
        >
          <div className="flex flex-col justify-center md:order-2 md:pl-12">
            <p className={eyebrow}>A Korean skincare edit</p>
            <h2 className={heading}>
              K-Beauty,
              <br />
              your way.
            </h2>
            <p className="my-6 max-w-sm text-sm leading-7 text-[#766d62]">
              Explore COSRX and SOME BY MI, from daily skincare staples to your
              next discovery.
            </p>
            <div>
              <LocalizedClientLink href="/store?edit=k-beauty" className={link}>
                Explore K-Beauty →
              </LocalizedClientLink>
            </div>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:order-1 md:gap-5">
            {korean.map((product) => (
              <li key={product.id}>
                <ProductPreview product={product} region={region} spacious />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
