import { Alert, Button, Container, Heading, Input, Label, StatusBadge, Textarea, usePrompt } from "@medusajs/ui"
import { useEffect, useRef, useState } from "react"
import type { FormEvent } from "react"
import { blogApi, blogError } from "../../lib/blog/api"
import { articleForm, articlePayload, suggestSlug, validateArticle } from "../../lib/blog/form"
import type { ArticleForm, BlogPost } from "../../lib/blog/types"
import { MarkdownEditor } from "./markdown-editor"

type Action = "save" | "publish" | "unpublish" | "archive" | "delete"
type Props = { initialPost?: BlogPost; onSaved: (post: BlogPost) => void; onBack: () => void }

export function ArticleEditor({ initialPost, onSaved, onBack }: Props) {
  const [post, setPost] = useState(initialPost)
  const [form, setForm] = useState(() => articleForm(initialPost))
  const [savedForm, setSavedForm] = useState(() => JSON.stringify(articleForm(initialPost)))
  const [slugEdited, setSlugEdited] = useState(!!initialPost)
  const [errors, setErrors] = useState<Partial<Record<keyof ArticleForm, string>>>({})
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [pending, setPending] = useState<Action | null>(null)
  const busy = useRef(false)
  const confirm = usePrompt()
  const dirty = JSON.stringify(form) !== savedForm

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  function change(key: keyof ArticleForm, value: string) {
    setNotice("")
    setErrors((current) => ({ ...current, [key]: undefined }))
    setForm((current) => ({ ...current, [key]: value,
      ...(key === "title" && !slugEdited ? { slug: suggestSlug(value) } : {}),
    }))
    if (key === "slug") setSlugEdited(true)
  }

  async function back() {
    if (pending) return
    if (!dirty || await confirm({ title: "Discard unsaved changes?", description: "Your unsaved article changes will be lost.", confirmText: "Discard changes", cancelText: "Keep editing", variant: "danger" })) onBack()
  }

  async function perform(action: Action) {
    if (busy.current) return
    busy.current = true
    setPending(action)
    setError("")
    setNotice("")
    try {
      if (action === "save" || action === "publish") {
        const validation = validateArticle(form)
        setErrors(validation)
        if (Object.keys(validation).length) {
          setError("Please correct the highlighted fields before saving.")
          document.getElementById(`blog-${Object.keys(validation)[0]}`)?.focus()
          return
        }
      }
      if (action === "publish" || (action === "save" && post?.status === "published")) {
        if (!await confirm({ title: action === "publish" ? "Publish article?" : "Save published changes?",
          description: "These article changes will be publicly available immediately.",
          confirmText: action === "publish" ? "Publish article" : "Save changes", cancelText: "Keep editing" })) return
      }
      if (action === "delete") {
        if (!post || !await confirm({ title: "Delete article?", description: `“${post.title}” will be removed from the blog.`, confirmText: "Delete article", cancelText: "Cancel", variant: "danger" })) return
        await blogApi.remove(post.id)
        onBack()
        return
      }
      let current = post
      if (action === "save" || action === "publish") {
        current = (await blogApi.save(post?.id, articlePayload(form))).blog_post
        // Retain the new ID even if the following publication request fails.
        setPost(current)
        setSavedForm(JSON.stringify(form))
      }
      if (!current) return
      if (action !== "save") current = (await blogApi.action(current.id, action)).blog_post
      setPost(current)
      setNotice(action === "save" ? "Article saved." : action === "publish" ? "Article published." : action === "unpublish" ? "Article returned to draft." : "Article archived.")
      if (action === "save" || action === "publish") onSaved(current)
    } catch (cause) {
      setError(blogError(cause))
    } finally {
      busy.current = false
      setPending(null)
    }
  }

  const field = (key: Exclude<keyof ArticleForm, "content">, label: string, max: number, multiline = false, required = false, help?: string) => {
    const props = { id: `blog-${key}`, value: form[key], disabled: !!pending,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(key, event.target.value),
      "aria-required": required, "aria-invalid": !!errors[key], "aria-describedby": `blog-${key}-help`, maxLength: max,
    }
    return <div className="space-y-2">
      <Label htmlFor={props.id}>{label}{required ? " *" : ""}</Label>
      {multiline ? <Textarea {...props} rows={3} /> : <Input {...props} />}
      <div id={`blog-${key}-help`}>
        {errors[key] && <p className="text-sm text-ui-fg-error">{errors[key]}</p>}
        {help && <p className="text-xs text-ui-fg-subtle">{help}</p>}
      </div>
    </div>
  }

  return <form noValidate onSubmit={(event: FormEvent) => { event.preventDefault(); void perform("save") }} className="space-y-4">
    <Container className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4">
        <div className="space-y-1">
          <Heading level="h1">{post ? "Edit article" : "Create article"}</Heading>
          <div className="flex items-center gap-3 text-sm text-ui-fg-subtle">
            <StatusBadge color={post?.status === "published" ? "green" : post?.status === "archived" ? "grey" : "orange"}>{post?.status ?? "draft"}</StatusBadge>
            {dirty && <span>Unsaved changes</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => void back()} disabled={!!pending}>Back to articles</Button>
          <Button type="submit" isLoading={pending === "save"} disabled={!!pending}>{!post || post.status === "draft" ? "Save draft" : "Save changes"}</Button>
          {post?.status !== "published" && <Button type="button" variant="secondary" isLoading={pending === "publish"} disabled={!!pending} onClick={() => void perform("publish")}>Publish</Button>}
          {post?.status === "published" && <Button type="button" variant="secondary" isLoading={pending === "unpublish"} disabled={!!pending} onClick={() => void perform("unpublish")}>Unpublish</Button>}
          {post && post.status !== "archived" && <Button type="button" variant="secondary" isLoading={pending === "archive"} disabled={!!pending} onClick={() => void perform("archive")}>Archive</Button>}
          {post && <Button type="button" variant="danger" isLoading={pending === "delete"} disabled={!!pending} onClick={() => void perform("delete")}>Delete</Button>}
        </div>
      </div>
      <div className="space-y-6 px-6 py-5">
        {error && <Alert variant="error" role="alert">{error}</Alert>}
        {notice && <Alert variant="success" role="status">{notice}</Alert>}
        {post?.status === "published" && <p className="text-sm text-ui-fg-subtle">This article is live. Saving changes updates the published article.</p>}
        {field("title", "Title", 250, false, true)}
        {field("slug", "Slug", 200, false, true, "Lowercase letters, numbers and hyphens. Changing a published slug changes its URL.")}
        {field("excerpt", "Excerpt", 1000, true)}
        <MarkdownEditor value={form.content} onChange={(value) => change("content", value)} error={errors.content} disabled={!!pending} />
      </div>
    </Container>
    <Container className="space-y-5">
      <Heading level="h2">Article details</Heading>
      <div className="grid gap-5 md:grid-cols-2">
        {field("cover_image_url", "Cover image URL", 2048)}
        {field("cover_image_alt", "Cover image alt text", 500)}
        {field("author", "Author", 200, false, true)}
        {field("category", "Category", 100)}
      </div>
      {field("tags", "Tags", 3030, false, false, "Separate tags with commas. Up to 30 tags.")}
    </Container>
    <Container className="space-y-5">
      <Heading level="h2">Search engine details</Heading>
      {field("seo_title", "SEO title", 250)}
      {field("meta_description", "Meta description", 500, true)}
    </Container>
    {post && <p className="px-2 text-xs text-ui-fg-subtle">Created {new Date(post.created_at).toLocaleString()} · Updated {new Date(post.updated_at).toLocaleString()}{post.published_at ? ` · Published ${new Date(post.published_at).toLocaleString()}` : ""}</p>}
  </form>
}
