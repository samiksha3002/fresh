import type { SyntheticEvent } from "react"
import { localImage, localSrcSet, optimizedImage } from "@lib/util/image-loader"

export default function ResponsiveHeroImage({ src, alt, priority, sizes, onError, className }: {
  src: string; alt: string; priority: boolean; sizes: string
  onError?: (event: SyntheticEvent<HTMLImageElement>) => void; className: string
}) {
  const asset = localImage(src)
  return <picture>
    {asset && <source type="image/avif" sizes={sizes} srcSet={localSrcSet(asset, "avif")} />}
    {asset && <source type="image/webp" sizes={sizes} srcSet={localSrcSet(asset, "webp")} />}
    <img src={optimizedImage(src, 1080)} alt={alt} width={asset?.width} height={asset?.height}
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
      onError={onError} className={`absolute inset-0 h-full w-full ${className}`} />
  </picture>
}
