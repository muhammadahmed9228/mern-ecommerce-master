import { useState } from "react";
import useDialog from "../../../hooks/useDialog";

const BUTTON = "h-9 w-9 rounded-full bg-brand-background text-lg text-brand-dark transition hover:bg-brand-primary hover:text-white";

// The enlarged product image. Render it only while open.
export default function ImageViewer({ src, productName, onClose }) {
  const [scale, setScale] = useState(1);
  const dialogRef = useDialog(true, onClose);
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${productName}, enlarged image`}
      tabIndex={-1}
      className="fixed inset-0 z-[160] flex items-center justify-center bg-brand-dark/90 p-3 focus:outline-none sm:p-6"
    >
      <button
        type="button"
        data-autofocus
        onClick={onClose}
        aria-label="Close enlarged product image"
        className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-brand-background text-xl text-brand-dark transition hover:bg-brand-primary hover:text-white"
      >
        &times;
      </button>
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 overflow-hidden">
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto">
          <img
            src={src}
            alt={`${productName} enlarged`}
            className="max-h-full max-w-full object-contain transition-transform duration-200"
            style={{ transform: `scale(${scale})` }}
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setScale((current) => Math.max(1, current - 0.25))} aria-label="Zoom out" className={BUTTON}>
            -
          </button>
          <button type="button" onClick={() => setScale((current) => Math.min(3, current + 0.25))} aria-label="Zoom in" className={BUTTON}>
            +
          </button>
          <button
            type="button"
            onClick={() => setScale(1)}
            className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-background underline underline-offset-4"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
