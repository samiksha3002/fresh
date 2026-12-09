import "./blog.css"

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <div className="bg-[var(--kt-cream)] text-[var(--kt-primary)]">{children}</div>
}
