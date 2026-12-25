import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SEO from "../../../components/SEO";
import { getPostJsonLd, getPostSeo } from "../../../config/seo";
import NotFoundPage from "../../../pages/NotFoundPage";
import { getPostApi } from "../api/blogApi";
import JournalGate from "../components/JournalGate";
import PostMeta from "../components/PostMeta";

function JournalPost({ slug }) {
  const [post, setPost] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    getPostApi(slug)
      .then(({ data }) => {
        if (active) setPost(data);
      })
      .catch((failure) => {
        if (active) setError(failure);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (error?.statusCode === 404) return <NotFoundPage />;
  if (error) return <p className="mx-auto max-w-2xl px-4 py-20 text-neutral-700">This article couldn't be loaded. Refresh the page to try again.</p>;
  if (!post) return <p role="status" className="mx-auto max-w-2xl px-4 py-20 text-neutral-600">Loading article...</p>;

  return (
    <article className="px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <SEO {...getPostSeo(post)} canonicalPath={`/journal/${post.slug}`} image={post.coverImage?.url} type="article" jsonLd={getPostJsonLd(post)} />
      <header className="mx-auto max-w-2xl">
        <Link to="/journal" className="text-sm font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary">Journal</Link>
        <h1 className="mt-5 text-4xl font-semibold leading-tight text-brand-dark sm:text-5xl">{post.title}</h1>
        {post.excerpt && <p className="mt-4 text-lg leading-relaxed text-neutral-700">{post.excerpt}</p>}
        <PostMeta post={post} className="mt-5" />
      </header>
      {post.coverImage?.url && <img src={post.coverImage.url} alt="" className="mx-auto mt-10 max-h-[36rem] w-full max-w-4xl object-cover" />}
      {/* The server removes everything but plain formatting when an article is saved */}
      <div className="article-content mx-auto mt-10 max-w-2xl" dangerouslySetInnerHTML={{ __html: post.contentHtml }} />
      {post.tags.length > 0 && (
        <footer className="mx-auto mt-12 flex max-w-2xl flex-wrap gap-x-5 gap-y-2 border-t border-brand-secondary pt-5 text-sm">
          <span className="text-neutral-600">More about</span>
          {post.tags.map((tag) => (
            <Link key={tag} to={`/journal?tag=${encodeURIComponent(tag)}`} className="font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary">{tag}</Link>
          ))}
        </footer>
      )}
    </article>
  );
}

export default function JournalPostPage() {
  const { slug } = useParams();
  return <JournalGate><JournalPost key={slug} slug={slug} /></JournalGate>;
}
