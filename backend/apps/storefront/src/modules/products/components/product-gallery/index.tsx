"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { optimizedImage } from "@lib/util/image-loader"

type Props = {
  productId: string
  title: string
  images: { id?: string; url: string }[]
}

export default function ProductGallery({ productId, title, images }: Props) {
  const [active, setActive] = useState(0)
  const [saved, setSaved] = useState(false)
  const [message, setMessage] = useState("")
  const [zoom, setZoom] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const imageKey = images.map((image) => image.url).join("\n")
  useEffect(() => {
    setActive(0)
    setZoom(false)
  }, [imageKey])
  useEffect(() => {
    try {
      setSaved(
        JSON.parse(localStorage.getItem("kovea-wishlist") || "[]").some(
          (item: { id: string }) => item.id === productId
        )
      )
    } catch {
      setSaved(false)
    }
  }, [productId])
  const toggleWishlist = () => {
    try {
      const items = JSON.parse(localStorage.getItem("kovea-wishlist") || "[]")
      const next = !saved
      localStorage.setItem(
        "kovea-wishlist",
        JSON.stringify([
          ...items.filter((item: { id: string }) => item.id !== productId),
          ...(next
            ? [
                {
                  id: productId,
                  title,
                  url: location.pathname,
                  image: images[0]?.url,
                },
              ]
            : []),
        ])
      )
      setSaved(next)
      setMessage(
        next
          ? "Saved to your wishlist on this device."
          : "Removed from your wishlist."
      )
    } catch {
      setMessage("Wishlist storage is unavailable on this device.")
    }
  }
  const share = async () => {
    const url = `${location.origin}${location.pathname}`
    try {
      if (navigator.share) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        setMessage("Product link copied.")
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        setMessage("Copy this page address to share the product.")
    }
  }
  const switchImage = (direction: number) => {
    setActive((index) => (index + direction + images.length) % images.length)
    setZoom(false)
  }
  const current = images[active] || images[0]
  return (
    <section
      aria-label="Product gallery"
      className="min-w-0 md:row-span-2 xl:row-span-1"
    >
      <div className="flex flex-col-reverse gap-3 xl:flex-row">
        {images.length > 1 && (
          <div className="flex shrink-0 gap-2 overflow-x-auto xl:max-h-[580px] xl:w-14 xl:flex-col xl:overflow-y-auto">
            {images.map((image, index) => (
              <button
                key={`${image.url}:${index}`}
                type="button"
                aria-label={`Select image ${index + 1}`}
                aria-pressed={active === index}
                onClick={() => {
                  setActive(index)
                  setZoom(false)
                }}
                className={`h-14 w-14 shrink-0 border bg-white p-1 ${
                  active === index ? "border-[#96745c]" : "border-[#e5dfd8]"
                }`}
              >
                <img
                  src={optimizedImage(image.url, 160)}
                  alt={`${title}, view ${index + 1}`}
                  width={56}
                  height={56}
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        )}
        <div className="relative min-w-0 flex-1 border border-[#e5dfd8] bg-white">
          <div className="absolute right-3 top-3 z-10 flex gap-2">
            <button
              type="button"
              aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
              aria-pressed={saved}
              onClick={toggleWishlist}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e5dfd8] bg-white/95 text-[#6f513b]"
            >
              <svg
                aria-hidden="true"
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill={saved ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.3"
              >
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Share product"
              onClick={share}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e5dfd8] bg-white/95 text-[#6f513b]"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
              >
                <path d="M12 16V2m-5 5 5-5 5 5M5 11H3v11h18V11h-2" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            disabled={!current}
            aria-label="Open fullscreen product image"
            onClick={() => dialog.current?.showModal()}
            className="flex h-[360px] w-full items-center justify-center p-4 sm:h-[480px] xl:h-[580px]"
          >
            {current ? (
              <Image
                src={current.url}
                alt={title}
                width={600}
                height={600}
                sizes="(max-width: 767px) 92vw, (max-width: 1279px) 48vw, 580px"
                className="h-full w-full object-contain"
                priority
                fetchPriority="high"
              />
            ) : (
              <span className="text-sm text-[#8a7e73]">
                No product image available
              </span>
            )}
          </button>
          <div className="flex items-center justify-between border-t border-[#eee9e3] px-3 py-2 text-[10px] uppercase tracking-widest text-[#8a7e73]">
            <span>
              {images.length ? `${active + 1} / ${images.length}` : "Gallery"}
            </span>
            {current && (
              <button
                type="button"
                onClick={() => dialog.current?.showModal()}
                className="p-2"
              >
                Zoom & fullscreen
              </button>
            )}
          </div>
        </div>
      </div>
      <p role="status" className="mt-2 min-h-5 text-xs text-[#6f513b]">
        {message}
      </p>
      <dialog
        ref={dialog}
        aria-label={`${title} image preview`}
        onClose={() => setZoom(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
        onKeyDown={(event) => {
          if (images.length > 1 && event.key === "ArrowRight") switchImage(1)
          if (images.length > 1 && event.key === "ArrowLeft") switchImage(-1)
        }}
        className="fixed inset-0 m-auto h-[90dvh] w-[94vw] max-w-6xl overflow-hidden border border-[#ded6cd] bg-white p-3 backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between gap-3 pb-3">
          <button
            type="button"
            onClick={() => setZoom(!zoom)}
            className="border px-4 py-2 text-sm"
          >
            {zoom ? "Zoom out" : "Zoom in"}
          </button>
          <button
            autoFocus
            type="button"
            aria-label="Close image preview"
            onClick={() => dialog.current?.close()}
            className="border px-4 py-2 text-sm"
          >
            Close
          </button>
        </div>
        <div className="h-[calc(100%-110px)] overflow-auto">
          {current && (
            // Lazy: the larger copy downloads only once this dialog is open.
            <img
              src={optimizedImage(current.url, 2048)}
              alt={title}
              loading="lazy"
              className={
                zoom
                  ? "h-[200%] w-[200%] max-w-none object-contain"
                  : "h-full w-full object-contain"
              }
            />
          )}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex justify-center gap-6">
            <button
              type="button"
              onClick={() => switchImage(-1)}
              className="border px-4 py-2 text-sm"
            >
              Previous image
            </button>
            <button
              type="button"
              onClick={() => switchImage(1)}
              className="border px-4 py-2 text-sm"
            >
              Next image
            </button>
          </div>
        )}
      </dialog>
    </section>
  )
}
