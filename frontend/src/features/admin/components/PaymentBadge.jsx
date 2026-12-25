import { formatPrice } from "../../../utils/formatPrice";
import { getStatusLabel } from "../../payments/paymentStatus";
import { getBankDiscount } from "../orderDetails";

const BADGE = "inline-flex items-center rounded border px-1.5 py-0.5 font-medium";

export default function PaymentBadge({ order }) {
  if (order.paymentMethod === "ONLINE") {
    const color = order.paymentAlert
      ? "border-red-300 bg-red-50 text-red-800"
      : order.paymentStatus === "paid" ? "border-green-200 bg-green-50 text-green-800" : "border-amber-300 bg-amber-50 text-amber-900";
    return <span className={`${BADGE} ${color}`}>Online: {order.paymentAlert ? "check payment" : getStatusLabel(order).toLowerCase()}</span>;
  }
  if (order.paymentMethod === "BANK_TRANSFER") {
    return (
      <span className={`${BADGE} border-blue-200 bg-blue-50 text-blue-700`}>
        Bank{getBankDiscount(order) > 0 && ` (-${formatPrice(getBankDiscount(order))})`}
      </span>
    );
  }
  return <span className={`${BADGE} border-transparent bg-neutral-100 text-neutral-600`}>COD</span>;
}
