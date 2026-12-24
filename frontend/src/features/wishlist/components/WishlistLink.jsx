import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import useFeature from "../../settings/hooks/useFeature";
import HeartIcon from "./HeartIcon";

export default function WishlistLink() {
  const enabled = useFeature("wishlist");
  const count = useSelector((state) => state.wishlist.ids.length);

  if (!enabled) return null;

  return (
    <Link
      to="/wishlist"
      aria-label={count ? `Wishlist, ${count} saved` : "Wishlist"}
      className="relative flex h-10 w-10 items-center justify-center text-brand-dark transition hover:text-brand-primary"
    >
      <HeartIcon className="h-6 w-6" />
      {count > 0 && (
        <span className="absolute right-0 top-0 min-w-4 rounded-full bg-brand-primary px-1 text-center text-[10px] font-bold text-white">
          {count}
        </span>
      )}
    </Link>
  );
}
