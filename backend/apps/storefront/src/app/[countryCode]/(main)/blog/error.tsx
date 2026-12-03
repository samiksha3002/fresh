"use client"

import LocalizedClientLink from "@modules/common/components/localized-client-link"

export default function BlogError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="content-container py-24 text-center" role="alert">
    <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kt-accent)]">A brief pause</p>
    <h1 className="mt-6 text-4xl tracking-[-0.04em]">The journal is temporarily unavailable.</h1>
    <p className="mt-5 text-sm leading-7 text-[var(--kt-secondary)]">We couldn’t load this page. Please try again shortly.</p>
    <div className="mt-8 flex flex-wrap justify-center gap-6 text-xs"><button onClick={reset} className="border-b border-[var(--kt-primary)] pb-2">Try again</button><LocalizedClientLink href="/store" className="border-b border-[var(--kt-border-strong)] pb-2">Explore the collection</LocalizedClientLink></div>
  </section>
}
