"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import React, { useState } from "react"

/**
 * Use this component to create a Next.js `<Link />` that persists the current country code in the url,
 * without having to explicitly pass it as a prop.
 */
const LocalizedClientLink = ({
  children,
  href,
  prefetch,
  onPointerEnter,
  ...props
}: {
  children?: React.ReactNode
  href: string
  prefetch?: boolean | null
  onPointerEnter?: React.PointerEventHandler<HTMLAnchorElement>
  className?: string
  onClick?: () => void
  passHref?: true
  [x: string]: any
}) => {
  const { countryCode } = useParams()
  // Preparing every visible link would make the server build dozens of whole
  // pages per visit. Prepare only the one the visitor is about to open.
  const [intent, setIntent] = useState(false)

  return (
    <Link
      href={`/${countryCode}${href}`}
      prefetch={prefetch ?? (intent ? null : false)}
      onPointerEnter={(event) => {
        setIntent(true)
        onPointerEnter?.(event)
      }}
      {...props}
    >
      {children}
    </Link>
  )
}

export default LocalizedClientLink
