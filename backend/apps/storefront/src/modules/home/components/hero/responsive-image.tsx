import type { SyntheticEvent } from "react"

const assets: Record<string, { name: string; width: number }> = {
  "/hero Final 2.jpg": { name: "before-1", width: 2108 }, "/Hero Final 1.png": { name: "after-1", width: 1024 },
  "/Hero Final 4.jpg": { name: "before-2", width: 1080 }, "/Hero final 3.png": { name: "after-2", width: 1254 },
}
const widths = [480, 768, 1080, 1600, 2400]

export default function ResponsiveHeroImage({ src, alt, priority, sizes, onError, className }: {
  src: string; alt: string; priority: boolean; sizes: string
  onError: (event: SyntheticEvent<HTMLImageElement>) => void; className: string
}) {
  const asset = assets[src]
  const candidates = [...widths.filter(width => width < asset.width), asset.width]
  return <picture>
    <source type="image/webp" sizes={sizes} srcSet={candidates.map(width => `/images/hero/responsive/${asset.name}-${width}.webp ${width}w`).join(", ")} />
    <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
      onError={onError} className={`absolute inset-0 h-full w-full ${className}`} />
  </picture>
}
