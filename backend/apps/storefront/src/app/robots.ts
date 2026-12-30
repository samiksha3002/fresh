import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // The sign-in page may appear in search. "$" ends the address there, so
      // everything below it stays closed: the longest matching rule wins.
      allow: ["/", "/*/account$"],
      disallow: [
        "/api/",
        "/account",
        "/cart",
        "/checkout",
        "/order/",
        "/*/account",
        "/*/cart",
        "/*/checkout",
        "/*/order/",
      ],
    },
    sitemap: "https://www.koveatouch.com/sitemap.xml",
  }
}
