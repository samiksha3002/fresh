import LocalizedClientLink from "@modules/common/components/localized-client-link"

export default function BlogNotFound() {
  return <section className="content-container py-24 text-center">
    <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kt-accent)]">The Kovea Edit</p>
    <h1 className="mt-6 text-4xl tracking-[-0.04em]">This page isn’t available.</h1>
    <p className="mt-5 text-sm leading-7 text-[var(--kt-secondary)]">Explore our latest published stories for a little inspiration.</p>
    <LocalizedClientLink href="/blog" className="mt-8 inline-block border-b border-[var(--kt-primary)] pb-2 text-xs">Back to the journal</LocalizedClientLink>
  </section>
}
