import mongoose from "mongoose"; 
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { LIVE_PRODUCT, NOT_DELETED, Product, PRODUCT_CARD_FIELDS } from "./product.model.js";
import { getPagination } from "../../utils/pagination.js";
import { getStoreCode } from "../../config/store.config.js";
import { buildNameFilter, normalizeSearchQuery, toSearchResult } from "./product.search.js";
import { pickAllowedFields } from "../../utils/pickAllowedFields.js";
import { isObjectIdString } from "../../utils/validate.js";
import { Category } from "../categories/category.model.js";
import { resolveCategoryIds } from "../categories/category.service.js";
import { notifyBackInStock } from "../stockAlerts/stockAlert.service.js";

// Checks a product payload's category and returns its name for the SKU. The
// admin form sends "" for "none", which has to be stored as null.
const checkCategory = async (body) => {
    if (body.collectionRef === "") body.collectionRef = null;
    if (body.category === undefined) return "";
    if (!body.category) {
        body.category = null;
        return "";
    }
    const category = isObjectIdString(body.category) && await Category.findById(body.category).select("name").lean();
    if (!category) throw new ApiError(400, "The selected category does not exist");
    return category.name;
};

// Helper: Cleans text and extracts 3 uppercase characters
const generateAbbreviation = (text, length = 3) => {
    if (!text) return "";
    return text.replace(/[^a-zA-Z0-9]/g, "").substring(0, length).toUpperCase();
};

// Helper: Builds the smart SKU and ensures 100% uniqueness
const generateSmartSku = async (baseDetails, color, size, localSkus, existingSkus) => {
    const { brandAbbr, collectionAbbr, categoryAbbr } = baseDetails;
    const colorAbbr = generateAbbreviation(color, 3);
    const sizeAbbr = generateAbbreviation(size, 3);

    // Build pattern: BRAND-COLLECTION-CATEGORY-COLOR-SIZE
    const segments = [brandAbbr, collectionAbbr];
    if (categoryAbbr) segments.push(categoryAbbr); // Drop category if undefined
    segments.push(colorAbbr, sizeAbbr);

    const baseSku = segments.filter(Boolean).join("-");
    let finalSku = baseSku;

    let isUnique = false;
    
    while (!isUnique) {
        // Check the prefetched database set OR the current request payload.
        if (existingSkus.has(finalSku) || localSkus.has(finalSku)) {
            // Append 3 random digits to guarantee uniqueness on collision
            const randomDigits = Math.floor(100 + Math.random() * 900);
            finalSku = `${baseSku}-${randomDigits}`;
        } else {
            isUnique = true;
        }
    }
    
    localSkus.add(finalSku); // Register to prevent duplicates within the same form submission
    return finalSku;
};

export const checkSlugAvailability = asyncHandler(async (req, res) => {
    const { slug } = req.query;

    if (!slug || !String(slug).trim()) {
        return res.status(200).json(new ApiResponse(200, { available: false, slug: "" }, "Slug is required"));
    }

    const existingProduct = await Product.findOne({ slug: String(slug).trim() });

    return res.status(200).json(
        new ApiResponse(200, { available: !existingProduct, slug: String(slug).trim() }, existingProduct ? "Slug is already in use" : "Slug is available")
    );
});

export const createProduct = asyncHandler(async (req, res) => {
    const { name, slug, description, basePrice, thumbnail, variants, collectionRef } = req.body;

    if (!name || !slug || !description || basePrice === undefined || !thumbnail) {
        throw new ApiError(400, "Required fields are missing");
    }

    const categoryName = await checkCategory(req.body);

   // --- NEW: Smart Slug Collision Handling ---
    let baseSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    let finalSlug = baseSlug;
    let isSlugUnique = false;

    while (!isSlugUnique) {
        const existingProduct = await Product.findOne({ slug: finalSlug });
        if (existingProduct) {
            // If collision occurs, append a 4-digit random string (e.g. -4829)
            const randomDigits = Math.floor(1000 + Math.random() * 9000);
            finalSlug = `${baseSlug}-${randomDigits}`;
        } else {
            isSlugUnique = true;
        }
    }
    req.body.slug = finalSlug; // Safely overwrite the body with the guaranteed unique slug
    // ------------------------------------------

    // NEW: Smart SKU Generation & Pre-database Image validation
    if (variants && Array.isArray(variants)) {
        const brandAbbr = getStoreCode();
        let collectionAbbr = "GEN"; // Default fallback
        
        // Fetch collection name for abbreviation if it exists
        if (collectionRef) {
            const Collection = mongoose.model("Collection");
            const col = await Collection.findById(collectionRef);
            if (col) collectionAbbr = generateAbbreviation(col.name, 3);
        }
        
        const categoryAbbr = generateAbbreviation(categoryName, 3);
        const baseDetails = { brandAbbr, collectionAbbr, categoryAbbr };
        const localSkus = new Set(); // Tracks SKUs in this specific request
        const existingSkus = new Set(await Product.distinct("variants.sizes.sku"));

        for (const variant of variants) {
            // 1. Image Limit Validation
            if (variant.images && variant.images.length > 5) {
                throw new ApiError(400, `Maximum 5 images allowed per color variation. (Exceeded in color: ${variant.colorName || 'Unknown'})`);
            }
            
            // 2. Dynamic SKU Generation
            if (variant.sizes && Array.isArray(variant.sizes)) {
                for (const size of variant.sizes) {
                    // Only generate if SKU is missing or looks like generic user input (lacks dashes)
                    if (!size.sku || !size.sku.includes("-")) {
                        size.sku = await generateSmartSku(baseDetails, variant.colorName, size.size, localSkus, existingSkus);
                    } else {
                        // Register existing valid SKU to prevent accidental collisions in the loop
                        localSkus.add(size.sku); 
                    }
                }
            }
        }
    }

    const product = await Product.create(req.body);

    return res.status(201).json(new ApiResponse(201, product, "Product created successfully"));
});

