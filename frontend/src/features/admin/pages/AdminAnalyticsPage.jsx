import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatPrice } from "../../../utils/formatPrice";
import { getAnalyticsApi } from "../api/adminApi";
import DailySalesChart from "../components/DailySalesChart";
import FeatureGate from "../components/FeatureGate";
import { formatOrders, formatShortDay, getChange } from "../salesChart";

const RANGES = { "7d": "7 days", "30d": "30 days", "90d": "90 days" };
const PANEL = "rounded-lg border border-brand-secondary bg-white";
const HEAD = "border-b border-neutral-200 py-2.5 pr-4 text-left font-medium text-neutral-600 last:pr-0";
const CELL = "py-3 pr-4 align-middle last:pr-0";
const NUMBER = "text-right tabular-nums whitespace-nowrap";

function Figure({ label, value, previous, format, period }) {
  const change = getChange(value, previous);
  return (
    <div className="p-5">
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-brand-dark lg:text-3xl">{format(value)}</dd>
      <dd className="mt-1.5 text-sm text-neutral-600">
        {change === null
          ? `None in the ${period} before`
          : change === 0
            ? `Same as the ${period} before`
            : (
              <>
                <span className={`font-medium ${change > 0 ? "text-green-800" : "text-red-800"}`}>{change > 0 ? "Up" : "Down"} {Math.abs(change)}%</span>
                {" "}from {format(previous)}
              </>
            )}
      </dd>
    </div>
  );
}

