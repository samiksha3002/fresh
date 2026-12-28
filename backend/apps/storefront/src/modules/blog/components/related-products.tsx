import Link from "next/link"
import styles from "@modules/products/components/product-preview/styles.module.css"
import Image from "next/image"
import { unstable_rethrow } from "next/navigation"
import { listProducts } from "@lib/data/products"
import { safeBlogImage } from "@lib/util/blog"
import { optimizedImage } from "@lib/util/image-loader"

export default async function RelatedProducts({ handles, countryCode }: { handles: string[]; countryCode: string }) {
  if (!handles.length) return null
  try {
    const { response } = await listProducts({ countryCode, queryParams: { handle: handles, limit: 4, fields: "id,title,handle,thumbnail" } })
    const products = response.products.filter((product) => product.handle && handles.includes(product.handle))
    if (!products.length) return null
    return <section className="mt-16 border-t border-[var(--kt-border)] pt-10" aria-labelledby="blog-products-heading">
      <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kt-accent)]">Mentioned in this story</p>
      <h2 id="blog-products-heading" className="mt-4 text-3xl tracking-[-0.035em]">Discover the products</h2>
      <div className="mt-7 grid gap-3 md:gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => {
        const image = safeBlogImage(product.thumbnail)
        return <Link key={product.id} href={`/${countryCode}/products/${encodeURIComponent(product.handle!)}`} className={`group ${styles.card} p-2`}>
          {image && <Image src={image} alt={product.title || "Skincare product"} width={300} height={300} sizes="(max-width: 639px) 90vw, (max-width: 1023px) 45vw, 260px" unoptimized={optimizedImage(image, 640) === image} className={`aspect-square w-full object-contain ${styles.media}`} />}
          <h3 className="mt-2 min-h-10 text-sm font-semibold leading-5 text-[var(--kt-primary)]">{product.title}</h3><span className="mt-2 inline-block text-[10px] uppercase tracking-[0.16em] text-[var(--kt-accent)]">Explore product ↗</span>
        </Link>
      })}</div>
    </section>
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}
