import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import useFeature from "../../settings/hooks/useFeature";
import { getWishlistApi, mergeWishlistApi } from "../api/wishlistApi";
import { getGuestWishlist, saveGuestWishlist } from "../guestWishlist";
import { setWishlist } from "../wishlistSlice";

const loadAccountWishlist = async () => {
  const guestIds = getGuestWishlist();
  if (guestIds.length) {
    await mergeWishlistApi(guestIds);
    saveGuestWishlist([]); // Only once the server has them
  }
  const { data } = await getWishlistApi();
  return data.products.map((product) => product._id).reverse();
};

// Mounted once in App. Covers every way of signing in (password, Google, or a
// restored session) by following the auth state.
export default function useWishlistSync() {
  const dispatch = useDispatch();
  const enabled = useFeature("wishlist");
  const isAuthLoading = useSelector((state) => state.auth.isLoading);
  const userId = useSelector((state) => state.auth.user?._id);

  useEffect(() => {
    if (!enabled || isAuthLoading) return undefined;
    if (!userId) {
      dispatch(setWishlist({ ids: getGuestWishlist(), owner: "guest" }));
      return undefined;
    }

    let active = true;
    loadAccountWishlist()
      .then((ids) => {
        if (active) dispatch(setWishlist({ ids, owner: userId }));
      })
      .catch(() => {
        // Guest items stay in localStorage and are retried on the next load
        if (active) dispatch(setWishlist({ ids: getGuestWishlist(), owner: userId }));
      });
    return () => {
      active = false;
    };
  }, [dispatch, enabled, isAuthLoading, userId]);
}
