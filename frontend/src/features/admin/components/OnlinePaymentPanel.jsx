import { useState } from "react";
import { toast } from "react-toastify";
import { verifyPaymentApi } from "../../payments/api/paymentsApi";
import { getStatusLabel } from "../../payments/paymentStatus";
import { getOrderApi } from "../api/adminApi";

// `onChange` receives the order as it is after asking the payment provider
export default function OnlinePaymentPanel({ order, onChange }) {
  const [isChecking, setIsChecking] = useState(false);

  const handleCheck = async () => {
    setIsChecking(true);
    try {
      const { data } = await verifyPaymentApi(order.orderNumber);
      onChange((await getOrderApi(order._id)).data);
      toast.success(`Payment status: ${getStatusLabel({ ...order, paymentStatus: data.paymentStatus }).toLowerCase()}`);
    } catch (error) {
      toast.error(error.message || "The payment couldn't be checked");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-2">
        <h4 className="font-bold">Online payment</h4>
        {/* Also once paid or cancelled: refunds, disputes and late payments can still follow */}
        {order.paymentStatus !== "refunded" && (
          <button type="button" onClick={handleCheck} disabled={isChecking} className="cursor-pointer text-sm font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary disabled:opacity-50">
            {isChecking ? "Checking..." : "Check payment"}
          </button>
        )}
      </div>
      {order.paymentAlert && <p className="mt-3 border-l-2 border-red-700 bg-red-50 px-3 py-2 text-red-900">{order.paymentAlert}</p>}
      <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div><dt className="text-xs text-neutral-600">Status</dt><dd className="font-medium">{getStatusLabel(order)}</dd></div>
        {order.paidAt && <div><dt className="text-xs text-neutral-600">Paid</dt><dd className="font-medium">{new Date(order.paidAt).toLocaleString()}</dd></div>}
        {order.paymentReference && (
          <div className="sm:col-span-2"><dt className="text-xs text-neutral-600">Reference ({order.paymentProvider})</dt><dd className="break-all font-medium">{order.paymentReference}</dd></div>
        )}
      </dl>
      {!["paid", "refunded"].includes(order.paymentStatus) && order.status !== "Cancelled" && (
        <p className="mt-3 text-xs text-neutral-600">Don't send this order yet. It is confirmed by itself once the payment arrives, or cancelled if it isn't paid in time.</p>
      )}
    </section>
  );
}
