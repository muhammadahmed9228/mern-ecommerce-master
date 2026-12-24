import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { getPagination } from "../../utils/pagination.js";
import { isObjectIdString, optionalText, requireBoolean, requireText, toSlug } from "../../utils/validate.js";
import { LIVE_PRODUCT, Product } from "../products/product.model.js";
import { BundleRule } from "./bundleRule.model.js";
import { getEligibilityFilter, MAX_BUNDLE_ITEMS } from "./bundle.service.js";

const PRODUCTS_PER_PAGE = 24;
const ID_LISTS = ["eligibleProductIds", "eligibleCollectionIds", "eligibleCategoryIds"];

const findRule = async (id) => {
    const rule = isObjectIdString(id) && await BundleRule.findById(id);
    if (!rule) throw new ApiError(404, "Bundle not found");
    return rule;
};

const getAdminView = (query) => query.populate("eligibleProductIds", "name thumbnail published isDeleted").lean();

const parseFields = async (body = {}, existing) => {
    const fields = {};
    const has = (name) => !existing || Object.hasOwn(body, name);

    if (has("title")) fields.title = requireText(body.title, "Title", 100);
    if (has("slug")) {
        fields.slug = toSlug(body.slug || fields.title || existing?.title);
        if (!fields.slug) throw new ApiError(400, "Enter a slug using letters or numbers");
        if (await BundleRule.exists({ slug: fields.slug, _id: { $ne: existing?._id } })) {
            throw new ApiError(409, "Another bundle already uses this slug");
        }
    }
    if (has("description")) fields.description = optionalText(body.description, "Description", 500);
    if (Object.hasOwn(body, "isActive")) fields.isActive = requireBoolean(body.isActive, "isActive");
    if (has("minItems")) {
        if (!Number.isInteger(body.minItems) || body.minItems < 2 || body.minItems > MAX_BUNDLE_ITEMS) {
            throw new ApiError(400, `minItems must be a whole number from 2 to ${MAX_BUNDLE_ITEMS}`);
        }
        fields.minItems = body.minItems;
    }
    if (has("discountType") || has("discountValue")) {
        const discountType = body.discountType ?? existing?.discountType;
        const discountValue = body.discountValue ?? existing?.discountValue;
        if (!["fixedPrice", "percent"].includes(discountType)) {
            throw new ApiError(400, "discountType must be fixedPrice or percent");
        }
        if (!Number.isFinite(discountValue) || discountValue <= 0 || (discountType === "percent" && discountValue > 100)) {
            throw new ApiError(400, "discountValue must be above 0, and at most 100 for a percentage");
        }
        Object.assign(fields, { discountType, discountValue });
    }
    for (const list of ID_LISTS) {
        if (!Object.hasOwn(body, list)) continue;
        if (!Array.isArray(body[list]) || body[list].length > 200 || !body[list].every(isObjectIdString)) {
            throw new ApiError(400, `${list} must be a list of up to 200 ids`);
        }
        fields[list] = [...new Set(body[list])];
    }
    if (!ID_LISTS.some((list) => (fields[list] ?? existing?.[list])?.length)) {
        throw new ApiError(400, "Choose at least one eligible product, collection or category");
    }
    return fields;
};

// One page of a bundle's products, bestsellers first
const getBundleProducts = async (rule, { limit, skip }) => {
    const filter = { ...LIVE_PRODUCT, "variants.sizes.stock": { $gt: 0 }, ...await getEligibilityFilter(rule) };
    const [products, total] = await Promise.all([
        Product.find(filter)
            .select("name slug basePrice discount thumbnail variants")
            .sort({ soldCount: -1, _id: 1 }) // The id keeps pages from overlapping
            .skip(skip)
            .limit(limit)
            .lean(),
        Product.countDocuments(filter)
    ]);
    return { products, total };
};

export const getBundles = asyncHandler(async (req, res) => {
    const rules = await BundleRule.find({ isActive: true }).sort({ createdAt: -1 }).lean();
    const bundles = await Promise.all(rules.map(async (rule) => {
        const { products, total } = await getBundleProducts(rule, { limit: PRODUCTS_PER_PAGE, skip: 0 });
        return {
            _id: rule._id,
            title: rule.title,
            slug: rule.slug,
            description: rule.description,
            minItems: rule.minItems,
            discountType: rule.discountType,
            discountValue: rule.discountValue,
            products,
            productPages: Math.ceil(total / PRODUCTS_PER_PAGE)
        };
    }));
    return res.status(200).json(new ApiResponse(200, { bundles, maxItems: MAX_BUNDLE_ITEMS }, "Bundles fetched successfully"));
});

export const getBundleProductPage = asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination({ page: req.query.page }, { defaultLimit: PRODUCTS_PER_PAGE });
    const rule = isObjectIdString(req.params.id) && await BundleRule.findOne({ _id: req.params.id, isActive: true }).lean();
    if (!rule) throw new ApiError(404, "Bundle not found");

    const { products, total } = await getBundleProducts(rule, { limit, skip });
    return res.status(200).json(new ApiResponse(200, { products, page, pages: Math.ceil(total / limit) }, "Bundle products fetched successfully"));
});

export const getAdminBundles = asyncHandler(async (req, res) => {
    const bundles = await getAdminView(BundleRule.find().sort({ createdAt: -1 }));
    return res.status(200).json(new ApiResponse(200, { bundles }, "Bundles fetched successfully"));
});

export const createBundle = asyncHandler(async (req, res) => {
    const { _id } = await BundleRule.create(await parseFields(req.body));
    return res.status(201).json(new ApiResponse(201, await getAdminView(BundleRule.findById(_id)), "Bundle created successfully"));
});

export const updateBundle = asyncHandler(async (req, res) => {
    const rule = await findRule(req.params.id);
    rule.set(await parseFields(req.body, rule));
    await rule.save();
    return res.status(200).json(new ApiResponse(200, await getAdminView(BundleRule.findById(rule._id)), "Bundle updated successfully"));
});

export const deleteBundle = asyncHandler(async (req, res) => {
    await (await findRule(req.params.id)).deleteOne();
    return res.status(200).json(new ApiResponse(200, {}, "Bundle deleted successfully"));
});
