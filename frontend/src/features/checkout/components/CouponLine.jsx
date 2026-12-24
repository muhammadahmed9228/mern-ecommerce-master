import { useDispatch } from "react-redux";
import { removeCoupon } from "../../cart/cartSlice";
import useCurrency from "../../currency/hooks/useCurrency";
import { getCouponDiscount } from "../checkoutTotals";

// The coupon's row in an order summary. A coupon the cart no longer qualifies
// for stays, and says what it needs.
export default function CouponLine({ coupon, cartAmount }) {
  const dispatch = useDispatch();
  const { formatPrice } = useCurrency();
  const { applies, discount, missing, excess } = getCouponDiscount(coupon, cartAmount);

  return (
    <div>
      <div className={`flex justify-between font-medium ${applies ? "text-green-700" : "text-neutral-600"}`}>
        <div className="flex items-center gap-2">
          <span>Discount ({coupon.code})</span>
          <button type="button" onClick={() => dispatch(removeCoupon())} aria-label={`Remove coupon ${coupon.code}`} className="cursor-pointer text-xs text-red-700 hover:underline">
            Remove
          </button>
        </div>
        {applies && <span>-{formatPrice(discount)}</span>}
      </div>
      {!applies && (
        <p role="status" className="mt-1 text-sm text-neutral-600">
          {missing > 0
            ? `Add ${formatPrice(missing)} more to use this coupon.`
            : `Your cart is ${formatPrice(excess)} over this coupon's limit.`}
        </p>
      )}
    </div>
  );
}
