import mongoose from "mongoose";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { User, WISHLIST_LIMIT } from "../auth/user.model.js";
import { Product } from "../products/product.model.js";

const AVAILABLE = { published: true, isDeleted: { $ne: true } };
const CARD_FIELDS = "name slug basePrice discount thumbnail collectionRef variants customSizing.enabled";

const assertProductId = (id) => {
    if (typeof id !== "string" || !mongoose.isObjectIdOrHexString(id)) {
        throw new ApiError(400, "A valid productId is required");
    }
};

const getSavedIds = async (userId) => {
    const user = await User.findById(userId).select("wishlist").lean();
    return (user?.wishlist || []).map(String);
};

export const getWishlist = asyncHandler(async (req, res) => {
    // Products that were unpublished or deleted are left out, not removed, so
    // they reappear if the store publishes them again.
    const user = await User.findById(req.user._id)
        .select("wishlist")
        .populate({
            path: "wishlist",
            match: AVAILABLE,
            select: CARD_FIELDS,
            populate: { path: "collectionRef", select: "name slug" }
        })
        .lean();

    const products = (user?.wishlist || []).reverse(); // Newest first
    return res.status(200).json(new ApiResponse(200, { products }, "Wishlist fetched successfully"));
});

export const addToWishlist = asyncHandler(async (req, res) => {
    const { productId } = req.body || {};
    assertProductId(productId);

    if (!(await Product.exists({ _id: productId, ...AVAILABLE }))) {
        throw new ApiError(404, "Product not found");
    }

    // The filter only matches while there is a free slot, so the limit holds
    // under concurrent requests.
    await User.updateOne(
        { _id: req.user._id, [`wishlist.${WISHLIST_LIMIT - 1}`]: { $exists: false } },
        { $addToSet: { wishlist: productId } }
    );

    const productIds = await getSavedIds(req.user._id);
    if (!productIds.includes(productId.toLowerCase())) {
        throw new ApiError(400, `Your wishlist is full (${WISHLIST_LIMIT} items)`);
    }
    return res.status(200).json(new ApiResponse(200, { productIds }, "Added to wishlist"));
});

export const mergeWishlist = asyncHandler(async (req, res) => {
    const { productIds } = req.body || {};
    if (!Array.isArray(productIds) || productIds.length > WISHLIST_LIMIT) {
        throw new ApiError(400, `productIds must be a list of up to ${WISHLIST_LIMIT} product ids`);
    }

    // Guest lists can be old: skip ids that are malformed or no longer sold.
    const candidates = [...new Set(
        productIds
            .filter((id) => typeof id === "string" && mongoose.isObjectIdOrHexString(id))
            .map((id) => id.toLowerCase())
    )];
    const available = new Set(
        (await Product.find({ _id: { $in: candidates }, ...AVAILABLE }).select("_id").lean())
            .map((product) => String(product._id))
    );

    const saved = await getSavedIds(req.user._id);
    const additions = candidates
        .filter((id) => available.has(id) && !saved.includes(id))
        .slice(0, Math.max(0, WISHLIST_LIMIT - saved.length));

    if (additions.length) {
        await User.updateOne({ _id: req.user._id }, { $addToSet: { wishlist: { $each: additions } } });
    }
    return res.status(200).json(
        new ApiResponse(200, { productIds: await getSavedIds(req.user._id) }, "Wishlist merged successfully")
    );
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
    const { productId } = req.params;
    assertProductId(productId);

    await User.updateOne({ _id: req.user._id }, { $pull: { wishlist: productId } });
    return res.status(200).json(
        new ApiResponse(200, { productIds: await getSavedIds(req.user._id) }, "Removed from wishlist")
    );
});
