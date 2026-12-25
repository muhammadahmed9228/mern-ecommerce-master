import { formatDate } from "../formatDate";

export default function PostMeta({ post, className = "" }) {
  return (
    <p className={`text-sm text-neutral-600 ${className}`}>
      <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
      {post.authorName && <>, by {post.authorName}</>}
    </p>
  );
}
