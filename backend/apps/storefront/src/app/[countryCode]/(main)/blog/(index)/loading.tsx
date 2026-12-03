export default function BlogLoading() {
  return <div role="status" aria-label="Loading journal" className="content-container py-16 motion-safe:animate-pulse">
    <span className="sr-only">Loading journal…</span>
    <div className="h-3 w-28 bg-[var(--kt-beige)]" /><div className="mt-8 h-12 w-3/4 bg-[var(--kt-sand)]" /><div className="mt-5 h-12 w-1/2 bg-[var(--kt-sand)]" />
    <div className="mt-12 aspect-[16/8] w-full bg-[var(--kt-sand)]" /><div className="mt-10 grid gap-8 sm:grid-cols-3">{[0, 1, 2].map((key) => <div key={key} className="h-48 bg-[var(--kt-sand)]" />)}</div>
  </div>
}
