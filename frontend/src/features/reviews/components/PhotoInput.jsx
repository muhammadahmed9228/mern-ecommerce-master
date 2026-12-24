import { useState } from "react";

const MAX_PHOTOS = 4;
const MAX_SIZE = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

// `photos` is a list of { file, url }, where url is a local preview
export default function PhotoInput({ photos, onChange }) {
  const [error, setError] = useState("");

  const handleFiles = (event) => {
    const files = [...event.target.files];
    event.target.value = ""; // Lets the same file be picked again after removing it
    const valid = files.filter((file) => TYPES.includes(file.type) && file.size <= MAX_SIZE);
    const added = valid.slice(0, MAX_PHOTOS - photos.length);
    setError(
      valid.length < files.length
        ? "Photos must be JPG, PNG or WEBP, up to 5MB each."
        : added.length < valid.length ? `You can add up to ${MAX_PHOTOS} photos.` : "",
    );
    onChange([...photos, ...added.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const handleRemove = (photo) => {
    URL.revokeObjectURL(photo.url);
    onChange(photos.filter((item) => item !== photo));
  };

  return (
    <div>
      <p className="text-sm font-medium text-brand-dark">Photos <span className="font-normal text-neutral-600">(optional, up to {MAX_PHOTOS})</span></p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {photos.map((photo) => (
          <li key={photo.url} className="relative h-24 w-20">
            <img src={photo.url} alt={photo.file.name} className="h-full w-full object-cover" />
            <button type="button" onClick={() => handleRemove(photo)} aria-label={`Remove ${photo.file.name}`} className="absolute right-0 top-0 flex h-7 w-7 cursor-pointer items-center justify-center bg-brand-dark text-white transition-colors hover:bg-red-800">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </li>
        ))}
        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1.5 border border-dashed border-brand-primary/70 text-xs text-neutral-700 transition-colors hover:border-brand-dark hover:text-brand-dark has-focus-visible:outline-2 has-focus-visible:outline-brand-dark">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4V8Z" /><circle cx="12" cy="13" r="3.2" /></svg>
              Add photo
              <input type="file" multiple accept={TYPES.join(",")} onChange={handleFiles} className="sr-only" />
            </label>
          </li>
        )}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
    </div>
  );
}
