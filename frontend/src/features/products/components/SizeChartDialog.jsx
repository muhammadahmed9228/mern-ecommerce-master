import useDialog from "../../../hooks/useDialog";

// Render it only while open
export default function SizeChartDialog({ image, onClose }) {
  const dialogRef = useDialog(true, onClose);
  return (
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center overflow-y-auto bg-black/70 p-4"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Size chart"
        tabIndex={-1}
        className="relative max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-auto border border-brand-secondary bg-brand-background p-2 shadow-2xl focus:outline-none"
      >
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          aria-label="Close size chart"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-brand-background text-xl text-brand-dark transition hover:bg-brand-primary hover:text-white"
        >
          &times;
        </button>
        <img src={image.url} alt="Size chart" className="mx-auto h-auto max-h-[calc(100vh-3rem)] w-full object-contain" />
      </div>
    </div>
  );
}
