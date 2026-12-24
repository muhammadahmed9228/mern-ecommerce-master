import { useState, useEffect, useReducer } from "react";
import { toast } from "react-toastify";
import {
  getAdminHomeSectionsApi,
  createHomeSectionApi,
  updateHomeSectionApi,
  deleteHomeSectionApi,
} from "../api/adminApi";
import HomeSectionForm from "../components/HomeSectionForm";
import Pagination from "../components/Pagination";
import Modal from "../components/Modal";

export default function AdminHomeSectionsPage() {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSection, setSelectedSection] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  // NEW: Pagination & Sorting State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sort, setSort] = useState("order_asc");
  const [totalPages, setTotalPages] = useState(1);

  const hasActiveFilters = limit !== 10 || sort !== "order_asc";

  const handleClearFilters = () => {
    setLimit(10);
    setSort("order_asc");
    setPage(1);
  };

  const [reloadKey, reload] = useReducer((count) => count + 1, 0);

  useEffect(() => {
    let active = true; // A slower, older answer must not replace a newer one
    const load = async () => {
      setLoading(true);
      try {
        const response = await getAdminHomeSectionsApi({ page, limit, sort });
        if (!active) return;
        setSections(response.data.sections || response.data);
        setTotalPages(response.data.pages || 1);
      } catch {
        if (active) toast.error("Failed to load sections");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [page, limit, sort, reloadKey]);

  const handleCreateOrUpdate = async (formData) => {
    setSubmitting(true);
    try {
      if (editingSection) {
        await updateHomeSectionApi(editingSection._id, formData);
        toast.success("Section updated!");
      } else {
        await createHomeSectionApi(formData);
        toast.success("Section created!");
      }
      setShowForm(false);
      setEditingSection(null);
      reload();
    } catch (error) {
      toast.error(error.message || "Failed to save section");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (section) => {
    setEditingSection(section);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this section?"))
      return;
    try {
      await deleteHomeSectionApi(id);
      toast.success("Section deleted!");
      reload();
    } catch {
      toast.error("Failed to delete section");
    }
  };

  if (loading)
    return <div className="py-10 text-center">Loading Sections...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">
          Dynamic Homepage Sections
        </h1>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-brand-dark px-4 py-2 text-sm text-white transition hover:bg-brand-primary"
          >
            + Add Section
          </button>
        )}
      </div>

      {showForm && (
        <HomeSectionForm
          key={editingSection?._id || "new"}
          initialData={editingSection}
          onSubmit={handleCreateOrUpdate}
          onCancel={() => {
            setShowForm(false);
            setEditingSection(null);
          }}
          isSubmitting={submitting}
        />
      )}

      {/* NEW: Sorting & Limit Controls */}
      <button type="button" onClick={() => setShowFilters((open) => !open)} className="mb-3 w-full rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 md:hidden">
        {showFilters ? "Hide Search & Filters" : "Search & Filter"}
      </button>
      <div className={`${showFilters ? "flex" : "hidden md:flex"} items-center justify-between rounded-lg border border-brand-secondary bg-white p-4 shadow-sm`}>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-neutral-600">Show:</label>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            className="border rounded px-2 py-1 text-sm outline-none"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-neutral-600">
            Sort by:
          </label>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="border rounded px-2 py-1 text-sm outline-none"
          >
            <option value="order_asc">Display Order (Low-High)</option>
            <option value="order_desc">Display Order (High-Low)</option>
            <option value="status_enabled">Enabled First</option>
            <option value="status_disabled">Disabled First</option>
            <option value="newest">Newest Created</option>
            <option value="oldest">Oldest Created</option>
          </select>
        </div>
        {hasActiveFilters && (
          <button type="button" onClick={handleClearFilters} className="text-sm text-red-600 font-medium hover:text-red-800 hover:bg-red-50 px-3 py-2 rounded-md transition">
            Clear Filters
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-10 text-center">Loading Sections...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sections.map((section) => (
              <div
                key={section._id}
                onClick={() => setSelectedSection(section)}
                className="group relative cursor-pointer rounded-lg border border-brand-secondary bg-white p-5 shadow-sm"
              >
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-lg">{section.title}</h3>
                  <span
                    className={`text-xs font-bold px-2 py-1 rounded ${section.enabled ? "bg-green-100 text-green-800" : "bg-neutral-200 text-neutral-600"}`}
                  >
                    {section.enabled ? "Active" : "Disabled"}
                  </span>
                </div>
                <p className="text-sm text-neutral-500 mb-4">
                  {section.subtitle || "No subtitle"}
                </p>

                <div className="space-y-1 rounded border border-brand-secondary/70 bg-brand-secondary/20 p-3 text-sm">
                  <p>
                    <span className="font-semibold text-neutral-700">
                      Criteria:
                    </span>{" "}
                    {section.criteria.toUpperCase()}
                  </p>
                  {section.criteria === "collection" && (
                    <p>
                      <span className="font-semibold text-neutral-700">
                        Collection:
                      </span>{" "}
                      {section.collectionRef?.name || "N/A"}
                    </p>
                  )}
                  <p>
                    <span className="font-semibold text-neutral-700">
                      Order:
                    </span>{" "}
                    {section.displayOrder}
                  </p>
                </div>

                {/* Hover Actions */}
                <div className="absolute right-2 top-2 flex gap-2 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
                  <button
                    onClick={(e) => { e.stopPropagation(); handleEdit(section); }}
                    className="rounded-md border border-brand-secondary bg-brand-background p-2 text-brand-dark shadow hover:bg-brand-secondary"
                  >
                    Edit
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(section._id); }}
                    className="bg-red-600 text-white p-2 rounded-md shadow hover:bg-red-700"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>

          <Pagination page={page} pages={totalPages} onPageChange={setPage} />
        </>
      )}

      <Modal
        isOpen={!!selectedSection}
        onClose={() => setSelectedSection(null)}
        title="Section Details"
      >
        {selectedSection && (
          <div className="space-y-4 text-sm">
            <div>
              <h2 className="text-2xl font-serif font-bold text-brand-dark">{selectedSection.title}</h2>
              <p className="mt-2 text-neutral-600">{selectedSection.subtitle || "No subtitle provided."}</p>
            </div>
            <div className="space-y-2 rounded border border-brand-secondary bg-brand-secondary/20 p-4">
              <p><strong>Criteria:</strong> {selectedSection.criteria?.toUpperCase()}</p>
              {selectedSection.criteria === "collection" && <p><strong>Collection:</strong> {selectedSection.collectionRef?.name || "N/A"}</p>}
              <p><strong>Display Order:</strong> {selectedSection.displayOrder}</p>
              <p><strong>Status:</strong> {selectedSection.enabled ? "Active" : "Disabled"}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