export const getAllProducts = asyncHandler(async (req, res) => {
    const { search, ids, collection, category, featured, published, stock, sort, dateRange, dateFrom, dateTo } = req.query;
    const { page, limit, skip } = getPagination(req.query, { defaultLimit: 10 });
    const isAdmin = req.user && req.user.role === "admin";
    
    const baseQuery = isAdmin ? { isDeleted: NOT_DELETED } : { ...LIVE_PRODUCT };

    Object.assign(baseQuery, buildNameFilter(search));

    // Category slug or id, including its subcategories
    if (category === "unassigned") baseQuery.category = null;
    else if (category) baseQuery.category = { $in: await resolveCategoryIds(category) };

    // Comma-separated ids, used to show a guest's wishlist
    if (typeof ids === "string") {
        baseQuery._id = {
            $in: ids.split(",").slice(0, 100)
                .filter((id) => mongoose.isObjectIdOrHexString(id))
                .map((id) => new mongoose.Types.ObjectId(id))
        };
    }
    
    if (isAdmin) {
        if (published === 'true') baseQuery.published = true;
        if (published === 'false') baseQuery.published = { $ne: true }; 
        if (featured === 'true') baseQuery.isFeatured = true;
        if (featured === 'false') baseQuery.isFeatured = { $ne: true };
        if (stock === 'out') baseQuery.variants = { $elemMatch: { sizes: { $elemMatch: { stock: 0 } } } };
        if (stock === 'low') baseQuery.variants = { $elemMatch: { sizes: { $elemMatch: { stock: { $lt: 5, $gt: 0 } } } } };
    } else {
        if (featured === 'true') baseQuery.isFeatured = true;
    }

    const now = new Date();
    let rangeStart;
    let rangeEnd;
    if (dateRange === "today") {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    } else if (dateRange === "this_week") {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        rangeEnd = new Date(rangeStart);
        rangeEnd.setDate(rangeStart.getDate() + 7);
    } else if (dateRange === "this_month") {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
        rangeEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    } else if (dateRange === "this_year") {
        rangeStart = new Date(now.getFullYear(), 0, 1);
        rangeEnd = new Date(now.getFullYear() + 1, 0, 1);
    } else if (dateRange === "custom") {
        rangeStart = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
        rangeEnd = dateTo ? new Date(`${dateTo}T00:00:00`) : null;
        if (rangeEnd) rangeEnd.setDate(rangeEnd.getDate() + 1);
        if ((rangeStart && Number.isNaN(rangeStart.getTime())) || (rangeEnd && Number.isNaN(rangeEnd.getTime()))) {
            throw new ApiError(400, "Invalid custom date range provided");
        }
        if (rangeStart && rangeEnd && rangeStart >= rangeEnd) {
            throw new ApiError(400, "Custom start date must be before the end date");
        }
    }
    if (rangeStart || rangeEnd) {
        baseQuery.createdAt = {};
        if (rangeStart) baseQuery.createdAt.$gte = rangeStart;
        if (rangeEnd) baseQuery.createdAt.$lt = rangeEnd;
    }

    // Product counts by collection, shown in the admin panel only
    const collectionCountsAgg = !isAdmin ? [] : await Product.aggregate([
        { $match: baseQuery },
        { $group: { _id: "$collectionRef", count: { $sum: 1 } } }
    ]);

    const collectionCounts = {};
    let totalOverall = 0;
    collectionCountsAgg.forEach(item => {
        const key = item._id ? item._id.toString() : "unassigned";
        collectionCounts[key] = item.count;
        totalOverall += item.count;
    });
    collectionCounts.Total = totalOverall;

    // Apply the specific collection filter for the list
    const query = { ...baseQuery };
    if (collection) {
        if (collection === "unassigned") query.collectionRef = null;
        else query.collectionRef = collection;
    }

    let sortOptions = { createdAt: -1 };
    if (sort === "price_asc") sortOptions = { basePrice: 1 };
    else if (sort === "price_desc") sortOptions = { basePrice: -1 };
    else if (sort === "bestselling") sortOptions = { soldCount: -1 };
    else if (sort === "featured") sortOptions = { isFeatured: -1, createdAt: -1 };

    // Shoppers get what a product card shows. The build asks for everything, to
    // write the product pages for search engines.
    const fields = isAdmin || req.query.fields === "full" ? "" : PRODUCT_CARD_FIELDS;
    const products = await Product.find(query)
        .select(fields)
        .populate("collectionRef", "name slug")
        .populate("category", "name slug")
        .sort(sortOptions)
        .skip(skip)
        .limit(limit);

    const total = await Product.countDocuments(query);

    return res.status(200).json(new ApiResponse(200, {
        products,
        total,
        ...(isAdmin && { collectionCounts }),
        page,
        pages: Math.ceil(total / limit)
    }, "Products fetched successfully"));
});

