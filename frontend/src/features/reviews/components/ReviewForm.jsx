import { useState } from "react";
import { useSelector } from "react-redux";
import { createReviewApi } from "../api/reviewsApi";
import PhotoInput from "./PhotoInput";
import { StarInput } from "./Stars";

const FIELD = "mt-2 w-full border border-brand-secondary bg-white px-4 py-3 text-base font-normal text-brand-text outline-none transition-colors focus:border-brand-dark";
const LABEL = "block text-sm font-medium text-brand-dark";

export default function ReviewForm({ productId, onCancel, onSubmitted }) {
  const user = useSelector((state) => state.auth.user);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSending(true);
    setError("");
    try {
      await createReviewApi({ productId, rating, comment, ...(!user && { name, email }) }, photos.map((photo) => photo.file));
      photos.forEach((photo) => URL.revokeObjectURL(photo.url));
      onSubmitted();
    } catch (failure) {
      setError(failure.statusCode ? failure.message : "We couldn't send your review. Check your connection and try again.");
      setIsSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-6 border-y border-brand-secondary py-8">
      <h3 className="text-2xl font-medium text-brand-dark">Write a review</h3>
      <StarInput value={rating} onChange={setRating} />
      <label className={LABEL}>
        Your review
        <textarea required rows={5} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} className={FIELD} />
      </label>
      <PhotoInput photos={photos} onChange={setPhotos} />
      {user ? (
        <p className="text-sm text-neutral-600">Posting as {user.name}.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <label className={LABEL}>
            Name
            <input type="text" required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={FIELD} />
          </label>
          <label className={LABEL}>
            Email
            <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-describedby="review-email-help" className={FIELD} />
            <span id="review-email-help" className="mt-2 block text-xs font-normal leading-relaxed text-neutral-600">Not shown to anyone. Use the one you ordered with to be marked as a verified buyer.</span>
          </label>
        </div>
      )}
      {error && <p role="alert" className="border-l-2 border-red-800 pl-4 text-sm text-red-900">{error}</p>}
      <div className="flex items-center gap-6">
        <button type="submit" disabled={isSending} className="cursor-pointer bg-brand-dark px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-primary disabled:cursor-wait disabled:opacity-60">
          {isSending ? "Sending..." : "Submit review"}
        </button>
        <button type="button" onClick={onCancel} className="cursor-pointer text-sm text-neutral-700 underline underline-offset-4 hover:text-brand-dark">Cancel</button>
      </div>
    </form>
  );
}
