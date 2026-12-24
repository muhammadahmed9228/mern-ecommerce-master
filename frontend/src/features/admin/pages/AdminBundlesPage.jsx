import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { formatPrice } from "../../../utils/formatPrice";
import { describeOffer } from "../../bundles/bundle";
import { createBundleApi, deleteBundleApi, getAdminBundlesApi, updateBundleApi } from "../api/adminApi";
import ActionIcon from "../components/ActionIcon";
import BundleForm from "../components/BundleForm";
import FeatureGate from "../components/FeatureGate";

function BundlesManager() {
  const [bundles, setBundles] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [editing, setEditing] = useState(null); // A bundle, or "new"
  const [submitting, setSubmitting] = useState(false);
  const [version, setVersion] = useState(0); // Increased to reload the list

  useEffect(() => {
    let active = true;
    getAdminBundlesApi()
      .then(({ data }) => {
        if (!active) return;
        setBundles(data.bundles);
        setHasError(false);
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, [version]);

  const handleSubmit = async (data) => {
    setSubmitting(true);
    try {
      if (editing === "new") await createBundleApi(data);
      else await updateBundleApi(editing._id, data);
      toast.success("Bundle saved");
      setEditing(null);
      setVersion((current) => current + 1);
    } catch (error) {
      toast.error(error.message || "Failed to save bundle");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (bundle) => {
    if (!window.confirm(`Delete "${bundle.title}"? Customers with this bundle in their cart will have to remove it.`)) return;
    try {
      await deleteBundleApi(bundle._id);
      toast.success("Bundle deleted");
      setVersion((current) => current + 1);
    } catch (error) {
      toast.error(error.message || "Failed to delete bundle");
    }
  };

  if (hasError) return <p className="py-10 text-neutral-700">Bundles couldn't be loaded. Refresh the page to try again.</p>;
  if (!bundles) return <div className="py-10 text-center">Loading bundles...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">Bundles</h1>
        {!editing && (
          <button type="button" onClick={() => setEditing("new")} className="cursor-pointer bg-brand-dark px-4 py-2 text-sm text-white transition hover:bg-brand-primary">Add bundle</button>
        )}
      </div>

      {editing ? (
        <BundleForm bundle={editing === "new" ? null : editing} onSubmit={handleSubmit} onCancel={() => setEditing(null)} isSubmitting={submitting} />
      ) : bundles.length === 0 ? (
        <p className="max-w-md py-6 leading-relaxed text-neutral-700">
          Let customers choose their own set of products at a better price. Active bundles appear on the Bundles page of your store.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-lg border border-brand-secondary bg-white">
          {bundles.map((bundle) => (
            <li key={bundle._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate font-medium text-brand-dark">{bundle.title}</p>
                <p className="mt-1 text-sm text-neutral-600">{describeOffer(bundle, formatPrice)}</p>
                <p className={`mt-1 text-sm ${bundle.isActive ? "text-green-800" : "text-neutral-600"}`}>{bundle.isActive ? "In the store" : "Hidden"}</p>
              </div>
              <div className="flex gap-5 text-sm">
                <button type="button" onClick={() => setEditing(bundle)} aria-label={`Edit ${bundle.title}`} className="cursor-pointer text-brand-dark hover:text-brand-primary"><ActionIcon type="edit" label="Edit" /></button>
                <button type="button" onClick={() => handleDelete(bundle)} aria-label={`Delete ${bundle.title}`} className="cursor-pointer text-red-700 hover:text-red-900"><ActionIcon type="delete" label="Delete" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminBundlesPage() {
  return <FeatureGate feature="bundleBuilder" name="Bundles"><BundlesManager /></FeatureGate>;
}