// Lightweight results for the predictive search dropdown
export const searchProducts = asyncHandler(async (req, res) => {
    const query = normalizeSearchQuery(req.query.q);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 6, 1), 12);
    const nameFilter = buildNameFilter(query);
    const { category } = req.query; // Slug or id; on its own it returns that category's bestsellers

    const products = nameFilter || category
        ? await Product.find({
            published: true,
            isDeleted: { $ne: true },
            ...nameFilter,
            ...(category && { category: { $in: await resolveCategoryIds(category) } })
        })
            .select("name slug basePrice discount thumbnail collectionRef category")
            .populate("collectionRef", "name slug")
            .populate("category", "name slug")
            .sort({ soldCount: -1, createdAt: -1 })
            .limit(limit)
            .lean()
        : [];

    return res.status(200).json(
        new ApiResponse(200, { query, products: products.map(toSearchResult) }, "Search results fetched successfully")
    );
});

const createGetProduct = (visibility) => asyncHandler(async (req, res) => {
    // We populate the collection details for the frontend
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true }, ...visibility })
        .populate("collectionRef", "name slug")
        .populate("category", "name slug isActive");

    if (!product) {
        throw new ApiError(404, "Product not found");
    }

    return res.status(200).json(new ApiResponse(200, product, "Product fetched successfully"));
});

export const getProductById = createGetProduct({ published: true });
export const getAdminProductById = createGetProduct({}); // Drafts too

const listSizes = (variants) => variants.flatMap((variant) =>
    (variant.sizes || []).map((size) => ({ ...size, label: `${variant.colorName} / ${size.size}` })));

// Orders change stock while the edit form is open, so a size keeps its current
// stock unless the admin typed a new number. The form sends the number it loaded
// as `expectedStock`; if that is outdated, the admin has to look again.
const mergeStock = (variants, savedVariants) => {
    const savedSizes = listSizes(savedVariants);
    const conflicts = [];

    const merged = variants.map((variant) => ({
        ...variant,
        sizes: (variant.sizes || []).map(({ expectedStock, ...size }) => {
            const saved = savedSizes.find((option) => (size._id ? String(option._id) === String(size._id) : option.sku === size.sku));
            if (!saved) return size; // A new size
            const isEdited = Number.isInteger(expectedStock) && size.stock !== expectedStock;
            if (!isEdited) return { ...size, stock: saved.stock };
            if (saved.stock !== expectedStock) conflicts.push(saved);
            return size;
        })
    }));

    if (conflicts.length) {
        const list = conflicts.map(({ label, stock }) => `${label} is now ${stock}`).join(", ");
        throw new ApiError(
            409,
            `Stock changed while you were editing: ${list}. Check the numbers and save again.`,
            conflicts.map(({ _id, stock }) => ({ sizeId: _id, stock }))
        );
    }
    return merged;
};

