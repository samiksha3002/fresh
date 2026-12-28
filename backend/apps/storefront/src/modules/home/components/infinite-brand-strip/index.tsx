import { getDiscoveryCatalog } from "@lib/data/discovery"
import { catalogBrands } from "@lib/util/catalog-discovery"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import styles from "./strip.module.css"

export default async function InfiniteBrandStrip({
  countryCode,
}: {
  countryCode: string
}) {
  const brands = catalogBrands(await getDiscoveryCatalog(countryCode))
  if (!brands.length) return null
  return (
    <section
      aria-labelledby="brands-heading"
      data-testid="brand-strip"
      className="overflow-hidden border-y border-[#ded8cf] bg-white py-8"
    >
      <h2
        id="brands-heading"
        className="mb-6 text-center text-[10px] uppercase tracking-[0.24em] text-[#867563]"
      >
        Explore brands in our store
      </h2>
      <nav aria-label="Shop by brand" className={styles.viewport}>
        {[false, true].map((duplicate) => (
          <div
            key={String(duplicate)}
            aria-hidden={duplicate || undefined}
            className={styles.track}
            style={{ animationDuration: `${Math.max(45, brands.length * 3)}s` }}
          >
            {brands.map((brand) => (
              <LocalizedClientLink
                key={brand}
                href={`/store?brand=${encodeURIComponent(brand)}`}
                rel="nofollow"
                tabIndex={duplicate ? -1 : undefined}
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-6 font-serif text-2xl text-[#504338] hover:underline focus-visible:outline focus-visible:outline-2"
              >
                {brand}
              </LocalizedClientLink>
            ))}
          </div>
        ))}
      </nav>
    </section>
  )
}