function Panel({ title, note, children }) {
  return (
    <section className={`${PANEL} min-w-0 p-5 sm:p-6`}>
      <h2 className="text-xl font-bold text-brand-dark">{title}</h2>
      {note && <p className="mt-1 text-sm text-neutral-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Empty = ({ children }) => <p className="py-4 text-sm text-neutral-600">{children}</p>;

function Thumbnail({ src }) {
  return src
    ? <img src={src} alt="" loading="lazy" className="h-14 w-11 shrink-0 bg-brand-secondary/30 object-cover" />
    : <span className="h-14 w-11 shrink-0 bg-brand-secondary/30" />;
}

function Sales({ days }) {
  if (!days.some(({ orders }) => orders > 0)) return <Empty>No orders in this period.</Empty>;
  return (
    <>
      <DailySalesChart days={days} />
      <details className="mt-4 text-sm">
        <summary className="w-fit cursor-pointer text-neutral-700 underline underline-offset-4 hover:text-brand-primary">Show as a table</summary>
        <div className="mt-3 max-h-80 overflow-y-auto border-t border-neutral-200">
          <table className="w-full">
            <thead className="sticky top-0 bg-white">
              <tr><th className={HEAD}>Day</th><th className={`${HEAD} text-right`}>Orders</th><th className={`${HEAD} text-right`}>Revenue</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {[...days].reverse().map(({ date, orders, revenue }) => (
                <tr key={date}>
                  <td className={CELL}>{formatShortDay(date)}</td>
                  <td className={`${CELL} ${NUMBER}`}>{orders}</td>
                  <td className={`${CELL} ${NUMBER}`}>{formatPrice(revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function TopProducts({ products }) {
  if (!products.length) return <Empty>Nothing was sold in this period.</Empty>;
  return (
    <table className="w-full text-sm">
      <thead><tr><th className={HEAD}>Product</th><th className={`${HEAD} text-right`}>Sold</th><th className={`${HEAD} text-right`}>Revenue</th></tr></thead>
      <tbody className="divide-y divide-neutral-100">
        {products.map(({ productId, name, image, quantity, revenue }) => (
          <tr key={productId}>
            <td className={CELL}>
              <Link to={`/admin/products/${productId}/edit`} className="flex items-center gap-3 font-medium text-brand-dark hover:text-brand-primary">
                <Thumbnail src={image} />
                <span className="line-clamp-2">{name}</span>
              </Link>
            </td>
            <td className={`${CELL} ${NUMBER}`}>{quantity}</td>
            <td className={`${CELL} ${NUMBER}`}>{formatPrice(revenue)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CouponUsage({ coupons }) {
  if (!coupons.length) return <Empty>No coupons were used in this period.</Empty>;
  return (
    <table className="w-full text-sm">
      <thead><tr><th className={HEAD}>Code</th><th className={`${HEAD} text-right`}>Orders</th><th className={`${HEAD} text-right`}>Discount</th><th className={`${HEAD} text-right`}>Revenue</th></tr></thead>
      <tbody className="divide-y divide-neutral-100">
        {coupons.map(({ code, orders, totalDiscount, revenue }) => (
          <tr key={code}>
            <td className={`${CELL} break-all font-medium text-brand-dark`}>{code}</td>
            <td className={`${CELL} ${NUMBER}`}>{orders}</td>
            <td className={`${CELL} ${NUMBER}`}>{formatPrice(totalDiscount)}</td>
            <td className={`${CELL} ${NUMBER}`}>{formatPrice(revenue)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LowStock({ variants }) {
  if (!variants.length) return <Empty>Everything has more than 5 in stock.</Empty>;
  return (
    <ul className="max-h-[28rem] divide-y divide-neutral-100 overflow-y-auto">
      {variants.map(({ productId, name, thumbnail, color, size, sku, stock }) => (
        <li key={`${productId}-${sku}`}>
          <Link to={`/admin/products/${productId}/edit`} className="group flex items-center gap-3 py-3 text-sm">
            <Thumbnail src={thumbnail} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-brand-dark group-hover:text-brand-primary">{name}</span>
              <span className="block truncate text-neutral-600">{color}, {size}</span>
              <span className="block truncate text-xs text-neutral-600">{sku}</span>
            </span>
            <span className={`shrink-0 pr-2 font-medium tabular-nums ${stock > 0 ? "text-brand-dark" : "text-red-800"}`}>{stock > 0 ? `${stock} left` : "Sold out"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Analytics() {
  const [request, setRequest] = useState({ range: "30d" }); // A new object loads again
  const [result, setResult] = useState({ request: null, data: null, failed: false });
  const isLoading = result.request !== request;
  const { data } = result;

  useEffect(() => {
    let active = true;
    getAnalyticsApi(request.range)
      .then((response) => {
        if (active) setResult({ request, data: response.data, failed: false });
      })
      .catch(() => {
        if (active) setResult((current) => ({ request, data: current.data, failed: true }));
      });
    return () => {
      active = false;
    };
  }, [request]);

  const period = data && RANGES[data.range];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">Analytics</h1>
        <div role="group" aria-label="Period" className="flex border border-brand-secondary bg-white">
          {Object.entries(RANGES).map(([range, label]) => (
            <button
              key={range}
              type="button"
              aria-pressed={request.range === range}
              onClick={() => setRequest({ range })}
              className={`cursor-pointer px-4 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${request.range === range ? "bg-brand-dark font-medium text-white" : "text-neutral-700 hover:bg-brand-secondary/30"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {result.failed && !isLoading && (
        <p role="alert" className="text-sm text-red-800">
          {data ? "The new figures couldn't be loaded, so these are the previous ones." : "The figures couldn't be loaded."}{" "}
          <button type="button" onClick={() => setRequest({ ...request })} className="cursor-pointer underline underline-offset-4">Try again</button>
        </p>
      )}
      {!data && isLoading && <p className="py-10 text-center">Loading analytics...</p>}

      {data && (
        <div className={`space-y-6 transition-opacity ${isLoading ? "opacity-50" : ""}`} aria-busy={isLoading}>
          <dl className={`${PANEL} grid divide-y divide-neutral-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
            <Figure label="Revenue" value={data.totalRevenue} previous={data.previousPeriod.totalRevenue} format={formatPrice} period={period} />
            <Figure label="Orders" value={data.orderCount} previous={data.previousPeriod.orderCount} format={(count) => count.toLocaleString("en-US")} period={period} />
            <Figure label="Average order" value={data.averageOrderValue} previous={data.previousPeriod.averageOrderValue} format={(value) => formatPrice(Math.round(value))} period={period} />
          </dl>

          <Panel title="Daily sales" note={`${formatOrders(data.orderCount)} placed in the last ${period}, including unpaid ones and leaving out cancelled ones.`}>
            <Sales days={data.dailySales} />
          </Panel>

          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="grid min-w-0 gap-6">
              <Panel title="Top products" note="Before coupons and bundle savings"><TopProducts products={data.topProducts} /></Panel>
              <Panel title="Coupons"><CouponUsage coupons={data.couponUsage} /></Panel>
            </div>
            <Panel
              title={data.lowStockCount > 0 ? `Low stock (${data.lowStockCount})` : "Low stock"}
              note={data.lowStockCount > data.lowStockVariants.length ? `Sizes with 5 or fewer left. Showing the lowest ${data.lowStockVariants.length}.` : "Sizes with 5 or fewer left"}
            >
              <LowStock variants={data.lowStockVariants} />
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminAnalyticsPage() {
  return (
    <FeatureGate feature="advancedAnalytics" name="Analytics">
      <Analytics />
    </FeatureGate>
  );
}
