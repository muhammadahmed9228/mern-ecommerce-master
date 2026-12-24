import useCategories from "../hooks/useCategories";
import { findCategoryPath } from "../categoryTree";

const chip = (isActive) =>
  `shrink-0 cursor-pointer border px-4 py-2 text-sm transition-colors ${
    isActive ? "border-brand-dark bg-brand-dark text-white" : "border-brand-secondary text-brand-dark hover:border-brand-dark"
  }`;

// One row of chips per level: the top categories, then the subcategories of
// whatever is selected.
export default function CategoryFilter({ value, onChange, className = "" }) {
  const categories = useCategories();
  if (categories.length === 0) return null;

  const path = findCategoryPath(categories, value);
  const rows = [
    { label: "Categories", options: categories, allValue: "", selected: path[0]?.slug || "" },
    ...path.filter((category) => category.children.length).map((category, index) => ({
      label: `${category.name} subcategories`,
      options: category.children,
      allValue: category.slug,
      selected: path[index + 1]?.slug || category.slug,
    })),
  ];

  return (
    <div className={`space-y-3 ${className}`}>
      {rows.map(({ label, options, allValue, selected }) => (
        <div key={label} role="group" aria-label={label} className="no-scrollbar flex gap-2 overflow-x-auto">
          <button type="button" aria-pressed={selected === allValue} onClick={() => onChange(allValue)} className={chip(selected === allValue)}>All</button>
          {options.map(({ _id, name, slug }) => (
            <button key={_id} type="button" aria-pressed={selected === slug} onClick={() => onChange(slug)} className={chip(selected === slug)}>
              {name}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
