import { Button, Label, Textarea } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { renderMarkdown } from "../../lib/blog/markdown"

export function MarkdownEditor({ value, onChange, error, disabled }: {
  value: string; onChange: (value: string) => void; error?: string; disabled?: boolean
}) {
  const [preview, setPreview] = useState(false)
  const html = useMemo(() => preview ? renderMarkdown(value) : "", [value, preview])
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="blog-content">Markdown content *</Label>
        <div className="flex gap-2" role="group" aria-label="Editor view">
          <Button type="button" size="small" variant={preview ? "transparent" : "secondary"} aria-pressed={!preview} onClick={() => setPreview(false)}>Write</Button>
          <Button type="button" size="small" variant={preview ? "secondary" : "transparent"} aria-pressed={preview} onClick={() => setPreview(true)}>Preview</Button>
        </div>
      </div>
      {preview ? (
        <div role="region" aria-label="Markdown preview" className="min-h-[360px] break-words rounded-lg border border-ui-border-base bg-ui-bg-subtle p-4 text-ui-fg-base [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:my-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:my-3 [&_h3]:font-semibold [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:overflow-auto [&_pre]:rounded [&_pre]:bg-ui-bg-base [&_pre]:p-3 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_a]:text-ui-fg-interactive [&_a]:underline [&_table]:border-collapse [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2"
          dangerouslySetInnerHTML={{ __html: html || "<p>Nothing to preview yet.</p>" }} />
      ) : (
        <Textarea id="blog-content" value={value} onChange={(event) => onChange(event.target.value)} rows={18} disabled={disabled}
          aria-required="true" aria-invalid={!!error} aria-describedby={error ? "blog-content-error" : "blog-content-help"}
          className="font-mono" placeholder={"# Article heading\n\nWrite your article in Markdown…"} />
      )}
      <p id="blog-content-help" className="text-xs text-ui-fg-subtle">Markdown supports headings, links, lists, code and tables. HTML is shown as text; images are represented by their alt text.</p>
      {error && <p id="blog-content-error" className="text-sm text-ui-fg-error">{error}</p>}
    </div>
  )
}
