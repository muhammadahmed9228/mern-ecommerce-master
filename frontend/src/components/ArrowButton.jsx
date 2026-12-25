const PATHS = { previous: "m15 18-6-6 6-6", next: "m9 18 6-6-6-6" };

export default function ArrowButton({ direction, label, onClick, disabled = false }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="arrow-button">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={PATHS[direction]} />
      </svg>
    </button>
  );
}
