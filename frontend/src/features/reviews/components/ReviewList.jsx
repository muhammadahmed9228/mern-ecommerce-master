import { Stars } from "./Stars";

const formatDate = (value) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export default function ReviewList({ reviews }) {
  return (
    <ul className="divide-y divide-brand-secondary/70">
      {reviews.map((review) => (
        <li key={review._id} className="grid gap-4 py-8 first:pt-0 sm:grid-cols-[11rem_1fr] sm:gap-8">
          <div className="text-sm">
            <p className="break-words font-medium text-brand-dark">{review.name}</p>
            {review.isVerifiedPurchase && <p className="mt-1 text-brand-primary">Verified buyer</p>}
            <time dateTime={review.createdAt} className="mt-1 block text-neutral-600">{formatDate(review.createdAt)}</time>
          </div>
          <div className="min-w-0">
            <Stars rating={review.rating} className="text-base" />
            <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed text-brand-text">{review.comment}</p>
            {review.images.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {review.images.map((url, index) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open photo ${index + 1} from ${review.name} in a new tab`} className="block h-28 w-22 overflow-hidden bg-brand-secondary/30">
                      <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition-opacity hover:opacity-85" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
