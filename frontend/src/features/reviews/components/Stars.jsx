const STAR = "m12 2.6 2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95L12 2.6Z";

function Row({ className }) {
  return (
    <span className={`flex w-max ${className}`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} viewBox="0 0 24 24" fill="currentColor" className="h-[1em] w-[1em] shrink-0" aria-hidden="true"><path d={STAR} /></svg>
      ))}
    </span>
  );
}

// Sized by the font size. Shows part of a star for averages such as 4.3
export function Stars({ rating, className = "" }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className={`relative inline-block align-middle ${className}`}>
      <Row className="text-brand-secondary" />
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${(rating / 5) * 100}%` }}><Row className="text-brand-primary" /></span>
    </span>
  );
}

export function StarInput({ value, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-brand-dark">Your rating</legend>
      <div className="mt-2 flex text-3xl">
        {[1, 2, 3, 4, 5].map((star) => (
          <label key={star} className={`cursor-pointer pr-1.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-dark ${star <= value ? "text-brand-primary" : "text-brand-secondary hover:text-brand-primary/60"}`}>
            <input type="radio" name="rating" required value={star} checked={value === star} onChange={() => onChange(star)} className="sr-only" />
            <span className="sr-only">{star} {star === 1 ? "star" : "stars"}</span>
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-[1em] w-[1em]" aria-hidden="true"><path d={STAR} /></svg>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
