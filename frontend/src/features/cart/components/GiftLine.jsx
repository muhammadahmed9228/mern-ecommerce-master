import useCartSummary from "../hooks/useCartSummary";

// Only a preview: the gift isn't stored in the cart, the server adds it to the order
export default function GiftLine({ className = "" }) {
  const { gift } = useCartSummary();
  if (gift.quantity < 1) return null;
  const { name, color, size, image } = gift.product;

  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <img src={image} alt="" loading="lazy" className="h-20 w-15 shrink-0 bg-brand-secondary/30 object-cover" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-brand-dark">{name}</p>
        <p className="mt-1 text-xs text-neutral-600">{color}, {size}{gift.quantity > 1 && `, quantity ${gift.quantity}`}</p>
      </div>
      <p className="shrink-0 text-sm font-medium text-brand-primary">Free gift</p>
    </div>
  );
}
