import { useNavigate } from "react-router-dom"
import { ArticleEditor } from "../../../components/blog/article-editor"

const CreateArticlePage = () => {
  const navigate = useNavigate()
  return <ArticleEditor onBack={() => navigate("/blog-posts")} onSaved={(post) => navigate(`/blog-posts/${encodeURIComponent(post.id)}`, { replace: true })} />
}

export default CreateArticlePage
