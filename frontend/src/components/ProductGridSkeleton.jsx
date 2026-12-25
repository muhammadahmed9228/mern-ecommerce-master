// Takes up the same space as the cards it stands in for
export default function ProductGridSkeleton({ count = 8, label }) {
  return (
    <div className="product-grid" role={label ? "status" : undefined} aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="product-card">
          <div className="product-card__media skeleton" />
          <div className="product-card__info">
            <div className="skeleton h-4 w-3/4" />
            <div className="skeleton mt-2 h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
