export default function ProgressHint({ label, percent, children }) {
  return (
    <div>
      <p className="text-sm text-brand-dark" aria-live="polite">{children}</p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-1 overflow-hidden bg-brand-secondary/60"
      >
        <div
          className="h-full origin-left bg-brand-primary transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
    </div>
  );
}
