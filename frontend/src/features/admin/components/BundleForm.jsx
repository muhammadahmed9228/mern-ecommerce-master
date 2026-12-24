import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { storeConfig } from "../../../config/storeConfig";
import { toIndentedList } from "../../categories/categoryTree";
import { getAdminCategoriesApi, getAdminCollectionsApi } from "../api/adminApi";
import ProductPicker from "./ProductPicker";

const INPUT = "mt-1 w-full border border-neutral-300 bg-white px-3 py-2 font-normal outline-none focus:border-brand-dark";

function CheckList({ title, options, selected, onChange }) {
  if (!options.length) return null;
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium">{title}</legend>
      <div className="mt-1 max-h-52 space-y-1 overflow-y-auto border border-neutral-300 p-3">
        {options.map(({ _id, name, depth = 0 }) => (
          <label key={_id} className="flex cursor-pointer items-center gap-2 text-sm" style={{ paddingLeft: `${depth * 1.25}rem` }}>
            <input type="checkbox" checked={selected.includes(_id)} onChange={() => toggle(_id)} className="h-4 w-4 shrink-0 accent-brand-dark" />
            <span className="truncate">{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function BundleForm({ bundle, onSubmit, onCancel, isSubmitting }) {
  const [form, setForm] = useState({
    title: bundle?.title || "",
    slug: bundle?.slug || "",
    description: bundle?.description || "",
    minItems: String(bundle?.minItems ?? 3),
    discountType: bundle?.discountType || "percent",
    discountValue: String(bundle?.discountValue ?? ""),
    isActive: bundle?.isActive ?? true,
  });
  const [products, setProducts] = useState(bundle?.eligibleProductIds || []);
  const [collectionIds, setCollectionIds] = useState(bundle?.eligibleCollectionIds || []);
  const [categoryIds, setCategoryIds] = useState(bundle?.eligibleCategoryIds || []);
  const [options, setOptions] = useState({ collections: [], categories: [] });
  const isPercent = form.discountType === "percent";
  const setField = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  useEffect(() => {
    let active = true;
    Promise.all([getAdminCollectionsApi({ limit: 100 }), getAdminCategoriesApi()])
      .then(([collections, categories]) => {
        if (!active) return;
        setOptions({ collections: collections.data.collections || collections.data, categories: toIndentedList(categories.data.categories) });
      })
      .catch(() => toast.error("Collections and categories couldn't be loaded"));
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!products.length && !collectionIds.length && !categoryIds.length) {
      return toast.error("Choose at least one product, collection or category.");
    }
    onSubmit({
      ...form,
      minItems: Number(form.minItems),
      discountValue: Number(form.discountValue),
      eligibleProductIds: products.map((product) => product._id),
      eligibleCollectionIds: collectionIds,
      eligibleCategoryIds: categoryIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
        <h2 className="text-xl font-semibold">{bundle ? "Edit bundle" : "New bundle"}</h2>
        <button type="button" onClick={onCancel} className="cursor-pointer text-sm text-neutral-600 hover:text-neutral-900">Cancel</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Title
          <input type="text" required maxLength={100} value={form.title} onChange={setField("title")} className={INPUT} />
        </label>
        <label className="text-sm font-medium">
          Page address
          <input type="text" maxLength={80} value={form.slug} onChange={setField("slug")} placeholder="Made from the title if empty" className={INPUT} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Description
          <textarea rows={2} maxLength={500} value={form.description} onChange={setField("description")} className={INPUT} />
        </label>
      </div>

      <div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium">
            Offer
            <select value={form.discountType} onChange={setField("discountType")} className={INPUT}>
              <option value="percent">Percentage off</option>
              <option value="fixedPrice">Set price for the bundle</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            {isPercent ? "Minimum items" : "Number of items"}
            <input type="number" required min="2" max="20" step="1" value={form.minItems} onChange={setField("minItems")} className={INPUT} />
          </label>
          <label className="text-sm font-medium">
            {isPercent ? "Discount (%)" : `Bundle price (${storeConfig.market.currencySymbol})`}
            <input type="number" required min="0.01" max={isPercent ? 100 : undefined} step="any" value={form.discountValue} onChange={setField("discountValue")} className={INPUT} />
          </label>
        </div>
        <p className="mt-2 text-sm text-neutral-600">
          {isPercent
            ? "Customers can add more than the minimum, up to 20 items, and the discount covers all of them."
            : "Customers pick exactly this many items and pay this price for all of them together."}
        </p>
      </div>

      <div className="space-y-4 border-t border-neutral-200 pt-5">
        <div>
          <h3 className="font-semibold">What customers can choose from</h3>
          <p className="mt-1 text-sm text-neutral-600">Anything in the collections and categories you tick, plus the products you add.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <CheckList title="Collections" options={options.collections} selected={collectionIds} onChange={setCollectionIds} />
          <CheckList title="Categories" options={options.categories} selected={categoryIds} onChange={setCategoryIds} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-sm font-medium">Add products</p>
            <ProductPicker
              autoFocus={false}
              onSelect={(product) => setProducts((current) => (current.some((item) => item._id === product._id) ? current : [...current, product]))}
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Added products ({products.length})</p>
            {products.length === 0 && <p className="py-2 text-sm text-neutral-600">None yet.</p>}
            <ul className="max-h-76 divide-y divide-neutral-200 overflow-y-auto">
              {products.map((product) => (
                <li key={product._id} className="flex items-center gap-3 py-2 text-sm">
                  <img src={product.thumbnail?.url} alt="" loading="lazy" className="h-12 w-9 shrink-0 bg-brand-secondary/30 object-cover" />
                  <span className="min-w-0 flex-1 truncate">
                    {product.name}
                    {(product.isDeleted || !product.published) && <span className="block text-xs text-neutral-600">{product.isDeleted ? "Deleted" : "Draft"}, not shown to customers</span>}
                  </span>
                  <button type="button" onClick={() => setProducts(products.filter((item) => item._id !== product._id))} aria-label={`Remove ${product.name}`} className="cursor-pointer text-neutral-600 underline underline-offset-4 hover:text-red-800">Remove</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-brand-dark" />
          Show in the store
        </label>
        <button type="submit" disabled={isSubmitting} className="cursor-pointer bg-brand-dark px-6 py-2.5 text-sm font-medium text-white transition hover:bg-brand-primary disabled:opacity-50">
          {isSubmitting ? "Saving..." : "Save bundle"}
        </button>
      </div>
    </form>
  );
}
