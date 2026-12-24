import { useState } from "react";
import { useSelector } from "react-redux";
import { createStockAlertApi } from "../api/stockAlertsApi";

const FIELD = "mt-1.5 w-full border border-brand-secondary bg-white px-3 py-2.5 text-base font-normal text-brand-text outline-none transition-colors focus:border-brand-dark";

// Shown for one size at a time: give it `key={sku}` so it starts over with the size
export default function StockAlertForm({ productId, sku, label }) {
  const user = useSelector((state) => state.auth.user);
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState("idle"); // idle, sending or done
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus("sending");
    setError("");
    try {
      await createStockAlertApi({ productId, variantKey: sku, email, phone });
      setStatus("done");
    } catch (failure) {
      setError(failure.statusCode ? failure.message : "We couldn't save your request. Check your connection and try again.");
      setStatus("idle");
    }
  };

  if (status === "done") {
    return (
      <div role="status" className="border-y border-brand-secondary py-5">
        <p className="font-medium text-brand-dark">You're on the list</p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">We'll email {email} as soon as {label} is back in stock.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 border-y border-brand-secondary py-5">
      <div>
        <h3 className="text-lg font-medium text-brand-dark">Sold out in {label}</h3>
        <p className="mt-1 text-sm text-neutral-600">Leave your email and we'll write to you once, when it's back.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-brand-dark">
          Email
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={FIELD} />
        </label>
        <label className="text-sm font-medium text-brand-dark">
          Phone <span className="font-normal text-neutral-600">(optional)</span>
          <input type="tel" maxLength={25} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={FIELD} />
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={status === "sending"} className="w-full cursor-pointer bg-brand-dark py-3 font-medium text-white transition-colors hover:bg-brand-primary disabled:cursor-wait disabled:opacity-60">
        {status === "sending" ? "Sending..." : "Notify Me When Available"}
      </button>
    </form>
  );
}
