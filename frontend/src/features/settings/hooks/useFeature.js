import { useSelector } from "react-redux";

// const wishlistEnabled = useFeature("wishlist");
// Unknown or disabled features return false.
export default function useFeature(featureName) {
  return useSelector((state) => state.settings.features[featureName] === true);
}
