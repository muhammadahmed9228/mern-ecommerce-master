const MAX_QUERY_LENGTH = 100;
const MAX_WORDS = 8;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const normalizeSearchQuery = (value) =>
    (typeof value === "string" ? value : "").trim().slice(0, MAX_QUERY_LENGTH);

// Every word must appear in the name, in any order. Shared by the predictive
// search and the products page so both return the same matches.
export const buildNameFilter = (query) => {
    const words = normalizeSearchQuery(query).split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
    return words.length
        ? { $and: words.map((word) => ({ name: { $regex: escapeRegex(word), $options: "i" } })) }
        : null;
};

// `price` is what the customer pays; `compareAtPrice` is set only on sale items.
export const toSearchResult = (product) => {
    const onSale = product.discount > 0;
    const price = onSale ? product.basePrice * (1 - product.discount / 100) : product.basePrice;
    return {
        _id: product._id,
        title: product.name,
        slug: product.slug,
        price: Math.round(price * 100) / 100,
        compareAtPrice: onSale ? product.basePrice : null,
        discount: product.discount || 0,
        thumbnail: product.thumbnail?.url || null,
        collection: product.collectionRef
            ? { name: product.collectionRef.name, slug: product.collectionRef.slug }
            : null,
        category: product.category ? { name: product.category.name, slug: product.category.slug } : null
    };
};
