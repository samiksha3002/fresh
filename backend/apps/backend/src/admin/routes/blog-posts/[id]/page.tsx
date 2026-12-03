import { Alert, Button, Container } from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useParams } from "react-router-dom"
import { ArticleEditor } from "../../../components/blog/article-editor"
import { blogApi, blogError } from "../../../lib/blog/api"

const EditArticlePage = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["blog-post", id], queryFn: ({ signal }) => blogApi.retrieve(id!, signal), enabled: !!id, retry: false,
  })
  if (isPending) return <Container><p role="status">Loading article…</p></Container>
  if (error || !data) return <Container className="space-y-4"><Alert variant="error" role="alert">{error ? blogError(error) : "Article not found."}</Alert><Button variant="secondary" onClick={() => void refetch()}>Retry</Button><Button variant="secondary" onClick={() => navigate("/blog-posts")}>Back to articles</Button></Container>
  return <ArticleEditor key={id} initialPost={data.blog_post} onBack={() => {
    void client.invalidateQueries({ queryKey: ["blog-posts"] })
    navigate("/blog-posts")
  }} onSaved={(post) => {
    client.setQueryData(["blog-post", id], { blog_post: post })
    void client.invalidateQueries({ queryKey: ["blog-posts"] })
  }} />
}

export default EditArticlePage
