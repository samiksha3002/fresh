import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ArticleEditor } from "../article-editor"
import { blogApi } from "../../../lib/blog/api"
import type { BlogPost } from "../../../lib/blog/types"

const mockConfirm = jest.fn()
jest.mock("@medusajs/ui", () => ({ ...jest.requireActual("@medusajs/ui"), usePrompt: () => mockConfirm }))
jest.mock("../../../lib/blog/api", () => ({ ...jest.requireActual("../../../lib/blog/api"), blogApi: { save: jest.fn(), action: jest.fn(), remove: jest.fn() } }))

const post: BlogPost = {
  id: "blog_1", title: "Skin care", slug: "skin-care", content: "# Hello", author: "Kovea",
  excerpt: "Summary", cover_image_url: "https://example.com/cover.png", cover_image_alt: "Cover",
  category: "Skin", tags: ["skin", "care"], seo_title: "SEO", meta_description: "Description",
  status: "draft", created_at: "2026-12-02T00:00:00Z", updated_at: "2026-12-02T00:00:00Z", published_at: null,
}
const setup = (initialPost?: BlogPost) => {
  const onSaved = jest.fn(), onBack = jest.fn()
  render(<ArticleEditor initialPost={initialPost} onSaved={onSaved} onBack={onBack} />)
  return { onSaved, onBack }
}
const click = (label: string) => fireEvent.click(screen.getByRole("button", { name: label }))

beforeEach(() => {
  jest.clearAllMocks()
  mockConfirm.mockResolvedValue(true)
  ;(blogApi.save as jest.Mock).mockResolvedValue({ blog_post: post })
  ;(blogApi.action as jest.Mock).mockImplementation(async (_id, action) => ({ blog_post: { ...post, status: action === "publish" ? "published" : action === "archive" ? "archived" : "draft" } }))
  ;(blogApi.remove as jest.Mock).mockResolvedValue({ deleted: true })
})

it("validates empty forms without making a request and suggests an editable slug", async () => {
  setup()
  click("Save draft")
  expect(await screen.findByRole("alert")).toBeTruthy()
  expect(blogApi.save).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Healthy Skin" } })
  expect((screen.getByLabelText("Slug *") as HTMLInputElement).value).toBe("healthy-skin")
  fireEvent.change(screen.getByLabelText("Slug *"), { target: { value: "custom" } })
  fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Other Title" } })
  expect((screen.getByLabelText("Slug *") as HTMLInputElement).value).toBe("custom")
})

it("loads existing metadata and saves drafts without sending server fields", async () => {
  const { onSaved } = setup(post)
  expect((screen.getByLabelText("Tags") as HTMLInputElement).value).toBe("skin, care")
  fireEvent.change(screen.getByLabelText("SEO title"), { target: { value: "Updated SEO" } })
  click("Save draft")
  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  expect(blogApi.save).toHaveBeenCalledWith("blog_1", expect.objectContaining({ seo_title: "Updated SEO", tags: ["skin", "care"], cover_image_alt: "Cover" }))
  expect((blogApi.save as jest.Mock).mock.calls[0][1]).not.toHaveProperty("status")
  expect(mockConfirm).not.toHaveBeenCalled()
})

it("renders a safe Markdown preview without losing editor content", () => {
  setup(post)
  fireEvent.change(screen.getByLabelText("Markdown content *"), { target: { value: "# Preview\n\n<script>alert(1)</script>" } })
  click("Preview")
  const preview = screen.getByRole("region", { name: "Markdown preview" })
  expect(preview.querySelector("h1")?.textContent).toBe("Preview")
  expect(preview.querySelector("script")).toBeNull()
  click("Write")
  expect((screen.getByLabelText("Markdown content *") as HTMLTextAreaElement).value).toContain("<script>")
})

it("makes no writes when publish or delete confirmation is cancelled", async () => {
  mockConfirm.mockResolvedValue(false)
  setup(post)
  await act(async () => { click("Publish") })
  expect(mockConfirm).toHaveBeenCalledTimes(1)
  expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(false)
  expect(blogApi.save).not.toHaveBeenCalled()
  expect(blogApi.action).not.toHaveBeenCalled()
  await act(async () => { click("Delete") })
  expect(mockConfirm).toHaveBeenCalledTimes(2)
  expect(blogApi.remove).not.toHaveBeenCalled()
})

it("waits for publication confirmation before saving and publishing", async () => {
  let approve!: (value: boolean) => void
  mockConfirm.mockReturnValue(new Promise<boolean>((resolve) => { approve = resolve }))
  setup(post)
  click("Publish")
  expect(blogApi.save).not.toHaveBeenCalled()
  expect((screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement).disabled).toBe(true)
  approve(true)
  await waitFor(() => expect(blogApi.action).toHaveBeenCalledWith("blog_1", "publish"))
})

it("confirms updates to already published articles", async () => {
  setup({ ...post, status: "published" })
  click("Save changes")
  await waitFor(() => expect(blogApi.save).toHaveBeenCalled())
  expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ title: "Save published changes?" }))
})

it.each([["Unpublish", "unpublish", "published"], ["Archive", "archive", "draft"]] as const)("performs %s through the authenticated API", async (button, action, status) => {
  setup({ ...post, status })
  click(button)
  await waitFor(() => expect(blogApi.action).toHaveBeenCalledWith("blog_1", action))
  expect(blogApi.save).not.toHaveBeenCalled()
})

it("requires confirmation before deleting, then returns to the list", async () => {
  const { onBack } = setup(post)
  click("Delete")
  await waitFor(() => expect(onBack).toHaveBeenCalled())
  expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ title: "Delete article?" }))
  expect(blogApi.remove).toHaveBeenCalledWith("blog_1")
})

it("preserves form content after a save error", async () => {
  ;(blogApi.save as jest.Mock).mockRejectedValue(new Error("This slug is already in use."))
  setup(post)
  fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Keep my edits" } })
  click("Save draft")
  expect((await screen.findByRole("alert")).textContent).toContain("slug")
  expect((screen.getByLabelText("Title *") as HTMLInputElement).value).toBe("Keep my edits")
})

it("retains a created ID if publishing fails, preventing duplicate creation on retry", async () => {
  ;(blogApi.action as jest.Mock).mockRejectedValueOnce(new Error("Publishing failed"))
  setup()
  for (const [label, value] of [["Title *", "Skin"], ["Author *", "Kovea"], ["Markdown content *", "# Skin"]]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  click("Publish")
  expect((await screen.findByRole("alert")).textContent).toBe("Publishing failed")
  click("Publish")
  await waitFor(() => expect(blogApi.save).toHaveBeenCalledTimes(2))
  expect((blogApi.save as jest.Mock).mock.calls[1][0]).toBe("blog_1")
})
