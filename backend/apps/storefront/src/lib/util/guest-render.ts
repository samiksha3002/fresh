import { cache } from "react"

// One value per rendered page, never shared between visitors.
const render = cache(() => ({ guest: false }))

export const GUEST_CACHE_TAG = "guest-catalog"
// Rebuilding pages is what uses the hosting plan's CPU time. Must match the
// "revalidate" value written out in every file of app/guest (Next.js only
// accepts a plain number there).
export const GUEST_CACHE_SECONDS = 3600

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

// Later list pages: the page number comes from the path and is handed on as the
// query value that the original page expects.
export function guestList<Params extends object, Result>(
  entry: (props: { params: Promise<Params>; searchParams: Promise<{ page?: string }> }) => Result
) {
  return (props: { params: Promise<Params & { page: string }> }): Result => {
    render().guest = true
    return entry({ params: props.params, searchParams: props.params.then(({ page }) => ({ page })) })
  }
}

export const isGuestRender = () => render().guest
