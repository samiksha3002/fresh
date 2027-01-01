import { isTrackingParameter } from "./canonical-url"

// Visitors with none of these cookies all receive exactly the same page, so it
// can be cached. Everyone else gets a page rendered for them.
export const PERSONAL_COOKIES = ["_medusa_jwt", "_medusa_cart_id", "_medusa_locale"]
export const GUEST_PREFIX = "/guest"

const publicPages =
  /^\/(?:us|gb|au)(?:\/(?:store|about|contact|faq|how-to-order|privacy-policy|refund-policy|shipping-policy|terms-of-service|blog|blog\/[^/]+|products\/[^/]+|collections\/[^/]+|categories\/.+))?\/?$/

// Page 2 and later of the store and category lists. The number moves into the
// path because a cached page cannot read the query.
const pagedLists = /^\/(?:us|gb|au)\/(?:store|categories\/.+?)\/?$/
const laterPage = /^(?:[2-9]|[1-9]\d{1,2})$/
const PAGE_SEGMENT = "list-page"

function laterPageNumber(pathname: string, searchParams: URLSearchParams) {
  const pages = searchParams.getAll("page")
  return pages.length === 1 && laterPage.test(pages[0]) && pagedLists.test(pathname) ? pages[0] : null
}

export function guestPath(pathname: string, searchParams: URLSearchParams) {
  const page = laterPageNumber(pathname, searchParams)
  const [, country, ...rest] = pathname.split("/")
  return [GUEST_PREFIX, country, ...(page ? [PAGE_SEGMENT, page] : []), ...rest].join("/")
}

export function isGuestPage(
  method: string,
  pathname: string,
  searchParams: URLSearchParams,
  hasCookie: (name: string) => boolean
) {
  return (
    (method === "GET" || method === "HEAD") &&
    publicPages.test(pathname) &&
    !PERSONAL_COOKIES.some(hasCookie) &&
    // Sorting, filters, pages and variants change the content: render those live.
    Array.from(searchParams.keys()).every(
      (key) => key === "_rsc" || isTrackingParameter(key) ||
        (key === "page" && laterPageNumber(pathname, searchParams) !== null)
    )
  )
}

// Pre-rendered pages see the internal address; links must use the public one.
export function publicPath(pathname: string) {
  return pathname.startsWith(`${GUEST_PREFIX}/`)
    ? pathname.slice(GUEST_PREFIX.length).replace(new RegExp(`^(/[^/]+)/${PAGE_SEGMENT}/\\d+(?=/)`), "$1")
    : pathname
}
