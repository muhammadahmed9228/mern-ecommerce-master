import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { formatPrice } from "../../../utils/formatPrice";
import { bookCourierApi, getAirwayBillApi, getCourierCitiesApi, getOrderApi, syncTrackingApi } from "../api/adminApi";
import { getCollectedAmount, getCourierState, matchCity } from "../courierBooking";
import { downloadFile } from "../downloadFile";

const PRIMARY = "cursor-pointer bg-brand-dark px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY = "cursor-pointer border border-neutral-400 bg-white px-4 py-2 text-sm font-medium text-brand-dark transition-colors hover:border-brand-dark disabled:cursor-not-allowed disabled:opacity-50";

const NOTES = {
  unavailable: "This order can't be booked any more.",
  unpaid: "This order can be booked once the online payment is confirmed.",
  manual: "This order already has a tracking number, entered by hand below. Clear it and save to book a courier here instead.",
  running: "A booking for this order was started a moment ago. Reopen the order in two minutes to see how it went.",
};

function BookingForm({ order, onChange, isUncertain }) {
  const [options, setOptions] = useState(null); // { courier, cities }
  const [error, setError] = useState(null);
  const [city, setCity] = useState("");
  const [isConfirming, setIsConfirming] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [isBooking, setIsBooking] = useState(false);

  useEffect(() => {
    let active = true;
    getCourierCitiesApi()
      .then(({ data }) => {
        if (!active) return;
        setOptions(data);
        setCity(matchCity(data.cities, order.shippingInfo.city));
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [order.shippingInfo.city]);

  const handleBook = async () => {
    setIsBooking(true);
    try {
      const { data, message } = await bookCourierApi(order._id, { city, ...(isUncertain && { retry: true }) });
      toast.success(message);
      onChange(data);
    } catch (failure) {
      toast.error(failure.message || "The courier couldn't be booked", { autoClose: 10000 });
      setIsBooking(false);
      setIsConfirming(false);
      // It may have been booked by someone else, or be waiting for a check
      getOrderApi(order._id).then(({ data }) => onChange(data)).catch(() => {});
    }
  };

  if (error) return <p className="mt-3 text-neutral-700">{error}</p>;
  if (!options) return <p className="mt-3 text-neutral-600">Loading delivery cities...</p>;

  return (
    <div className="mt-3 space-y-4">
      {isUncertain && (
        <div className="border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-amber-950">
          <p>{options.courier} never confirmed the last booking, so it may exist. Look for order {order.orderNumber} in the {options.courier} portal. If it's there, enter its tracking number below instead of booking again.</p>
          <label className="mt-2 flex cursor-pointer items-start gap-2 font-medium">
            <input type="checkbox" checked={isChecked} onChange={(event) => setIsChecked(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-dark" />
            I checked, and it wasn't booked
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 text-xs text-neutral-600">
          Delivery city
          <select value={city} onChange={(event) => setCity(event.target.value)} disabled={isBooking || isConfirming} className="mt-1 block w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 disabled:bg-neutral-100">
            <option value="">Choose a city</option>
            {options.cities.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        {!isConfirming && (
          <button type="button" onClick={() => setIsConfirming(true)} disabled={!city || (isUncertain && !isChecked)} className={PRIMARY}>Book with {options.courier}</button>
        )}
      </div>
      {!city && <p className="text-xs text-neutral-600">The customer entered "{order.shippingInfo.city}", which isn't on {options.courier}'s list.</p>}

      {isConfirming && (
        <div className="border border-brand-secondary bg-brand-background p-4">
          <p className="font-medium text-brand-dark">Book a pickup with {options.courier}?</p>
          <p className="mt-1 text-neutral-700">
            To {order.customerInfo.name} in {city}. {getCollectedAmount(order) > 0
              ? <>The rider collects <strong>{formatPrice(getCollectedAmount(order))}</strong>.</>
              : "Nothing is collected at the door."} The order is marked as shipped and the customer is told.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={handleBook} disabled={isBooking} className={PRIMARY}>{isBooking ? "Booking..." : "Confirm booking"}</button>
            <button type="button" onClick={() => setIsConfirming(false)} disabled={isBooking} className={SECONDARY}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function BookedShipment({ order, onChange }) {
  const [busy, setBusy] = useState(null); // "label" or "sync"

  const handleLabel = async () => {
    setBusy("label");
    try {
      downloadFile(await getAirwayBillApi(order._id), `label-${order.trackingNumber}.pdf`);
    } catch (error) {
      toast.error(error.message || "The label couldn't be downloaded");
    } finally {
      setBusy(null);
    }
  };

  const handleSync = async () => {
    setBusy("sync");
    try {
      const { data, message } = await syncTrackingApi(order._id);
      onChange(data);
      toast.success(message);
    } catch (error) {
      toast.error(error.message || "The tracking couldn't be updated");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-3 space-y-4">
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
        <div><dt className="text-xs text-neutral-600">{order.courierName} tracking number</dt><dd className="break-all font-semibold">{order.trackingNumber}</dd></div>
        <div><dt className="text-xs text-neutral-600">Booked</dt><dd className="font-medium">{new Date(order.courierBookedAt).toLocaleString()}</dd></div>
        <div><dt className="text-xs text-neutral-600">Courier says</dt><dd className="font-medium">{order.courierStatus || "Nothing yet"}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={handleLabel} disabled={busy !== null} className={PRIMARY}>{busy === "label" ? "Downloading..." : "Download label"}</button>
        {!["Delivered", "Cancelled"].includes(order.status) && (
          <button type="button" onClick={handleSync} disabled={busy !== null} className={SECONDARY}>{busy === "sync" ? "Syncing..." : "Sync tracking"}</button>
        )}
      </div>
      {order.status === "Cancelled" && <p className="text-neutral-700">This order was cancelled here. Cancel the shipment in the {order.courierName} portal too.</p>}
    </div>
  );
}

// `onChange` receives the order after each action
export default function CourierPanel({ order, onChange }) {
  const state = getCourierState(order);
  if (state === "unavailable" && order.status === "Cancelled") return null;
  return (
    <section className="rounded border border-neutral-200 bg-white p-4">
      <h4 className="border-b border-neutral-200 pb-2 font-bold">Courier booking</h4>
      {state === "booked" && <BookedShipment order={order} onChange={onChange} />}
      {["bookable", "uncertain"].includes(state) && <BookingForm key={state} order={order} onChange={onChange} isUncertain={state === "uncertain"} />}
      {NOTES[state] && <p className="mt-3 text-neutral-700">{NOTES[state]}</p>}
    </section>
  );
}
