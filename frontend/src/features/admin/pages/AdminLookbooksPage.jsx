import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  createLookbookApi,
  deleteLookbookApi,
  getAdminLookbooksApi,
  updateLookbookApi,
} from "../api/adminApi";
import ActionIcon from "../components/ActionIcon";
import FeatureGate from "../components/FeatureGate";
import LookbookForm from "../components/LookbookForm";

function LookbooksManager() {
  const [lookbooks, setLookbooks] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [editing, setEditing] = useState(null); // A lookbook, or "new"
  const [submitting, setSubmitting] = useState(false);
  const [version, setVersion] = useState(0); // Increased to reload the list

  useEffect(() => {
    let active = true;
    getAdminLookbooksApi()
      .then(({ data }) => {
        if (!active) return;
        setLookbooks(data.lookbooks);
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
      if (editing === "new") await createLookbookApi(data);
      else await updateLookbookApi(editing._id, data);
      toast.success("Lookbook saved");
      setEditing(null);
      setVersion((current) => current + 1);
    } catch (error) {
      toast.error(error.message || "Failed to save lookbook");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (lookbook) => {
    if (!window.confirm(`Delete "${lookbook.title}" and its image?`)) return;
    try {
      await deleteLookbookApi(lookbook._id);
      toast.success("Lookbook deleted");
      setVersion((current) => current + 1);
    } catch (error) {
      toast.error(error.message || "Failed to delete lookbook");
    }
  };

  if (hasError) return <p className="py-10 text-neutral-700">Lookbooks couldn't be loaded. Refresh the page to try again.</p>;
  if (!lookbooks) return <div className="py-10 text-center">Loading lookbooks...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">Lookbooks</h1>
        {!editing && (
          <button type="button" onClick={() => setEditing("new")} className="cursor-pointer bg-brand-dark px-4 py-2 text-sm text-white transition hover:bg-brand-primary">
            Add lookbook
          </button>
        )}
      </div>

      {editing ? (
        <LookbookForm
          lookbook={editing === "new" ? null : editing}
          onSubmit={handleSubmit}
          onCancel={() => setEditing(null)}
          isSubmitting={submitting}
        />
      ) : lookbooks.length === 0 ? (
        <p className="max-w-md py-6 leading-relaxed text-neutral-700">
          Upload a styled photo and pin products to it. Customers can then add them to the cart straight from the home page.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-lg border border-brand-secondary bg-white">
          {lookbooks.map((lookbook) => (
            <li key={lookbook._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
              <img src={lookbook.imageUrl} alt="" loading="lazy" className="h-20 w-28 shrink-0 bg-brand-secondary/30 object-cover" />
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-medium text-brand-dark">{lookbook.title}</p>
                <p className="mt-1 text-sm text-neutral-600">
                  {lookbook.hotspots.length} {lookbook.hotspots.length === 1 ? "pin" : "pins"}, display order {lookbook.sortOrder}
                </p>
                <p className={`mt-1 text-sm ${lookbook.isActive ? "text-green-800" : "text-neutral-600"}`}>
                  {lookbook.isActive ? "On the home page" : "Hidden"}
                </p>
              </div>
              <div className="flex gap-5 text-sm">
                <button type="button" onClick={() => setEditing(lookbook)} aria-label={`Edit ${lookbook.title}`} className="cursor-pointer text-brand-dark hover:text-brand-primary"><ActionIcon type="edit" label="Edit" /></button>
                <button type="button" onClick={() => handleDelete(lookbook)} aria-label={`Delete ${lookbook.title}`} className="cursor-pointer text-red-700 hover:text-red-900"><ActionIcon type="delete" label="Delete" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminLookbooksPage() {
  return <FeatureGate feature="shoppableLookbook" name="Lookbooks"><LookbooksManager /></FeatureGate>;
}
