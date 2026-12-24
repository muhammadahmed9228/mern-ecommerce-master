import { useEffect, useState } from "react";
import useFeature from "../../settings/hooks/useFeature";
import { getProductReviewsApi } from "../api/reviewsApi";
import ReviewForm from "./ReviewForm";
import ReviewList from "./ReviewList";
import { Stars } from "./Stars";

const countLabel = (count) => `${count} ${count === 1 ? "review" : "reviews"}`;

function Summary({ average, count, breakdown }) {
  return (
    <div className="grid gap-8 sm:grid-cols-[auto_minmax(0,22rem)] sm:justify-start sm:gap-14">
      <div>
        <p className="font-serif text-6xl tabular-nums text-brand-dark">{average.toFixed(1)}</p>
        <Stars rating={average} className="mt-3 text-lg" />
        <p className="mt-2 text-sm text-neutral-600">{countLabel(count)}</p>
      </div>
      <ul className="space-y-2 self-center text-sm tabular-nums text-neutral-700">
        {[5, 4, 3, 2, 1].map((stars) => (
          <li key={stars} className="grid grid-cols-[3.5rem_1fr_2rem] items-center gap-3">
            <span>{stars} {stars === 1 ? "star" : "stars"}</span>
            <span className="h-1.5 bg-brand-secondary/50" aria-hidden="true">
              <span className="block h-full bg-brand-primary" style={{ width: `${(breakdown[stars] / count) * 100}%` }} />
            </span>
            <span className="text-right">{breakdown[stars]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReviewsSection({ productId }) {
  const [query, setQuery] = useState({ page: 1, photos: false });
  const [data, setData] = useState(null); // Every page loaded so far
  const [failed, setFailed] = useState(false);
  const [loadedQuery, setLoadedQuery] = useState(null);
  const [formState, setFormState] = useState("closed"); // closed, open or sent
  const isLoading = loadedQuery !== query;

  useEffect(() => {
    let active = true;
    getProductReviewsApi(productId, query)
      .then((response) => {
        if (!active) return;
        setData((current) => ({
          ...response.data,
          reviews: query.page > 1 ? [...current.reviews, ...response.data.reviews] : response.data.reviews,
        }));
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoadedQuery(query);
      });
    return () => {
      active = false;
    };
  }, [productId, query]);

  const summary = data?.summary;
  return (
    <section id="reviews" className="mt-16 scroll-mt-24 border-t border-brand-secondary/70 pt-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-3xl font-medium text-brand-dark md:text-4xl">Reviews</h2>
        {formState === "closed" && (
          <button type="button" onClick={() => setFormState("open")} className="cursor-pointer border border-brand-dark px-6 py-2.5 text-sm font-medium text-brand-dark transition-colors hover:bg-brand-dark hover:text-white">Write a review</button>
        )}
      </div>

      <div role="status">
        {formState === "sent" && <p className="mb-10 border-l-2 border-brand-primary pl-4 text-brand-dark">Thank you. Your review will appear here once it's approved.</p>}
      </div>
      {formState === "open" && (
        <div className="mb-10"><ReviewForm productId={productId} onCancel={() => setFormState("closed")} onSubmitted={() => setFormState("sent")} /></div>
      )}

      {!data && isLoading && <div role="status" aria-label="Loading reviews" className="h-32 animate-pulse bg-brand-secondary/30 motion-reduce:animate-none" />}
      {summary?.count === 0 && formState === "closed" && <p className="text-neutral-600">No reviews yet. Be the first to share what you think.</p>}
      {summary?.count > 0 && (
        <>
          <Summary {...summary} />
          {summary.photoCount > 0 && (
            <label className="mt-8 inline-flex cursor-pointer items-center gap-2.5 text-sm text-brand-dark">
              <input type="checkbox" checked={query.photos} onChange={(event) => setQuery({ page: 1, photos: event.target.checked })} className="h-4 w-4 accent-brand-dark" />
              Only reviews with photos ({summary.photoCount})
            </label>
          )}
          <div className={`mt-8 border-t border-brand-secondary/70 pt-8 transition-opacity ${isLoading ? "opacity-60" : ""}`} aria-busy={isLoading}>
            <ReviewList reviews={data.reviews} />
          </div>
        </>
      )}
      {failed && !isLoading && (
        <p className="mt-4 text-sm text-neutral-700">
          Reviews couldn't be loaded.{" "}
          <button type="button" onClick={() => setQuery({ ...query })} className="cursor-pointer underline underline-offset-4 hover:text-brand-primary">Try again</button>
        </p>
      )}
      {data && !failed && data.page < data.pages && (
        <button type="button" disabled={isLoading} onClick={() => setQuery({ ...query, page: data.page + 1 })} className="mt-4 cursor-pointer text-sm font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary disabled:cursor-wait disabled:opacity-60">
          {isLoading ? "Loading..." : "Show more reviews"}
        </button>
      )}
    </section>
  );
}

export default function ProductReviews({ productId }) {
  return useFeature("photoReviews") ? <ReviewsSection key={productId} productId={productId} /> : null;
}
