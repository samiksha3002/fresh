import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import BlogManagementPage from "../page"
import { blogApi } from "../../../lib/blog/api"

jest.mock("../../../lib/blog/api", () => ({ ...jest.requireActual("../../../lib/blog/api"), blogApi: { list: jest.fn() } }))

const row = { id: "blog_1", title: "Skin care", slug: "skin-care", status: "draft", author: "Kovea", category: "Skin", updated_at: "2026-12-02T00:00:00Z" }
const setup = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}><MemoryRouter><BlogManagementPage /></MemoryRouter></QueryClientProvider>)

beforeEach(() => {
  jest.clearAllMocks()
  ;(blogApi.list as jest.Mock).mockResolvedValue({ blog_posts: [row], count: 25 })
})

it("shows a loading state, article list and create/edit navigation", async () => {
  setup()
  expect(screen.getByRole("status").textContent).toContain("Loading")
  expect(await screen.findByRole("link", { name: "Skin care" })).toBeTruthy()
  expect(screen.getByRole("link", { name: "Create article" }).getAttribute("href")).toBe("/blog-posts/create")
  expect(screen.getByRole("link", { name: "Edit Skin care" }).getAttribute("href")).toBe("/blog-posts/blog_1")
})

it("searches the entire API collection and resets pagination", async () => {
  setup()
  await screen.findByText("Skin care")
  fireEvent.click(screen.getByRole("button", { name: "Next" }))
  await waitFor(() => expect(blogApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 20 }), expect.anything()))
  fireEvent.change(screen.getByLabelText("Search articles"), { target: { value: "health" } })
  await waitFor(() => expect(blogApi.list).toHaveBeenLastCalledWith({ q: "health", status: "all", offset: 0 }, expect.anything()))
})

it("filters by article status", async () => {
  const user = userEvent.setup()
  setup()
  await screen.findByText("Skin care")
  await user.click(screen.getByRole("combobox"))
  await user.click(await screen.findByRole("option", { name: "Published" }))
  await waitFor(() => expect(blogApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "published", offset: 0 }), expect.anything()))
})

it("shows request errors and supports retry", async () => {
  ;(blogApi.list as jest.Mock).mockRejectedValueOnce(new Error("Session expired"))
  setup()
  expect((await screen.findByRole("alert")).textContent).toContain("Session expired")
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  expect(await screen.findByText("Skin care")).toBeTruthy()
})

it("shows an empty state", async () => {
  ;(blogApi.list as jest.Mock).mockResolvedValue({ blog_posts: [], count: 0 })
  setup()
  expect(await screen.findByText(/No articles yet/)).toBeTruthy()
  expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true)
})
