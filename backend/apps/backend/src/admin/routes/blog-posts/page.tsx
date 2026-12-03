import { defineRouteConfig } from "@medusajs/admin-sdk"
import { DocumentText } from "@medusajs/icons"
import { Alert, Button, Container, Heading, Input, Label, Select, StatusBadge, Table } from "@medusajs/ui"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { blogApi, blogError } from "../../lib/blog/api"
import type { BlogStatus } from "../../lib/blog/types"

const BlogManagementPage = () => {
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<{ q: string; status: BlogStatus | "all"; offset: number }>({ q: "", status: "all", offset: 0 })
  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((current) => current.q === search ? current : { ...current, q: search, offset: 0 }), 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const { data, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["blog-posts", filters], queryFn: ({ signal }) => blogApi.list(filters, signal), retry: false,
  })

  return <Container className="p-0">
    <div className="flex items-center justify-between gap-4 border-b px-6 py-4">
      <div><Heading level="h1">Blog Management</Heading><p className="mt-1 text-sm text-ui-fg-subtle">Write, review and publish your articles.</p></div>
      <Button asChild><Link to="/blog-posts/create">Create article</Link></Button>
    </div>
    <div className="flex flex-wrap gap-4 border-b px-6 py-4">
      <div className="min-w-[220px] flex-1 space-y-2"><Label htmlFor="blog-search">Search articles</Label><Input id="blog-search" type="search" placeholder="Search title, slug, author or category" value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} /></div>
      <div className="w-44 space-y-2"><Label htmlFor="blog-status">Status</Label><Select value={filters.status} onValueChange={(status) => setFilters((current) => ({ ...current, status: status as BlogStatus | "all", offset: 0 }))}>
        <Select.Trigger id="blog-status"><Select.Value /></Select.Trigger>
        <Select.Content>{["all", "draft", "published", "archived"].map((status) => <Select.Item key={status} value={status}>{status === "all" ? "All statuses" : status[0].toUpperCase() + status.slice(1)}</Select.Item>)}</Select.Content>
      </Select></div>
    </div>
    <div aria-busy={isFetching}>
      {isFetching ? <p role="status" className="px-6 py-12 text-center text-sm text-ui-fg-subtle">Loading articles…</p>
        : isError ? <div className="space-y-3 p-6"><Alert variant="error" role="alert">{blogError(error)}</Alert><Button variant="secondary" onClick={() => void refetch()}>Retry</Button></div>
        : !data?.blog_posts.length ? <div className="p-12 text-center text-sm text-ui-fg-subtle">{filters.q || filters.status !== "all" ? "No articles match your search or status filter." : "No articles yet. Create your first article to get started."}</div>
        : <div className="overflow-x-auto"><Table>
          <Table.Header><Table.Row>{["Article", "Status", "Author", "Category", "Updated", ""].map((label) => <Table.HeaderCell key={label}>{label}</Table.HeaderCell>)}</Table.Row></Table.Header>
          <Table.Body>{data.blog_posts.map((post) => <Table.Row key={post.id}>
            <Table.Cell><Link className="font-medium text-ui-fg-interactive hover:underline" to={`/blog-posts/${encodeURIComponent(post.id)}`}>{post.title}</Link><p className="text-xs text-ui-fg-subtle">/{post.slug}</p></Table.Cell>
            <Table.Cell><StatusBadge color={post.status === "published" ? "green" : post.status === "archived" ? "grey" : "orange"}>{post.status}</StatusBadge></Table.Cell>
            <Table.Cell>{post.author}</Table.Cell><Table.Cell>{post.category || "—"}</Table.Cell>
            <Table.Cell>{new Date(post.updated_at).toLocaleDateString()}</Table.Cell>
            <Table.Cell><Button asChild variant="transparent" size="small"><Link aria-label={`Edit ${post.title}`} to={`/blog-posts/${encodeURIComponent(post.id)}`}>Edit</Link></Button></Table.Cell>
          </Table.Row>)}</Table.Body>
        </Table></div>}
    </div>
    <div className="flex items-center justify-between gap-4 border-t px-6 py-4 text-sm text-ui-fg-subtle">
      <span>{data && !isError ? `${data.count} article${data.count === 1 ? "" : "s"} · Page ${Math.floor(filters.offset / 20) + 1}` : "Articles"}</span>
      <div className="flex gap-2"><Button variant="secondary" disabled={isFetching || filters.offset === 0} onClick={() => setFilters((current) => ({ ...current, offset: Math.max(0, current.offset - 20) }))}>Previous</Button><Button variant="secondary" disabled={isFetching || !data || filters.offset + 20 >= data.count} onClick={() => setFilters((current) => ({ ...current, offset: current.offset + 20 }))}>Next</Button></div>
    </div>
  </Container>
}

export const config = defineRouteConfig({ label: "Blog Management", icon: DocumentText, rank: 11 })
export default BlogManagementPage
