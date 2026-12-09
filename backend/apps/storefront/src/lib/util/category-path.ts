// Stored category handles can contain both slashes and reserved characters.
export function categoryPath(handle: string) {
  return `/categories/${handle.split("/").map(encodeURIComponent).join("/")}`
}
