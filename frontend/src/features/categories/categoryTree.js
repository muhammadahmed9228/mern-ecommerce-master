// The categories from the root down to the one with this slug, or [] if unknown
export const findCategoryPath = (tree, slug) => {
  for (const category of tree) {
    if (category.slug === slug) return [category];
    const path = findCategoryPath(category.children, slug);
    if (path.length) return [category, ...path];
  }
  return [];
};

// The admin API returns a flat list. This puts subcategories after their
// parent, with their depth and the siblings they are ordered among.
export const toIndentedList = (categories, parentId = null, depth = 0) => {
  const siblings = categories.filter((category) => (category.parent || null) === parentId);
  return siblings.flatMap((category) => [
    { ...category, depth, siblings: siblings.map((sibling) => sibling._id) },
    ...toIndentedList(categories, category._id, depth + 1),
  ]);
};
