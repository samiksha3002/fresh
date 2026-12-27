"use client"

import Image from "next/image"
import { useState } from "react"
import { safeBlogImage } from "@lib/util/blog"
import { optimizedImage } from "@lib/util/image-loader"

export default function BlogCover({ src, alt, priority = false, sizes = "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 450px" }: { src: string | null; alt: string; priority?: boolean; sizes?: string }) {
  const [failed, setFailed] = useState(false)
  const url = safeBlogImage(src)
  return <div className="relative h-full w-full overflow-hidden bg-[var(--kt-sand)]">
    {url && !failed ? <Image src={url} alt={alt} width={1440} height={1080} sizes={sizes} priority={priority} unoptimized={optimizedImage(url, 640) === url} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.025]" />
      : <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-6 px-8 py-14 text-[var(--kt-accent)]" role="img" aria-label={alt}>
        <div aria-hidden="true" className="h-16 w-16 rounded-full border border-[var(--kt-beige)] shadow-[0_0_0_18px_var(--kt-cream),0_0_0_19px_var(--kt-beige)]" />
        <span className="mt-4 text-[10px] uppercase tracking-[0.32em]">The Kovea Edit</span>
      </div>}
  </div>
}
