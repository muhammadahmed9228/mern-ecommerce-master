import { useCallback } from "react";
import { useDispatch, useStore } from "react-redux";
import { toast } from "react-toastify";
import { addToWishlistApi, removeFromWishlistApi } from "../api/wishlistApi";
import { saveGuestWishlist } from "../guestWishlist";
import { addWishlistId, removeWishlistId } from "../wishlistSlice";

// Updates the heart immediately, then saves; a failed save is undone.
export default function useWishlistToggle() {
  const dispatch = useDispatch();
  const store = useStore();

  return useCallback(async (productId) => {
    const { auth, wishlist } = store.getState();
    const isSaved = wishlist.ids.includes(productId);
    dispatch(isSaved ? removeWishlistId(productId) : addWishlistId(productId));

    if (!auth.isAuthenticated) {
      saveGuestWishlist(store.getState().wishlist.ids);
      return;
    }

    try {
      await (isSaved ? removeFromWishlistApi(productId) : addToWishlistApi(productId));
    } catch (error) {
      dispatch(isSaved ? addWishlistId(productId) : removeWishlistId(productId));
      toast.error(error.message || "Could not update your wishlist");
    }
  }, [dispatch, store]);
}
