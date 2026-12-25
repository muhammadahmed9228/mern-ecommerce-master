import { useEffect, useReducer, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";
import { formatPrice } from "../../../utils/formatPrice";
import { trackPendingPurchase } from "../../../utils/purchaseTracking";
import { verifyPaymentApi } from "../api/paymentsApi";
import { getCheckoutUrl } from "../checkoutUrl";
import { getPaymentView, getPollDelay } from "../paymentStatus";

const MESSAGES = {
  checking: { title: "Checking your payment", text: "This usually takes a few seconds. Please keep this page open." },
  pending: { title: "Waiting for confirmation", text: "Your payment hasn't been confirmed yet. We're checking with the payment provider." },
  paid: { title: "Payment received", text: "Thank you. Your order is confirmed and we'll start preparing it. A confirmation email is on its way." },
  cancelled: { title: "Payment not completed", text: "You left the payment page before paying, so nothing was charged. Your order is held for a short while in case you'd like to try again." },
  failed: { title: "Payment declined", text: "The payment didn't go through. You can try again, with another card or wallet if you like." },
  notStarted: { title: "Your order isn't paid yet", text: "We're holding your items for a short while. Continue to the payment page to complete your order." },
  closed: { title: "This order was cancelled", text: "It wasn't paid in time, so the items are back on sale. You're welcome to place a new order." },
  paidTooLate: { title: "Payment received after cancellation", text: "Your payment arrived after this order had been cancelled. Please contact us and we'll arrange a refund." },
  review: { title: "We're looking into this payment", text: "Something about this payment needs a closer look from our team. Please don't pay again. Contact us with your order number and we'll sort it out." },
  refunded: { title: "Payment refunded", text: "The payment for this order has been refunded. Your bank decides how soon it appears on your statement." },
};

const PRIMARY = "cursor-pointer bg-brand-dark px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY = "cursor-pointer text-sm font-medium text-brand-dark underline underline-offset-4 hover:text-brand-primary disabled:opacity-50";

function StatusMark({ view }) {
  if (["checking", "pending"].includes(view)) {
    return <span className="block h-9 w-9 animate-spin rounded-full border-2 border-brand-secondary border-t-brand-dark motion-reduce:animate-none" aria-hidden="true" />;
  }
  const path = { paid: "m5 12.5 4.5 4.5L19 7.5", refunded: "M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 5 5v1" }[view] || "M12 7v6m0 4h.01";
  const color = view === "paid" ? "border-green-800 text-green-800" : "border-brand-dark text-brand-dark";
  return (
    <span className={`flex h-11 w-11 items-center justify-center rounded-full border ${color}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6"><path d={path} /></svg>
    </span>
  );
}

const toProgress = (state, action) => {
  if (action.type === "restart") return { ...state, round: state.round + 1, checks: 0, error: null };
  return { ...state, checks: state.checks + 1, payment: action.payment ?? state.payment, error: action.error ?? null };
};

// Where customers land after the payment page. Nothing in the address decides
// what is shown: every visit and reload asks the server, which asks the provider.
function PaymentReturn({ orderNumber }) {
  const [searchParams] = useSearchParams();
  const [{ payment, checks, error, round }, dispatch] = useReducer(toProgress, { payment: null, checks: 0, error: null, round: 0 });
  const [isStarting, setIsStarting] = useState(false);

  const view = getPaymentView(payment, { wasCancelled: searchParams.has("cancelled") });
  const isNotFound = error?.statusCode === 404;
  const delay = checks === 0 ? 0 : isNotFound ? null : getPollDelay(view, checks);

  useEffect(() => {
    if (delay === null) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await verifyPaymentApi(orderNumber);
        if (active) dispatch({ type: "checked", payment: data });
      } catch (failure) {
        if (active) dispatch({ type: "checked", error: failure });
      }
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [orderNumber, delay, checks, round]);

  useEffect(() => {
    if (view === "paid") trackPendingPurchase(orderNumber);
  }, [view, orderNumber]);

  const handlePay = async () => {
    setIsStarting(true);
    try {
      window.location.assign(await getCheckoutUrl(orderNumber)); // Leaves this page, so the button stays disabled
    } catch (failure) {
      toast.error(failure.message || "The payment page couldn't be opened. Please try again.");
      setIsStarting(false);
      dispatch({ type: "restart" }); // It may have been paid or cancelled meanwhile
    }
  };

  const hasStopped = delay === null;
  const isWaiting = ["checking", "pending"].includes(view);
  let { title, text } = MESSAGES[view];
  if (isNotFound) [title, text] = ["We couldn't find this order", "Check that you're signed in with the account you ordered with."];
  else if (isWaiting && hasStopped) {
    title = error ? "We couldn't check your payment" : "Still waiting for confirmation";
    text = error
      ? "The payment provider can't be reached right now. If you have paid, your order will be confirmed by itself as soon as it can."
      : "If you have paid, you can close this page: we'll email you as soon as the payment is confirmed. If you haven't, you can still go to the payment page.";
  }
  const canPay = payment?.canRetry && (!isWaiting || hasStopped);

  return (
    <div className="mx-auto max-w-xl px-4 py-14 sm:py-20">
      <SEO title={`Payment | ${storeConfig.name}`} description={`The payment status of your ${storeConfig.name} order.`} noindex />
      <div role="status">
        {hasStopped && isWaiting ? null : <StatusMark view={isNotFound ? "closed" : view} />}
        <h1 className="mt-6 text-4xl font-semibold leading-tight text-brand-dark">{title}</h1>
        <p className="mt-3 leading-relaxed text-neutral-700">{text}</p>
      </div>

      <dl className="mt-8 divide-y divide-brand-secondary border-y border-brand-secondary text-sm">
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
          <dt className="text-neutral-600">Order number</dt>
          <dd className="break-all font-semibold text-brand-dark">{orderNumber}</dd>
        </div>
        {payment && (
          <div className="flex justify-between gap-6 py-3">
            <dt className="text-neutral-600">Total</dt>
            <dd className="font-semibold tabular-nums text-brand-dark">{formatPrice(payment.total)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
        {canPay && (
          <button type="button" onClick={handlePay} disabled={isStarting} className={PRIMARY}>
            {isStarting ? "Opening payment page..." : view === "failed" || view === "cancelled" ? "Try again" : "Pay now"}
          </button>
        )}
        {hasStopped && isWaiting && !isNotFound && (
          <button type="button" onClick={() => dispatch({ type: "restart" })} disabled={isStarting} className={canPay ? SECONDARY : PRIMARY}>Check again</button>
        )}
        {["paid", "closed", "refunded"].includes(view) && <Link to="/products" className={PRIMARY}>Continue shopping</Link>}
        {view === "paid" && <Link to="/track-order" state={{ orderNumber }} className={SECONDARY}>Track this order</Link>}
        {["review", "paidTooLate"].includes(view) && storeConfig.contact.email && (
          <a href={`mailto:${storeConfig.contact.email}?subject=${encodeURIComponent(`Payment for order ${orderNumber}`)}`} className={PRIMARY}>Email us</a>
        )}
        {view !== "checking" && <Link to="/profile" state={{ tab: "orders" }} className={SECONDARY}>Your orders</Link>}
      </div>
    </div>
  );
}

export default function PaymentReturnPage() {
  const { orderNumber } = useParams();
  if (!orderNumber) return <Navigate to="/profile" state={{ tab: "orders" }} replace />;
  return <PaymentReturn key={orderNumber} orderNumber={orderNumber} />;
}
