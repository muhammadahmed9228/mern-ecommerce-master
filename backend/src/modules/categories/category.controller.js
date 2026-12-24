import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { isHttpUrl, isObjectIdString, optionalText, requireBoolean, requireText, toSlug } from "../../utils/validate.js";
import { deleteImageKitFile } from "../../services/imagekit.service.js";
import { Product } from "../products/product.model.js";
import { Category } from "./category.model.js";
import { buildTree, CATEGORY_SORT, collectBranch, getActiveCategories } from "./category.service.js";

const RESERVED_SLUGS = ["admin"]; // GET /categories/admin

const findCategory = async (id) => {
    const category = isObjectIdString(id) && await Category.findById(id);
    if (!category) throw new ApiError(404, "Category not found");
    return category;
};

const parseParent = async (parent, existing) => {
    if (parent === null || parent === "") return null;
    if (!isObjectIdString(parent)) throw new ApiError(400, "parent must be a category id");

    const categories = await Category.find().select("parent").lean();
    if (!categories.some((category) => String(category._id) === parent.toLowerCase())) {
        throw new ApiError(400, "The parent category does not exist");
    }
    if (existing && collectBranch(categories, existing._id).includes(parent.toLowerCase())) {
        throw new ApiError(400, "A category can't be placed under itself or one of its subcategories");
    }
    return parent;
};

const parseFields = async (body = {}, existing) => {
    const fields = {};
    const has = (name) => Object.hasOwn(body, name);

    if (!existing || has("name")) fields.name = requireText(body.name, "Name", 80);
    if (!existing || has("slug")) {
        fields.slug = toSlug(body.slug || fields.name || existing?.name);
        if (!fields.slug) throw new ApiError(400, "Enter a slug using letters or numbers");
        if (RESERVED_SLUGS.includes(fields.slug)) throw new ApiError(400, `"${fields.slug}" can't be used as a slug`);
        if (await Category.exists({ slug: fields.slug, _id: { $ne: existing?._id } })) {
            throw new ApiError(409, "Another category already uses this slug");
        }
    }
    if (has("description")) fields.description = optionalText(body.description, "Description", 500);
    if (has("isActive")) fields.isActive = requireBoolean(body.isActive, "isActive");
    if (has("sortOrder")) {
        if (!Number.isInteger(body.sortOrder)) throw new ApiError(400, "sortOrder must be a whole number");
        fields.sortOrder = body.sortOrder;
    }
    if (has("parent")) fields.parent = await parseParent(body.parent, existing);
    if (has("imageUrl")) {
        if (body.imageUrl && !isHttpUrl(body.imageUrl)) throw new ApiError(400, "imageUrl must be a web address");
        fields.imageUrl = body.imageUrl || "";
        // The file id belongs to one image, so the two only ever change together
        if (fields.imageUrl !== (existing?.imageUrl || "")) {
            fields.imageFileId = fields.imageUrl ? optionalText(body.imageFileId, "imageFileId", 100) : "";
        }
    }
    return fields;
};

export const getCategories = asyncHandler(async (req, res) => {
    const categories = await getActiveCategories({ asTree: req.query.tree === "true" });
    return res.status(200).json(new ApiResponse(200, { categories }, "Categories fetched successfully"));
});

export const getCategoryBySlug = asyncHandler(async (req, res) => {
    const categories = await getActiveCategories();
    const category = categories.find((item) => item.slug === req.params.slug.toLowerCase());
    if (!category) throw new ApiError(404, "Category not found");

    return res.status(200).json(new ApiResponse(200, {
        ...category,
        parent: categories.find((item) => String(item._id) === String(category.parent)) || null,
        children: buildTree(categories, String(category._id))
    }, "Category fetched successfully"));
});

// Flat list with inactive categories and product counts
export const getAdminCategories = asyncHandler(async (req, res) => {
    const [categories, counts] = await Promise.all([
        Category.find().sort(CATEGORY_SORT).lean(),
        Product.aggregate([
            { $match: { isDeleted: { $ne: true }, category: { $ne: null } } },
            { $group: { _id: "$category", count: { $sum: 1 } } }
        ])
    ]);
    const countById = new Map(counts.map(({ _id, count }) => [String(_id), count]));
    return res.status(200).json(new ApiResponse(200, {
        categories: categories.map((category) => ({ ...category, productCount: countById.get(String(category._id)) || 0 }))
    }, "Categories fetched successfully"));
});

export const createCategory = asyncHandler(async (req, res) => {
    const fields = await parseFields(req.body);
    // New categories go last unless a position is given
    fields.sortOrder ??= ((await Category.findOne({ parent: fields.parent ?? null }).sort({ sortOrder: -1 }).lean())?.sortOrder ?? -1) + 1;
    return res.status(201).json(new ApiResponse(201, await Category.create(fields), "Category created successfully"));
});

export const updateCategory = asyncHandler(async (req, res) => {
    const category = await findCategory(req.params.id);
    const previousFileId = category.imageFileId;
    category.set(await parseFields(req.body, category));
    await category.save();

    if (previousFileId && previousFileId !== category.imageFileId) {
        // The change is already saved, so a failed cleanup only leaves an unused file
        await deleteImageKitFile(previousFileId).catch((error) => console.error("Category image cleanup failed:", error));
    }
    return res.status(200).json(new ApiResponse(200, category, "Category updated successfully"));
});

// Body: { ids } in the wanted order, all sharing one parent
export const reorderCategories = asyncHandler(async (req, res) => {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(isObjectIdString)) {
        throw new ApiError(400, "ids must be a list of category ids");
    }
    await Category.bulkWrite(ids.map((id, sortOrder) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder } } } })));
    return res.status(200).json(new ApiResponse(200, {}, "Categories reordered successfully"));
});

// Refuses while the category is in use. With ?force=true its products become
// uncategorized and its subcategories move up to its parent.
export const deleteCategory = asyncHandler(async (req, res) => {
    const category = await findCategory(req.params.id);
    const [products, subcategories] = await Promise.all([
        Product.countDocuments({ category: category._id, isDeleted: { $ne: true } }),
        Category.countDocuments({ parent: category._id })
    ]);
    if ((products || subcategories) && req.query.force !== "true") {
        const uses = [products && `${products} product(s)`, subcategories && `${subcategories} subcategory(ies)`].filter(Boolean);
        throw new ApiError(409, `"${category.name}" still has ${uses.join(" and ")}`);
    }

    try {
        await deleteImageKitFile(category.imageFileId);
    } catch (error) {
        console.error("Category image cleanup failed:", error);
        throw new ApiError(502, "Category image cleanup failed. Please try again.");
    }
    await Product.updateMany({ category: category._id }, { $set: { category: null } });
    await Category.updateMany({ parent: category._id }, { $set: { parent: category.parent } });
    await category.deleteOne();
    return res.status(200).json(new ApiResponse(200, {}, "Category deleted successfully"));
});
