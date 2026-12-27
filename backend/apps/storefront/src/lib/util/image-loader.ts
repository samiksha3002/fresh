import localImages from "./local-images.json"

type LocalImage = { base: string; width: number; height: number; widths: number[] }
const local = localImages as Record<string, LocalImage>

export function localImage(src: string): LocalImage | undefined {
  return local[src]
}

export function localSrcSet({ base, widths }: LocalImage, format: "avif" | "webp") {
  return widths.map((width) => `/images/opt/${base}-${width}.${format} ${width}w`).join(", ")
}

// Smaller, modern-format copies of the same picture. Unknown hosts and URLs
// that already carry a Cloudinary transformation are returned unchanged.
export function optimizedImage(src: string, width: number): string {
  const image = local[src]
  if (image) {
    const size = image.widths.find((value) => value >= width) ?? image.widths[image.widths.length - 1]
    return `/images/opt/${image.base}-${size}.webp`
  }
  return src.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/,
    `$1f_auto,q_auto,c_limit,w_${width}/`
  )
}

// next/image loader (see next.config.js).
export default function imageLoader({ src, width }: { src: string; width: number }) {
  return optimizedImage(src, width)
}