export const updateProductById = asyncHandler(async (req, res) => {
    const { variants, collectionRef } = req.body;
    const categoryName = await checkCategory(req.body);

    // NEW: Smart SKU Generation & Pre-database Image validation
    if (variants && Array.isArray(variants)) {
        const brandAbbr = getStoreCode();
        let collectionAbbr = "GEN"; 
        
        if (collectionRef) {
            const Collection = mongoose.model("Collection");
            const col = await Collection.findById(collectionRef);
            if (col) collectionAbbr = generateAbbreviation(col.name, 3);
        }
        
        const categoryAbbr = generateAbbreviation(categoryName, 3);
        const baseDetails = { brandAbbr, collectionAbbr, categoryAbbr };
        const localSkus = new Set();
        const existingSkus = new Set(await Product.distinct("variants.sizes.sku"));

        for (const variant of variants) {
            // 1. Image Limit Validation
            if (variant.images && variant.images.length > 5) {
                throw new ApiError(400, `Maximum 5 images allowed per color variation. (Exceeded in color: ${variant.colorName || 'Unknown'})`);
            }
            
            // 2. Dynamic SKU Generation
            if (variant.sizes && Array.isArray(variant.sizes)) {
                for (const size of variant.sizes) {
                    if (!size.sku || !size.sku.includes("-")) {
                        size.sku = await generateSmartSku(baseDetails, variant.colorName, size.size, localSkus, existingSkus);
                    } else {
                        localSkus.add(size.sku);
                    }
                }
            }
        }
    }

    const updates = pickAllowedFields(req.body, [
        "name",
        "slug",
        "description",
        "basePrice",
        "discount",
        "collectionRef",
        "category",
        "published",
        "isFeatured",
        "thumbnail",
        "sizeChartImage",
        "customSizing",
        "variants"
    ]);

    let product;
    // Runs again if an order changes the product at the same moment
    await mongoose.connection.transaction(async (session) => {
        const saved = await Product.findById(req.params.id).session(session).lean();
        if (!saved) throw new ApiError(404, "Product not found");

        const changes = Array.isArray(variants) ? { ...updates, variants: mergeStock(variants, saved.variants || []) } : updates;
        product = await Product.findByIdAndUpdate(saved._id, { $set: changes }, { new: true, runValidators: true, session });
    });
    notifyBackInStock(product._id); // Not awaited: emails are sent in the background
    
    return res.status(200).json(new ApiResponse(200, product, "Product updated successfully"));
});

export const deleteProductById = asyncHandler(async (req, res) => {
    const product = await Product.findByIdAndUpdate(
        req.params.id,
        { $set: { isDeleted: true } },
        { new: true }
    );
    if (!product) throw new ApiError(404, "Product not found");
    return res.status(200).json(new ApiResponse(200, {}, "Product moved to trash successfully"));
});

export const updateProductStock = asyncHandler(async (req, res) => {
    const { variantId, sizeId, stock } = req.body;
    const parsedStock = Number(stock);
    if (!variantId || !sizeId || !Number.isInteger(parsedStock) || parsedStock < 0) {
        throw new ApiError(400, "variantId, sizeId, and a non-negative integer stock value are required");
    }

    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!product) throw new ApiError(404, "Product not found");
    const variant = product.variants.id(variantId);
    const size = variant?.sizes.id(sizeId);
    if (!size) throw new ApiError(404, "Product size variant not found");

    size.stock = parsedStock;
    await product.save();
    notifyBackInStock(product._id);
    return res.status(200).json(new ApiResponse(200, product, "Stock updated successfully"));
});

export const toggleProductFeatured = asyncHandler(async (req, res) => {
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!product) throw new ApiError(404, "Product not found");
    product.isFeatured = !product.isFeatured;
    await product.save();
    return res.status(200).json(new ApiResponse(200, product, "Featured status updated successfully"));
});

export const toggleProductStatus = asyncHandler(async (req, res) => {
    const product = await Product.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!product) throw new ApiError(404, "Product not found");
    product.published = !product.published;
    await product.save();
    notifyBackInStock(product._id);
    return res.status(200).json(new ApiResponse(200, product, "Publish status updated successfully"));
});

export const bulkUpdateProducts = asyncHandler(async (req, res) => {
    const { ids, action } = req.body;
    const validActions = ["publish", "draft", "delete"];
    if (!Array.isArray(ids) || ids.length === 0 || !validActions.includes(action)) {
        throw new ApiError(400, "ids and a valid bulk action are required");
    }

    const update = action === "publish"
        ? { $set: { published: true } }
        : action === "draft"
            ? { $set: { published: false } }
            : { $set: { isDeleted: true } };
    await Product.updateMany({ _id: { $in: ids }, isDeleted: { $ne: true } }, update);
    if (action === "publish") notifyBackInStock(ids);
    return res.status(200).json(new ApiResponse(200, {}, "Bulk product action completed successfully"));
});
