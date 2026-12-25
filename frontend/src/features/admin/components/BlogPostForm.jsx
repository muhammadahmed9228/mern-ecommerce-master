import { useState } from "react";
import { toast } from "react-toastify";
import { storeConfig } from "../../../config/storeConfig";
import ImageUploader from "./ImageUploader";
import RichTextEditor from "./RichTextEditor";

const INPUT = "mt-1 w-full border border-neutral-300 bg-white px-3 py-2 font-normal outline-none focus:border-brand-dark";
const HELP = "mt-1 block text-xs font-normal text-neutral-600";

const toForm = (post) => ({
  title: post?.title || "",
  slug: post?.slug || "",
  excerpt: post?.excerpt || "",
  contentHtml: post?.contentHtml || "",
  coverImage: post?.coverImage?.url ? post.coverImage : null,
  tags: (post?.tags || []).join(", "),
  authorName: post?.authorName || "",
  seoTitle: post?.seoTitle || "",
  seoDescription: post?.seoDescription || "",
});

export default function BlogPostForm({ post, onSubmit, onCancel, isSubmitting }) {
  const [form, setForm] = useState(() => toForm(post));
  const isPublished = post?.status === "published";
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));

  // The button that was pressed decides the status
  const handleSubmit = (event) => {
    event.preventDefault();
    const status = event.nativeEvent.submitter?.value || post?.status || "draft";
    if (status === "published" && !form.contentHtml) return toast.error("Write something before publishing.");
    onSubmit({
      ...form,
      tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      status,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
        <h2 className="text-xl font-semibold">{post ? "Edit article" : "New article"}</h2>
        <button type="button" onClick={onCancel} className="cursor-pointer text-sm text-neutral-600 hover:text-neutral-900">Back to all articles</button>
      </div>

      <label className="block text-sm font-medium">
        Title
        <input type="text" required maxLength={160} value={form.title} onChange={set("title")} className={`${INPUT} text-lg`} />
      </label>
      <label className="block text-sm font-medium">
        Summary
        <textarea maxLength={300} rows={2} value={form.excerpt} onChange={set("excerpt")} className={INPUT} />
        <span className={HELP}>One or two sentences, shown in the list and under the title.</span>
      </label>

      <div>
        <ImageUploader label={form.coverImage ? "Replace cover image" : "Cover image"} currentImage={form.coverImage} onUploadSuccess={(coverImage) => setForm((current) => ({ ...current, coverImage }))} />
        {form.coverImage && (
          <button type="button" onClick={() => setForm({ ...form, coverImage: null })} className="mt-2 cursor-pointer text-sm text-red-700 hover:text-red-900">Remove cover image</button>
        )}
      </div>

      <RichTextEditor label="Article" initialHtml={form.contentHtml} onChange={(contentHtml) => setForm((current) => ({ ...current, contentHtml }))} />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Author
          <input type="text" maxLength={80} value={form.authorName} onChange={set("authorName")} className={INPUT} />
        </label>
        <label className="text-sm font-medium">
          Tags
          <input type="text" value={form.tags} onChange={set("tags")} className={INPUT} />
          <span className={HELP}>Up to 10, separated by commas.</span>
        </label>
      </div>

      <fieldset className="space-y-4 border-t border-neutral-200 pt-5">
        <legend className="float-left mb-4 w-full font-semibold text-brand-dark">Search engines</legend>
        <label className="clear-left block text-sm font-medium">
          Page address
          <input type="text" maxLength={160} value={form.slug} onChange={set("slug")} className={INPUT} />
          <span className={HELP}>
            {form.slug ? `/journal/${form.slug}` : "Leave empty to make it from the title."}
            {isPublished && form.slug !== post.slug && " Links to the old address will stop working."}
          </span>
        </label>
        <label className="block text-sm font-medium">
          Title in search results
          <input type="text" maxLength={160} value={form.seoTitle} onChange={set("seoTitle")} placeholder={form.title && `${form.title} | ${storeConfig.name}`} className={INPUT} />
        </label>
        <label className="block text-sm font-medium">
          Description in search results
          <textarea maxLength={300} rows={2} value={form.seoDescription} onChange={set("seoDescription")} placeholder={form.excerpt} className={INPUT} />
        </label>
      </fieldset>

      <div className="flex flex-wrap justify-end gap-3 border-t border-neutral-200 pt-5">
        <button type="submit" value="draft" disabled={isSubmitting} className="cursor-pointer border border-neutral-400 px-5 py-2.5 text-sm font-medium text-brand-dark transition hover:border-brand-dark disabled:opacity-50">
          {isPublished ? "Unpublish and save" : "Save draft"}
        </button>
        <button type="submit" value="published" disabled={isSubmitting} className="cursor-pointer bg-brand-dark px-6 py-2.5 text-sm font-medium text-white transition hover:bg-brand-primary disabled:opacity-50">
          {isSubmitting ? "Saving..." : isPublished ? "Save changes" : "Publish"}
        </button>
      </div>
    </form>
  );
}
