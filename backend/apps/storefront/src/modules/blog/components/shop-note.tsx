import Link from "next/link"

export default function BlogShopNote({ countryCode }: { countryCode: string }) {
  return <aside className="mt-16 border border-[var(--kt-border)] bg-[var(--kt-sand)] px-6 py-10 sm:px-10">
    <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--kt-accent)]">A little care, every day</p>
    <h2 className="mt-4 text-3xl font-normal tracking-[-0.035em]">Make room for your ritual.</h2>
    <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--kt-secondary)]">Explore skincare and everyday essentials, thoughtfully selected for your routine.</p>
    <Link href={`/${countryCode}/store`} className="mt-6 inline-flex items-center gap-5 border-b border-[var(--kt-border-strong)] pb-2 text-[10px] uppercase tracking-[0.18em]">Explore the collection <span aria-hidden="true">↗</span></Link>
  </aside>
}
