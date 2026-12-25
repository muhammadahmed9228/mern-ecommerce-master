import { useEffect, useReducer, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { formatDate } from "../../blog/formatDate";
import { createPostApi, deletePostApi, getAdminPostApi, getAdminPostsApi, updatePostApi } from "../api/adminApi";
import ActionIcon from "../components/ActionIcon";
import BlogPostForm from "../components/BlogPostForm";
import FeatureGate from "../components/FeatureGate";
import Pagination from "../components/Pagination";

// Built pages are plain files that the server can't take back
const REBUILD_NOTE = "Rebuild the storefront to take its page offline too.";

const FILTERS = [["", "All"], ["published", "Published"], ["draft", "Drafts"]];

function BlogManager() {
  const [result, setResult] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // An article with its text, or "new"
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [version, reload] = useReducer((count) => count + 1, 0);

  useEffect(() => {
    let active = true;
    getAdminPostsApi({ page, ...(status && { status }) })
      .then(({ data }) => {
        if (!active) return;
        setResult(data);
        setHasError(false);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, [page, status, version]);

  const handleEdit = async (post) => {
    try {
      setEditing((await getAdminPostApi(post._id)).data);
    } catch (error) {
      toast.error(error.message || "The article couldn't be opened");
    }
  };

  const handleSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      if (editing === "new") await createPostApi(data);
      else await updatePostApi(editing._id, data);
      const isWithdrawn = editing.status === "published" && data.status === "draft";
      toast.success(data.status === "published" ? "Article published" : isWithdrawn ? `Article withdrawn. ${REBUILD_NOTE}` : "Draft saved");
      setEditing(null);
      reload();
    } catch (error) {
      toast.error(error.message || "Failed to save the article");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (post) => {
    if (!window.confirm(`Delete "${post.title}" for good?${post.status === "published" ? ` ${REBUILD_NOTE}` : ""}`)) return;
    try {
      await deletePostApi(post._id);
      toast.success("Article deleted");
      if (result.posts.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (error) {
      toast.error(error.message || "Failed to delete the article");
    }
  };

  if (editing) {
    return <BlogPostForm post={editing === "new" ? null : editing} onSubmit={handleSubmit} onCancel={() => setEditing(null)} isSubmitting={isSubmitting} />;
  }
  if (hasError) return <p className="py-10 text-neutral-700">Articles couldn't be loaded. Refresh the page to try again.</p>;
  if (!result) return <div className="py-10 text-center">Loading articles...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">Journal</h1>
        <button type="button" onClick={() => setEditing("new")} className="cursor-pointer bg-brand-dark px-4 py-2 text-sm text-white transition hover:bg-brand-primary">Write an article</button>
      </div>
      <div className="flex gap-6 border-b border-neutral-300 text-sm">
        {FILTERS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
            className={`-mb-px cursor-pointer border-b-2 pb-2 ${status === value ? "border-brand-dark font-semibold text-brand-dark" : "border-transparent text-neutral-600 hover:text-brand-dark"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {result.posts.length === 0 ? (
        <p className="max-w-md py-6 leading-relaxed text-neutral-700">
          {status ? "Nothing here at the moment." : "Share care guides, styling ideas or the story behind a product. Published articles appear in your store's journal."}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-lg border border-brand-secondary bg-white">
          {result.posts.map((post) => (
            <li key={post._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
              {post.coverImage?.url
                ? <img src={post.coverImage.url} alt="" loading="lazy" className="h-16 w-24 shrink-0 bg-brand-secondary/30 object-cover" />
                : <span className="h-16 w-24 shrink-0 bg-brand-secondary/30" />}
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-medium text-brand-dark">{post.title}</p>
                <p className={`mt-1 text-sm ${post.status === "published" ? "text-green-800" : "text-neutral-600"}`}>
                  {post.status === "published" ? `Published ${formatDate(post.publishedAt)}` : `Draft, last changed ${formatDate(post.updatedAt)}`}
                </p>
              </div>
              <div className="flex items-center gap-5 text-sm">
                {post.status === "published" && <Link to={`/journal/${post.slug}`} target="_blank" className="text-brand-dark hover:text-brand-primary" aria-label={`View ${post.title}`}><ActionIcon type="view" label="View" /></Link>}
                <button type="button" onClick={() => handleEdit(post)} aria-label={`Edit ${post.title}`} className="cursor-pointer text-brand-dark hover:text-brand-primary"><ActionIcon type="edit" label="Edit" /></button>
                <button type="button" onClick={() => handleDelete(post)} aria-label={`Delete ${post.title}`} className="cursor-pointer text-red-700 hover:text-red-900"><ActionIcon type="delete" label="Delete" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pages={result.pages} onPageChange={setPage} />
    </div>
  );
}

export default function AdminBlogPage() {
  return <FeatureGate feature="blog" name="Journal articles"><BlogManager /></FeatureGate>;
}
