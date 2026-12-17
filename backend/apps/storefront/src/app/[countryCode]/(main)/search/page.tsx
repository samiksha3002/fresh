import { Metadata } from "next"
import { notFound } from "next/navigation"
import { listProducts } from "@lib/data/products"
import { getRegion } from "@lib/data/regions"
import { catalogPageNumber } from "@lib/data/catalog-page"
import ProductPreview from "@modules/products/components/product-preview"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export const metadata: Metadata = {
  title: "Search | Kovea Touch",
  description: "Search skincare and personal care at Kovea Touch.",
  robots: { index: false, follow: true },
}

type Props = {
  params: Promise<{ countryCode: string }>
  searchParams: Promise<{ q?: string; page?: string }>
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { countryCode } = await params
  const query = await searchParams
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : ""
  const page = catalogPageNumber(query.page)
  const region = await getRegion(countryCode)
  if (!region) notFound()
  const result = term ? await listProducts({
    countryCode,
    pageParam: page,
    queryParams: { q: term, limit: 12, order: "-created_at" },
  }) : null
  if (page > Math.max(1, Math.ceil((result?.response.count ?? 0) / 12))) notFound()
  const href = (value: number) => `/search?${new URLSearchParams({ q: term, page: String(value) })}`

  return (
    <div className="content-container py-10" data-testid="search-page">
      <h1 className="text-4xl font-serif mb-6">Search</h1>
      <form action={`/${countryCode}/search`} method="get" role="search" className="flex flex-wrap gap-3 mb-8">
        <label htmlFor="product-search" className="sr-only">Search products</label>
        <input id="product-search" name="q" type="search" defaultValue={term} maxLength={100}
          placeholder="Search products" className="min-w-0 flex-1 border rounded-md px-4 py-3" />
        <button type="submit" className="rounded-md bg-[#2b2724] text-white px-6 py-3">Search</button>
      </form>
      {!term ? <p>Enter a product name to search.</p> : (
        <>
          <p role="status" className="mb-6">{result!.response.count} results for “{term}”</p>
          {result!.response.count === 0 && <p>No products found. Try another search.</p>}
          <ul className="grid grid-cols-2 small:grid-cols-3 medium:grid-cols-4 gap-x-6 gap-y-10" data-testid="search-results">
            {result!.response.products.map(product => (
              <li key={product.id}><ProductPreview product={product} region={region} /></li>
            ))}
          </ul>
          <nav aria-label="Search pagination" className="flex gap-6 mt-8">
            {page > 1 && <LocalizedClientLink href={href(page - 1)}>Previous</LocalizedClientLink>}
            {result!.nextPage && <LocalizedClientLink href={href(result!.nextPage)}>Next</LocalizedClientLink>}
          </nav>
        </>
      )}
    </div>
  )
}
