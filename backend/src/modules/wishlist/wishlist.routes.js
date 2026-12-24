import { Router } from "express";
import { addToWishlist, getWishlist, mergeWishlist, removeFromWishlist } from "./wishlist.controller.js";
import { verifyJWT } from "../../middleware/auth.middleware.js";
import { requireFeature } from "../../middleware/feature.middleware.js";

const router = Router();

router.use(requireFeature("wishlist"), verifyJWT);
router.get("/", getWishlist);
router.post("/", addToWishlist);
router.post("/merge", mergeWishlist);
router.delete("/:productId", removeFromWishlist);

export default router;
