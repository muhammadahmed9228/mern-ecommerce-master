import useCurrency from "../../currency/hooks/useCurrency";
import useCartSummary from "../hooks/useCartSummary";
import ProgressHint from "./ProgressHint";

function Amount({ value }) {
  const { formatPrice } = useCurrency();
  return <span className="font-semibold tabular-nums">{formatPrice(value)}</span>;
}

// How far the cart is from free delivery and the free gift
export default function CartProgress() {
  const { freeShipping, gift } = useCartSummary();
  if (!freeShipping.enabled && !gift.enabled) return null;

  return (
    <div className="space-y-4 border-b border-brand-secondary px-6 py-4">
      {freeShipping.enabled && (
        <ProgressHint label="Progress to free delivery" percent={freeShipping.percent}>
          {freeShipping.unlocked
            ? "You've unlocked Free Delivery!"
            : <>Add <Amount value={freeShipping.remaining} /> more for Free Delivery</>}
        </ProgressHint>
      )}
      {gift.enabled && (
        <ProgressHint label="Progress to your free gift" percent={gift.percent}>
          {gift.unlocked
            ? <>Your free gift is in the cart: {gift.product.name}</>
            : <>Add <Amount value={gift.remaining} /> more for a free {gift.product.name}</>}
        </ProgressHint>
      )}
    </div>
  );
}
