"use client"

import dynamic from "next/dynamic"

// Importing the wrapper starts Stripe. Keep it in its own file so that only the
// online checkout, which renders it, downloads it; "pay later" never uses it.
export default dynamic(() => import("./index"))
