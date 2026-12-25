import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SEO from "../../../components/SEO";
import { pageSeo } from "../../../config/seo";
import { getPostsApi } from "../api/blogApi";
import JournalGate from "../components/JournalGate";
import PostMeta from "../components/PostMeta";

const LINK = "text-sm font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary";

function Cover({ post, className, loading = "lazy" }) {
  if (!post.coverImage?.url) return null;
  return (
    <Link to={`/journal/${post.slug}`} tabIndex={-1} aria-hidden="true" className={`block overflow-hidden bg-brand-secondary/40 ${className}`}>
      <img src={post.coverImage.url} alt="" loading={loading} className="h-full w-full object-cover" />
    </Link>
  );
}

function LeadPost({ post }) {
  return (
    <article className={`grid items-center gap-6 md:gap-10 ${post.coverImage?.url ? "md:grid-cols-[1.4fr_1fr]" : ""}`}>
      <Cover post={post} className="aspect-[3/2]" loading="eager" />
      <div>
        <h2 className="text-3xl font-semibold leading-tight text-brand-dark sm:text-4xl">
          <Link to={`/journal/${post.slug}`} className="hover:text-brand-primary">{post.title}</Link>
        </h2>
        {post.excerpt && <p className="mt-4 max-w-prose leading-relaxed text-neutral-700">{post.excerpt}</p>}
        <PostMeta post={post} className="mt-4" />
      </div>
    </article>
  );
}

function PostCard({ post }) {
  return (
    <article>
      <Cover post={post} className="mb-4 aspect-[3/2]" />
      <h2 className="text-2xl font-semibold leading-snug text-brand-dark">
        <Link to={`/journal/${post.slug}`} className="hover:text-brand-primary">{post.title}</Link>
      </h2>
      {post.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-neutral-700">{post.excerpt}</p>}
      <PostMeta post={post} className="mt-3" />
    </article>
  );
}

function PostList({ page, tag }) {
  const [result, setResult] = useState(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    getPostsApi({ page, ...(tag && { tag }) })
      .then(({ data }) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, [page, tag]);

  if (hasError) return <p className="py-10 text-neutral-700">The journal couldn't be loaded. Refresh the page to try again.</p>;
  if (!result) return <p role="status" className="py-10 text-neutral-600">Loading articles...</p>;
  if (result.posts.length === 0) {
    return <p className="py-10 text-neutral-700">{tag ? `There are no articles about ${tag} yet.` : "Our first article is on its way. Please check back soon."}</p>;
  }

  const [lead, ...rest] = page === 1 && !tag ? result.posts : [null, ...result.posts];
  const toPage = (number) => `/journal?${new URLSearchParams({ ...(tag && { tag }), ...(number > 1 && { page: number }) })}`;
  return (
    <>
      {lead && <LeadPost post={lead} />}
      {rest.length > 0 && (
        <div className={`grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 ${lead ? "mt-14 border-t border-brand-secondary pt-12" : ""}`}>
          {rest.map((post) => <PostCard key={post._id} post={post} />)}
        </div>
      )}
      {result.pages > 1 && (
        <nav aria-label="Journal pages" className="mt-14 flex items-center justify-between border-t border-brand-secondary pt-6">
          {page > 1 ? <Link to={toPage(page - 1)} className={LINK}>Newer articles</Link> : <span />}
          <span className="text-sm text-neutral-600">Page {page} of {result.pages}</span>
          {page < result.pages ? <Link to={toPage(page + 1)} className={LINK}>Older articles</Link> : <span />}
        </nav>
      )}
    </>
  );
}

function Journal() {
  const [searchParams] = useSearchParams();
  const tag = searchParams.get("tag")?.trim().slice(0, 40) || "";
  const page = Math.max(1, Math.trunc(Number(searchParams.get("page"))) || 1);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <SEO {...pageSeo.journal} canonicalPath="/journal" noindex={Boolean(tag) || page > 1} />
      <header className="mb-10 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h1 className="text-5xl font-semibold text-brand-dark">Journal</h1>
        {tag && <p className="text-neutral-700">Articles about <strong className="font-semibold text-brand-dark">{tag}</strong>. <Link to="/journal" className={LINK}>Show all</Link></p>}
      </header>
      <PostList key={`${tag}/${page}`} tag={tag} page={page} />
    </div>
  );
}

export default function JournalPage() {
  return <JournalGate><Journal /></JournalGate>;
}
