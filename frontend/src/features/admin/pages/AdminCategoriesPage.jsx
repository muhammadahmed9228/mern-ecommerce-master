import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { toIndentedList } from "../../categories/categoryTree";
import {
  createCategoryApi,
  deleteCategoryApi,
  getAdminCategoriesApi,
  reorderCategoriesApi,
  updateCategoryApi,
} from "../api/adminApi";
import ActionIcon from "../components/ActionIcon";
import CategoryForm from "../components/CategoryForm";

function MoveButton({ direction, name, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={`Move ${name} ${direction}`} title={`Move ${direction}`} className="flex h-7 w-8 cursor-pointer items-center justify-center text-neutral-700 hover:text-brand-primary disabled:cursor-not-allowed disabled:opacity-25">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        <path d={direction === "up" ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
      </svg>
    </button>
  );
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [editing, setEditing] = useState(null); // A category, or "new"
  const [isBusy, setIsBusy] = useState(false);
  const [version, setVersion] = useState(0); // Increased to reload the list

  useEffect(() => {
    let active = true;
    getAdminCategoriesApi()
      .then(({ data }) => {
        if (!active) return;
        setCategories(data.categories);
        setHasError(false);
      })
      .catch(() => {
        if (active) setHasError(true);
      })
      .finally(() => {
        if (active) setIsBusy(false);
      });
    return () => {
      active = false;
    };
  }, [version]);

  const reload = () => setVersion((current) => current + 1);

  const handleSubmit = async (data) => {
    setIsBusy(true);
    try {
      if (editing === "new") await createCategoryApi(data);
      else await updateCategoryApi(editing._id, data);
      toast.success("Category saved");
      setEditing(null);
      reload();
    } catch (error) {
      toast.error(error.message || "Failed to save category");
      setIsBusy(false);
    }
  };

  const handleMove = async ({ _id, siblings }, step) => {
    const ids = [...siblings];
    const index = ids.indexOf(_id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    setIsBusy(true);
    try {
      await reorderCategoriesApi(ids);
    } catch (error) {
      toast.error(error.message || "Failed to reorder categories");
    }
    reload(); // Also after a failure, to show the saved order
  };

  const handleDelete = async (category) => {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    try {
      try {
        await deleteCategoryApi(category._id);
      } catch (error) {
        if (error.statusCode !== 409) throw error;
        const confirmed = window.confirm(
          `${error.message}.\n\nDelete it anyway? Its products will have no category, and its subcategories will move up one level.`,
        );
        if (!confirmed) return;
        await deleteCategoryApi(category._id, { force: true });
      }
      toast.success("Category deleted");
      reload();
    } catch (error) {
      toast.error(error.message || "Failed to delete category");
    }
  };

  if (hasError) return <p className="py-10 text-neutral-700">Categories couldn't be loaded. Refresh the page to try again.</p>;
  if (!categories) return <div className="py-10 text-center">Loading categories...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">Categories</h1>
        {!editing && (
          <button type="button" onClick={() => setEditing("new")} className="cursor-pointer bg-brand-dark px-4 py-2 text-sm text-white transition hover:bg-brand-primary">
            Add category
          </button>
        )}
      </div>

      {editing ? (
        <CategoryForm category={editing === "new" ? null : editing} categories={categories} onSubmit={handleSubmit} onCancel={() => setEditing(null)} isSubmitting={isBusy} />
      ) : categories.length === 0 ? (
        <p className="max-w-md py-6 leading-relaxed text-neutral-700">
          Categories group products by type, such as shirts or shoes. Customers can browse them from the menu and filter the shop page.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-lg border border-brand-secondary bg-white">
          {toIndentedList(categories).map((category) => {
            const position = category.siblings.indexOf(category._id);
            return (
              <li key={category._id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                <div className="flex min-w-0 flex-1 basis-56 items-center gap-4" style={{ paddingLeft: `${category.depth * 1.75}rem` }}>
                  <div className="shrink-0">
                    <MoveButton direction="up" name={category.name} disabled={isBusy || position === 0} onClick={() => handleMove(category, -1)} />
                    <MoveButton direction="down" name={category.name} disabled={isBusy || position === category.siblings.length - 1} onClick={() => handleMove(category, 1)} />
                  </div>
                  {category.imageUrl
                    ? <img src={category.imageUrl} alt="" loading="lazy" className="h-14 w-14 shrink-0 bg-brand-secondary/30 object-cover" />
                    : <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center bg-brand-secondary/30 font-serif text-xl text-brand-primary">{category.name[0]}</div>}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-brand-dark">{category.name}</p>
                    <p className="mt-0.5 text-sm text-neutral-600">
                      {category.productCount} {category.productCount === 1 ? "product" : "products"}{!category.isActive && ", hidden"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-5 text-sm">
                  <button type="button" onClick={() => setEditing(category)} aria-label={`Edit ${category.name}`} className="cursor-pointer text-brand-dark hover:text-brand-primary"><ActionIcon type="edit" label="Edit" /></button>
                  <button type="button" onClick={() => handleDelete(category)} aria-label={`Delete ${category.name}`} className="cursor-pointer text-red-700 hover:text-red-900"><ActionIcon type="delete" label="Delete" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
