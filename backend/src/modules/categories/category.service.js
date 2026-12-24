import mongoose from "mongoose";
import { Category } from "./category.model.js";

export const CATEGORY_SORT = { sortOrder: 1, name: 1 };

const parentOf = (category) => (category.parent ? String(category.parent) : null);

// The category and everything below it, as string ids
export const collectBranch = (categories, rootId) => {
    const ids = new Set([String(rootId)]);
    let size;
    do {
        size = ids.size;
        for (const category of categories) {
            if (ids.has(parentOf(category))) ids.add(String(category._id));
        }
    } while (ids.size > size);
    return [...ids];
};

export const buildTree = (categories, parentId = null) =>
    categories
        .filter((category) => parentOf(category) === parentId)
        .map((category) => ({ ...category, children: buildTree(categories, String(category._id)) }));

const flatten = (tree) => tree.flatMap(({ children, ...category }) => [category, ...flatten(children)]);

// A category under a hidden parent is hidden too: it never makes it into the tree.
export const getActiveCategories = async ({ asTree = false } = {}) => {
    const categories = await Category.find({ isActive: true }).select("-imageFileId").sort(CATEGORY_SORT).lean();
    const tree = buildTree(categories);
    return asTree ? tree : flatten(tree);
};

// Turns slugs or ids into the ids to match products against, subcategories
// included. Unknown categories give an empty list, which matches nothing.
export const resolveCategoryIds = async (values) => {
    const wanted = new Set([values].flat().filter((value) => value != null).map((value) => String(value).trim().toLowerCase()));
    if (!wanted.size) return [];
    const categories = await Category.find().select("slug parent").lean();
    const ids = categories
        .filter((category) => wanted.has(String(category._id)) || wanted.has(category.slug))
        .flatMap((category) => collectBranch(categories, category._id));
    return [...new Set(ids)].map((id) => new mongoose.Types.ObjectId(id));
};
