"use server"

import { sdk } from "@lib/config"
import medusaError from "@lib/util/medusa-error"
import { HttpTypes } from "@medusajs/types"
import { getCacheOptions } from "./cookies"
import { cache } from "react"

export const listRegions = cache(async (maxAge = 60) => {
  return sdk.client
    .fetch<{ regions: HttpTypes.StoreRegion[] }>(`/store/regions`, {
      method: "GET",
      // Every page needs these and they almost never change. Kept short so a
      // replaced region is picked up without a restart.
      next: { revalidate: maxAge, tags: ["regions"] },
      cache: "force-cache",
      signal: AbortSignal.timeout(10000),
    })
    // Preserve SDK failures and Next.js dynamic-render control flow unchanged.
    .then(({ regions }) => regions)
})

export const retrieveRegion = async (id: string) => {
  const next = {
    ...(await getCacheOptions(["regions", id].join("-"))),
  }

  return sdk.client
    .fetch<{ region: HttpTypes.StoreRegion }>(`/store/regions/${id}`, {
      method: "GET",
      next,
      cache: "force-cache",
    })
    .then(({ region }) => region)
    .catch(medusaError)
}

export const getRegion = async (countryCode: string) => {
  // Do not retain region IDs indefinitely or turn outages into 404s.
  const regions = await listRegions()
  const country = (countryCode || "us").toLowerCase()
  return regions.find((region) =>
    region.countries?.some((entry) => entry.iso_2?.toLowerCase() === country)
  ) ?? null
}
