import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Stars } from "../../reviews/components/Stars";
import { deleteReviewApi, getAdminReviewsApi, updateReviewStatusApi } from "../api/adminApi";
import FeatureGate from "../components/FeatureGate";
import Pagination from "../components/Pagination";

const TABS = [
  { status: "pending", label: "Waiting", empty: "Nothing is waiting for approval." },
  { status: "approved", label: "Approved", empty: "No approved reviews yet." },
  { status: "rejected", label: "Rejected", empty: "No rejected reviews." },
];
const BUTTON = "cursor-pointer border px-4 py-2 text-sm font-medium transition-colors disabled:cursor-wait disabled:opacity-50";

function ReviewRow({ review, isBusy, onStatus, onDelete }) {
  return (
    <li className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[14rem_1fr_auto] lg:gap-6">
      <div className="min-w-0 text-sm">
        {review.product ? (
          <Link to={`/products/${review.product._id}`} className="flex items-center gap-3 font-medium text-brand-dark hover:text-brand-primary">
            <img src={review.product.thumbnail?.url} alt="" loading="lazy" className="h-14 w-11 shrink-0 bg-brand-secondary/30 object-cover" />
            <span className="min-w-0">{review.product.name}</span>
          </Link>
        ) : <p className="text-neutral-600">Deleted product</p>}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Stars rating={review.rating} />
          <span className="font-medium text-brand-dark">{review.name}</span>
          <span className={review.isVerifiedPurchase ? "text-green-800" : "text-neutral-600"}>{review.isVerifiedPurchase ? "Verified buyer" : "No delivered order found"}</span>
        </div>
        <p className="mt-1 break-all text-xs text-neutral-600">{review.email}, {new Date(review.createdAt).toLocaleDateString()}</p>
        <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed">{review.comment}</p>
        {review.images.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {review.images.map((url, index) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open photo ${index + 1} in a new tab`}><img src={url} alt="" loading="lazy" className="h-24 w-20 bg-brand-secondary/30 object-cover" /></a>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 lg:w-28 lg:flex-col lg:items-stretch">
        {review.status !== "approved" && <button type="button" disabled={isBusy} onClick={() => onStatus(review, "approved")} className={`${BUTTON} border-brand-dark bg-brand-dark text-white hover:bg-brand-primary`}>Approve</button>}
        {review.status !== "rejected" && <button type="button" disabled={isBusy} onClick={() => onStatus(review, "rejected")} className={`${BUTTON} border-neutral-300 text-brand-dark hover:border-brand-dark`}>Reject</button>}
        <button type="button" disabled={isBusy} onClick={() => onDelete(review)} className={`${BUTTON} border-transparent text-red-700 hover:text-red-900`}>Delete</button>
      </div>
    </li>
  );
}

function ReviewsManager() {
  const [query, setQuery] = useState({ status: "pending", page: 1 }); // A new object reloads the list
  const [data, setData] = useState(null);
  const [loadedQuery, setLoadedQuery] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isLoading = loadedQuery !== query;

  useEffect(() => {
    let active = true;
    getAdminReviewsApi({ ...query, limit: 10 })
      .then((response) => {
        if (!active) return;
        // The last review on this page may just have been moved or deleted
        if (response.data.pages > 0 && query.page > response.data.pages) {
          setQuery({ ...query, page: response.data.pages });
          return;
        }
        setData(response.data);
        setHasError(false);
        setLoadedQuery(query);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, [query]);

  const run = async (action, message) => {
    setIsSaving(true);
    try {
      await action();
      toast.success(message);
      setQuery({ ...query });
    } catch (error) {
      toast.error(error.message || "That didn't work. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatus = (review, status) => run(() => updateReviewStatusApi(review._id, status), `Review ${status}`);
  const handleDelete = (review) => {
    if (window.confirm(`Delete the review from ${review.name}${review.images.length ? " and its photos" : ""}?`)) {
      run(() => deleteReviewApi(review._id), "Review deleted");
    }
  };

  if (hasError) return <p className="py-10 text-neutral-700">Reviews couldn't be loaded. Refresh the page to try again.</p>;
  if (!data) return <div className="py-10 text-center">Loading reviews...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif font-bold text-brand-dark">Reviews</h1>
      <div role="group" aria-label="Review status" className="flex gap-6 border-b border-brand-secondary">
        {TABS.map(({ status, label }) => (
          <button key={status} type="button" aria-pressed={query.status === status} onClick={() => setQuery({ status, page: 1 })} className={`-mb-px cursor-pointer border-b-2 py-2.5 text-sm tabular-nums transition-colors ${query.status === status ? "border-brand-dark font-medium text-brand-dark" : "border-transparent text-neutral-600 hover:text-brand-dark"}`}>
            {label} ({data.statusCounts[status]})
          </button>
        ))}
      </div>
      <div aria-busy={isLoading} className={isLoading ? "opacity-60" : ""}>
        {data.reviews.length === 0 ? (
          <p className="py-6 text-neutral-700">{TABS.find((tab) => tab.status === query.status).empty}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-lg border border-brand-secondary bg-white">
            {data.reviews.map((review) => <ReviewRow key={review._id} review={review} isBusy={isSaving || isLoading} onStatus={handleStatus} onDelete={handleDelete} />)}
          </ul>
        )}
        <Pagination page={data.page} pages={data.pages} onPageChange={(page) => setQuery({ ...query, page })} />
      </div>
    </div>
  );
}

export default function AdminReviewsPage() {
  return <FeatureGate feature="photoReviews" name="Reviews"><ReviewsManager /></FeatureGate>;
}
