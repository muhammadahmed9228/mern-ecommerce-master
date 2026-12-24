import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import SEO from "../../../components/SEO";
import { pageSeo } from "../../../config/seo";
import { storeConfig } from "../../../config/storeConfig";
import { trackOrderApi } from "../api/trackingApi";
import OrderTimeline from "../components/OrderTimeline";

const HEADLINES = {
  Pending: "We've received your order",
  Confirmed: "Your order is confirmed",
  Dispatched: "Your order is on its way",
  "Out for Delivery": "Your order is out for delivery",
  Delivered: "Your order was delivered",
  Cancelled: "This order was cancelled",
};

const FIELD = "mt-2 w-full border border-brand-secondary bg-white px-4 py-3 text-base font-normal text-brand-text outline-none transition-colors placeholder:text-neutral-400 focus:border-brand-dark";

function CopyButton({ value }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Tracking number copied");
    } catch {
      toast.error("Couldn't copy. Please select the number instead.");
    }
  };
  return (
    <button type="button" onClick={handleCopy} className="cursor-pointer text-sm text-brand-dark underline underline-offset-4 hover:text-brand-primary">
      Copy
    </button>
  );
}

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="mt-1 break-all font-medium text-brand-dark">{children}</dd>
    </div>
  );
}

function OrderResult({ order }) {
  const headingRef = useRef(null);

  // Moves keyboard and screen reader users to the result
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="mt-12 border-t border-brand-secondary pt-10">
      <h2 ref={headingRef} tabIndex={-1} className="text-3xl font-medium text-brand-dark outline-none">{HEADLINES[order.status]}</h2>
      <p className="mt-2 break-all text-sm tabular-nums text-neutral-600">{order.orderNumber}</p>

      <div className="my-10"><OrderTimeline order={order} /></div>

      <dl className="grid gap-6 border-y border-brand-secondary py-6 sm:grid-cols-3">
        <Detail label="Order date">
          {new Date(order.placedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
        </Detail>
        {order.courier && <Detail label="Courier">{order.courier}</Detail>}
        {order.trackingNumber && (
          <Detail label="Tracking number">
            <span className="mr-3 tabular-nums">{order.trackingNumber}</span>
            <CopyButton value={order.trackingNumber} />
          </Detail>
        )}
      </dl>

      <h3 className="mt-8 text-xl font-medium text-brand-dark">{order.itemCount} {order.itemCount === 1 ? "item" : "items"}</h3>
      <ul className="mt-2 divide-y divide-brand-secondary/60">
        {order.items.map((item, index) => (
          <li key={index} className="flex items-center gap-4 py-4">
            <img src={item.image} alt="" loading="lazy" className="h-20 w-15 shrink-0 bg-brand-secondary/30 object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-brand-dark">{item.name}</p>
              <p className="mt-0.5 text-sm text-neutral-600">{item.color}, {item.size === "CUSTOM" ? "custom size" : item.size}</p>
            </div>
            <p className="shrink-0 text-sm tabular-nums text-neutral-600">Qty {item.quantity}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function TrackOrderPage() {
  const location = useLocation();
  const [orderNumber, setOrderNumber] = useState(location.state?.orderNumber || "");
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null); // { message, isNotFound }
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    setOrder(null);
    try {
      setOrder((await trackOrderApi(orderNumber, emailOrPhone)).data);
    } catch (failure) {
      setError({
        message: failure.statusCode ? failure.message : "We couldn't reach the store. Check your connection and try again",
        isNotFound: failure.statusCode === 404,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto min-h-[60vh] max-w-4xl py-5 md:py-8">
      <SEO {...pageSeo.trackOrder} canonicalPath="/track-order" />
      <h1 className="text-4xl font-medium text-brand-dark">Track your order</h1>
      <p className="mt-3 max-w-xl leading-relaxed text-neutral-600">
        Your order number is in your confirmation email. No account needed.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 grid gap-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="text-sm font-medium text-brand-dark">
          Order number
          <input type="text" required maxLength={60} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} className={FIELD} />
        </label>
        <label className="text-sm font-medium text-brand-dark">
          Email or phone number
          <input type="text" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} value={emailOrPhone} onChange={(event) => setEmailOrPhone(event.target.value)} className={FIELD} />
        </label>
        <button type="submit" disabled={isLoading} className="cursor-pointer border border-brand-dark bg-brand-dark px-8 py-3 font-medium text-white transition-colors hover:border-brand-primary hover:bg-brand-primary disabled:cursor-wait disabled:opacity-60">
          {isLoading ? "Searching..." : "Track order"}
        </button>
      </form>

      <div role="alert">
        {error && (
          <p className="mt-6 border-l-2 border-red-800 pl-4 text-sm leading-relaxed text-red-900">
            {error.message}.
            {error.isNotFound && (
              <>
                {" "}Use the same email or phone you entered at checkout, or write to{" "}
                <a href={`mailto:${storeConfig.contact.email}`} className="underline underline-offset-4">{storeConfig.contact.email}</a>.
              </>
            )}
          </p>
        )}
      </div>

      {order && <OrderResult order={order} />}
    </div>
  );
}
