import { NextRequest } from "next/server"
import { checkoutProxy } from "@lib/checkout-proxy"
export const maxDuration = 120
export const POST = (request: NextRequest) => checkoutProxy(request, "complete")
