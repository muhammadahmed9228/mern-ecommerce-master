import { useState } from "react";
import { toast } from "react-toastify";
import HotspotEditor from "./HotspotEditor";
import ImageUploader from "./ImageUploader";

const INPUT = "mt-1 w-full border border-neutral-300 px-3 py-2 outline-none focus:border-brand-dark";

// Pins whose product no longer exists at all can't be saved again
const toPins = (hotspots = []) =>
  hotspots
    .filter((hotspot) => hotspot.product)
    .map(({ _id, xPercent, yPercent, product }) => ({ key: _id, xPercent, yPercent, product }));

export default function LookbookForm({ lookbook, onSubmit, onCancel, isSubmitting }) {
  const [title, setTitle] = useState(lookbook?.title || "");
  const [sortOrder, setSortOrder] = useState(lookbook?.sortOrder ?? 0);
  const [isActive, setIsActive] = useState(lookbook?.isActive ?? true);
  const [image, setImage] = useState(lookbook ? { url: lookbook.imageUrl, fileId: lookbook.imageFileId || "" } : null);
  const [pins, setPins] = useState(() => toPins(lookbook?.hotspots));

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!image) return toast.error("Please upload an image.");
    if (pins.some((pin) => !pin.product)) return toast.error("Choose a product for every pin, or remove the pin.");

    onSubmit({
      title: title.trim(),
      sortOrder: Number(sortOrder),
      isActive,
      imageUrl: image.url,
      imageFileId: image.fileId,
      hotspots: pins.map(({ xPercent, yPercent, product }) => ({ productId: product._id, xPercent, yPercent })),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
        <h2 className="text-xl font-semibold">{lookbook ? "Edit lookbook" : "New lookbook"}</h2>
        <button type="button" onClick={onCancel} className="cursor-pointer text-sm text-neutral-600 hover:text-neutral-900">Cancel</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <label className="text-sm font-medium">
          Title
          <input type="text" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className={INPUT} />
        </label>
        <label className="text-sm font-medium">
          Display order
          <input type="number" required step="1" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className={INPUT} />
        </label>
      </div>

      <ImageUploader label={image ? "Replace image" : "Image"} currentImage={image} onUploadSuccess={setImage} />

      {image && <HotspotEditor imageUrl={image.url} pins={pins} onChange={setPins} />}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-4 w-4 accent-brand-dark" />
          Show on the home page
        </label>
        <button type="submit" disabled={isSubmitting} className="cursor-pointer bg-brand-dark px-6 py-2.5 text-sm font-medium text-white transition hover:bg-brand-primary disabled:opacity-50">
          {isSubmitting ? "Saving..." : "Save lookbook"}
        </button>
      </div>
    </form>
  );
}
