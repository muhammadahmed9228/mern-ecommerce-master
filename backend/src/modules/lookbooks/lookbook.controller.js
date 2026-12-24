import mongoose from "mongoose";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { pickAllowedFields } from "../../utils/pickAllowedFields.js";
import { deleteImageKitFile } from "../../services/imagekit.service.js";
import { Product } from "../products/product.model.js";
import { Lookbook, MAX_HOTSPOTS } from "./lookbook.model.js";

const FIELDS = ["title", "imageUrl", "imageFileId", "isActive", "sortOrder", "hotspots"];
const SORT = { sortOrder: 1, createdAt: -1 };
// Includes variants so the storefront can add to cart without another request
const PUBLIC_PRODUCT = {
    path: "hotspots.productId",
    match: { published: true, isDeleted: { $ne: true } },
    select: "name slug basePrice discount thumbnail variants customSizing.enabled"
};
const ADMIN_PRODUCT = { path: "hotspots.productId", select: "name thumbnail published isDeleted" };

const isPercent = (value) => Number.isFinite(value) && value >= 0 && value <= 100;

const isHttpUrl = (value) => {
    try {
        return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
        return false;
    }
};

const toView = ({ hotspots, ...lookbook }) => ({
    ...lookbook,
    hotspots: hotspots.map(({ productId: product, ...hotspot }) => ({ ...hotspot, product }))
});

const getAdminView = async (id) => toView(await Lookbook.findById(id).populate(ADMIN_PRODUCT).lean());

const findLookbook = async (id) => {
    const lookbook = mongoose.isObjectIdOrHexString(id) && await Lookbook.findById(id);
    if (!lookbook) throw new ApiError(404, "Lookbook not found");
    return lookbook;
};

const parseHotspots = async (hotspots, existing = []) => {
    if (!Array.isArray(hotspots) || hotspots.length > MAX_HOTSPOTS) {
        throw new ApiError(400, `hotspots must be a list of up to ${MAX_HOTSPOTS} pins`);
    }
    for (const hotspot of hotspots) {
        if (typeof hotspot?.productId !== "string" || !mongoose.isObjectIdOrHexString(hotspot.productId)) {
            throw new ApiError(400, "Every hotspot needs a valid productId");
        }
        if (!isPercent(hotspot.xPercent) || !isPercent(hotspot.yPercent)) {
            throw new ApiError(400, "Hotspot positions must be between 0 and 100");
        }
    }

    // Pins already saved may point at a product deleted since; those must not
    // stop the admin from editing the rest of the lookbook.
    const saved = new Set(existing.map((hotspot) => String(hotspot.productId)));
    const added = [...new Set(hotspots.map((hotspot) => hotspot.productId.toLowerCase()))].filter((id) => !saved.has(id));
    if (await Product.countDocuments({ _id: { $in: added }, isDeleted: { $ne: true } }) !== added.length) {
        throw new ApiError(400, "A hotspot points to a product that does not exist");
    }

    return hotspots.map(({ productId, xPercent, yPercent }) => ({ productId, xPercent, yPercent }));
};

const parseFields = async (body, existing) => {
    const fields = pickAllowedFields(body || {}, FIELDS);

    if (!existing || "title" in fields) {
        if (typeof fields.title !== "string" || !fields.title.trim() || fields.title.trim().length > 120) {
            throw new ApiError(400, "A title of up to 120 characters is required");
        }
    }
    if (!existing || "imageUrl" in fields) {
        if (typeof fields.imageUrl !== "string" || !isHttpUrl(fields.imageUrl)) {
            throw new ApiError(400, "An image is required");
        }
    }
    if ("imageFileId" in fields && typeof fields.imageFileId !== "string") {
        throw new ApiError(400, "imageFileId must be text");
    }
    if ("isActive" in fields && typeof fields.isActive !== "boolean") {
        throw new ApiError(400, "isActive must be true or false");
    }
    if ("sortOrder" in fields && !Number.isInteger(fields.sortOrder)) {
        throw new ApiError(400, "sortOrder must be a whole number");
    }
    if ("hotspots" in fields) fields.hotspots = await parseHotspots(fields.hotspots, existing?.hotspots);

    // The file id belongs to one image, so the two only ever change together
    if (!fields.imageUrl) delete fields.imageFileId;
    else if (fields.imageUrl !== existing?.imageUrl) fields.imageFileId ??= "";
    return fields;
};

export const getLookbooks = asyncHandler(async (req, res) => {
    const lookbooks = await Lookbook.find({ isActive: true })
        .select("title imageUrl sortOrder hotspots")
        .sort(SORT)
        .populate(PUBLIC_PRODUCT)
        .lean();

    // Pins for products that are unpublished or deleted come back empty
    const visible = lookbooks.map(toView).map((lookbook) => ({
        ...lookbook,
        hotspots: lookbook.hotspots.filter((hotspot) => hotspot.product)
    }));
    return res.status(200).json(new ApiResponse(200, { lookbooks: visible }, "Lookbooks fetched successfully"));
});

export const getAdminLookbooks = asyncHandler(async (req, res) => {
    const lookbooks = await Lookbook.find().sort(SORT).populate(ADMIN_PRODUCT).lean();
    return res.status(200).json(new ApiResponse(200, { lookbooks: lookbooks.map(toView) }, "Lookbooks fetched successfully"));
});

export const createLookbook = asyncHandler(async (req, res) => {
    const { _id } = await Lookbook.create(await parseFields(req.body));
    return res.status(201).json(new ApiResponse(201, await getAdminView(_id), "Lookbook created successfully"));
});

export const updateLookbook = asyncHandler(async (req, res) => {
    const lookbook = await findLookbook(req.params.id);
    const previousFileId = lookbook.imageFileId;

    lookbook.set(await parseFields(req.body, lookbook));
    await lookbook.save();

    if (previousFileId && previousFileId !== lookbook.imageFileId) {
        // The new image is already saved, so a failed cleanup only leaves an unused file
        await deleteImageKitFile(previousFileId).catch((error) => console.error("Lookbook image cleanup failed:", error));
    }
    return res.status(200).json(new ApiResponse(200, await getAdminView(lookbook._id), "Lookbook updated successfully"));
});

export const deleteLookbook = asyncHandler(async (req, res) => {
    const lookbook = await findLookbook(req.params.id);
    try {
        // Remote file first: if ImageKit is down, the delete can be retried
        await deleteImageKitFile(lookbook.imageFileId);
    } catch (error) {
        console.error("Lookbook image cleanup failed:", error);
        throw new ApiError(502, "Lookbook image cleanup failed. Please try again.");
    }
    await lookbook.deleteOne();
    return res.status(200).json(new ApiResponse(200, {}, "Lookbook deleted successfully"));
});
