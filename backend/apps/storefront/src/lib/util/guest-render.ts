import { cache } from "react"

// One value per rendered page, never shared between visitors.
const render = cache(() => ({ guest: false }))

export const GUEST_CACHE_TAG = "guest-catalog"
export const GUEST_CACHE_SECONDS = 60

// Wraps the entry points in app/guest so that catalogue reads made while
// building a shared page may be reused. Shoppers' pages keep reading live data.
// Only visits without meaningful query values get here, so none are passed on
// (reading them would also stop Next.js from caching the page).
export function guest<Props, Result>(entry: (props: Props) => Result) {
  return (props: Omit<Props, "searchParams">): Result => {
    render().guest = true
    return entry({ ...props, searchParams: Promise.resolve({}) } as Props)
  }
}

export const isGuestRender = () => render().guest
