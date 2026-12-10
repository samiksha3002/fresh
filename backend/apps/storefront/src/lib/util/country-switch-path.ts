type Search = Pick<URLSearchParams, "getAll">

// Carry catalog state only. Account return URLs and checkout steps belong to
// their original flow and must not be copied into another market.
export function countrySwitchPath(pathname: string, search: Search) {
  const path = pathname.replace(/^\/(us|gb|au)(?=\/|$)/, "")
  if (path !== "/store" && !/^\/(categories|collections)\//.test(path)) return path
  const query = new URLSearchParams()
  const single = (key: string) => {
    const values = search.getAll(key)
    return values.length === 1 ? values[0] : undefined
  }
  for (const key of ["category", "concern"]) {
    const value = single(key)?.trim()
    if (value && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value)) query.set(key, value)
  }
  const sort = single("sortBy")
  if (sort && ["created_at", "price_asc", "price_desc"].includes(sort)) query.set("sortBy", sort)
  const page = single("page")
  if (page && /^[1-9]\d*$/.test(page) && Number.isSafeInteger(Number(page))) query.set("page", page)
  return `${path}${query.size ? `?${query.toString()}` : ""}`
}
