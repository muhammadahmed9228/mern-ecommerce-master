import { useSelector } from "react-redux";
import useFeature from "../../settings/hooks/useFeature";
import useWishlistToggle from "../hooks/useWishlistToggle";
import HeartIcon from "./HeartIcon";

export default function WishlistButton({ product, className = "" }) {
  const enabled = useFeature("wishlist");
  const isSaved = useSelector((state) => state.wishlist.ids.includes(product._id));
  const toggle = useWishlistToggle();

  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={() => toggle(product._id)}
      aria-pressed={isSaved}
      aria-label={`Save ${product.name} to wishlist`}
      title={isSaved ? "Remove from wishlist" : "Save to wishlist"}
      className={`flex cursor-pointer items-center justify-center transition-colors ${isSaved ? "text-brand-primary" : "text-brand-dark hover:text-brand-primary"} ${className}`}
    >
      <HeartIcon filled={isSaved} />
    </button>
  );
}
