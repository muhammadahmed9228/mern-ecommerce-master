import { useState } from "react";
import { toIndentedList } from "../../categories/categoryTree";
import ImageUploader from "./ImageUploader";

const INPUT = "mt-1 w-full border border-neutral-300 bg-white px-3 py-2 font-normal outline-none focus:border-brand-dark";

// A category can't go under itself or anything below it
const getParentOptions = (categories, category) => {
  const list = toIndentedList(categories);
  if (!category) return list;
  const start = list.findIndex((item) => item._id === category._id);
  if (start < 0) return list;
  let end = start + 1;
  while (end < list.length && list[end].depth > list[start].depth) end += 1;
  return [...list.slice(0, start), ...list.slice(end)];
};

export default function CategoryForm({ category, categories, onSubmit, onCancel, isSubmitting }) {
  const [form, setForm] = useState({
    name: category?.name || "",
    slug: category?.slug || "",
    description: category?.description || "",
    parent: category?.parent || "",
    isActive: category?.isActive ?? true,
  });
  const [image, setImage] = useState(category?.imageUrl ? { url: category.imageUrl, fileId: category.imageFileId || "" } : null);
  const setField = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit({ ...form, parent: form.parent || null, imageUrl: image?.url || "", imageFileId: image?.fileId || "" });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
        <h2 className="text-xl font-semibold">{category ? "Edit category" : "New category"}</h2>
        <button type="button" onClick={onCancel} className="cursor-pointer text-sm text-neutral-600 hover:text-neutral-900">Cancel</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Name
          <input type="text" required maxLength={80} value={form.name} onChange={setField("name")} className={INPUT} />
        </label>
        <label className="text-sm font-medium">
          Page address
          <input type="text" maxLength={80} value={form.slug} onChange={setField("slug")} placeholder="Made from the name if empty" className={INPUT} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Parent category
          <select value={form.parent} onChange={setField("parent")} className={INPUT}>
            <option value="">None (top level)</option>
            {getParentOptions(categories, category).map(({ _id, name, depth }) => (
              <option key={_id} value={_id}>{"\u00a0\u00a0\u00a0".repeat(depth)}{name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Description
          <textarea rows={3} maxLength={500} value={form.description} onChange={setField("description")} className={INPUT} />
        </label>
      </div>
      <div>
        <ImageUploader label={image ? "Replace image" : "Image (optional)"} currentImage={image} onUploadSuccess={setImage} />
        {image && <button type="button" onClick={() => setImage(null)} className="mt-2 cursor-pointer text-sm text-neutral-600 underline underline-offset-4 hover:text-red-800">Remove image</button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-brand-dark" />
          Show in the store
        </label>
        <button type="submit" disabled={isSubmitting} className="cursor-pointer bg-brand-dark px-6 py-2.5 text-sm font-medium text-white transition hover:bg-brand-primary disabled:opacity-50">
          {isSubmitting ? "Saving..." : "Save category"}
        </button>
      </div>
    </form>
  );
}
