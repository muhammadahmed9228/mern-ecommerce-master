import { useId } from "react";
import useDialog from "../../../hooks/useDialog";

export default function Modal({ isOpen, onClose, title, children }) {
  const titleId = useId();
  const dialogRef = useDialog(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4 md:p-6">
      <div className="fixed inset-0 bg-black/60 transition-opacity" onClick={onClose} />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-lg bg-white shadow-xl outline-none animate-fade-in-up sm:max-h-[90vh] sm:rounded-lg"
      >
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-6 sm:py-4">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-serif font-bold text-neutral-900 sm:text-xl">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-neutral-500 transition-colors hover:text-neutral-900"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 overflow-y-auto p-4 custom-scrollbar sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
