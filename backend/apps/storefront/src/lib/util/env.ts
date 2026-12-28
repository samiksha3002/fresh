import { CANONICAL_ORIGIN } from "./canonical-url"

// Share images and other absolute addresses must never point at localhost on
// the public site.
export const getBaseURL = () => {
  return (
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.NODE_ENV === "production"
      ? CANONICAL_ORIGIN
      : "https://localhost:8000")
  )
}
