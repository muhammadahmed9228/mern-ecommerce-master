import { toMeasurementList } from "../../cart/measurements";
import { getBankDiscount, getStockWarning } from "../orderDetails";
import { useState, useEffect } from "react";
import { toast } from "react-toastify";
import {
  getAdminOrdersApi,
  updateOrderStatusApi,
  getAdminCollectionsApi,
  deleteOrderApi,
  exportOrdersApi,
  updateOrderFulfillmentApi,
} from "../api/adminApi";
import { formatPrice } from "../../../utils/formatPrice";
import useFeature from "../../settings/hooks/useFeature";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import ActionIcon from "../components/ActionIcon";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [fulfillmentSaving, setFulfillmentSaving] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const exportEnabled = useFeature("courierExport");
  const [exporting, setExporting] = useState(false);

  // NEW: Pagination & Sorting State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sort, setSort] = useState("newest");
  const [status, setStatus] = useState("");
  const [totalPages, setTotalPages] = useState(1);
const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState(""); // For debouncing the input
  const [dateRange, setDateRange] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusCounts, setStatusCounts] = useState({}); // Stores the fetched counts
  // Added these new states right under your existing filter states:
  const [collection, setCollection] = useState(""); // Stores selected collection ID
  const [collectionsList, setCollectionsList] = useState([]); // Stores fetched collections for the dropdown
  const [collectionCounts, setCollectionCounts] = useState({}); // Stores the fetched counts

// Added a new useEffect to load Collections on mount (so we can display their names):
  useEffect(() => {
    getAdminCollectionsApi({ limit: 100 })
      .then(res => setCollectionsList(res.data.collections || res.data))
      .catch(console.error);
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [page, limit, sort, status, search, collection, dateRange, dateFrom, dateTo]);

  // Shared by the list and the export, so the file holds the orders on screen
  const getFilterParams = () => ({
    ...(status && { status }),
    ...(search && { search }),
    ...(dateRange && { dateRange }),
    ...(dateRange === "custom" && dateFrom && { dateFrom }),
    ...(dateRange === "custom" && dateTo && { dateTo }),
  });

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const response = await getAdminOrdersApi({ page, limit, sort, ...getFilterParams() });
      setOrders(response.data.orders || response.data);
      setTotalPages(response.data.pages || 1);
      if (response.data.statusCounts) setStatusCounts(response.data.statusCounts); // Save counts
    } catch (error) {
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const csv = await exportOrdersApi(getFilterParams());
      // Browsers drop the byte order mark Excel needs to read names correctly
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv.replace(/^\uFEFF/, "")], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `orders-${status ? `${status.toLowerCase().replaceAll(" ", "-")}-` : ""}${new Date().toLocaleDateString("en-CA")}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message || "Failed to export orders");
    } finally {
      setExporting(false);
    }
  };

  // Handle Search Submission
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const hasActiveFilters = search !== "" || searchInput !== "" || limit !== 10 || sort !== "newest" || status !== "" || collection !== "" || dateRange !== "" || dateFrom !== "" || dateTo !== "";

  const handleClearFilters = () => {
    setSearch("");
    setSearchInput("");
    setLimit(10);
    setSort("newest");
    setStatus("");
    setCollection("");
    setDateRange("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const handleStatusChange = async (orderId, newStatus, currentStatus) => {
    if (["Delivered", "Cancelled"].includes(currentStatus) && newStatus !== currentStatus) {
      toast.error(`Cannot change a ${currentStatus.toLowerCase()} order status`);
      return;
    }

    try {
      const { data } = await updateOrderStatusApi(orderId, newStatus);
      toast.success("Order status updated!");
      const stockWarning = getStockWarning(data);
      if (stockWarning) toast.warn(stockWarning, { autoClose: false });
      fetchOrders(); // Refresh to reflect changes
    } catch (error) {
      toast.error(error.message || "Failed to update status");
    }
  };

  // 2. Add this function inside your component
  const handleDelete = async (id) => {
    if (
      !window.confirm(
        "Delete this cancelled order for good? Its record can't be brought back.",
      )
    )
      return;
    try {
      await deleteOrderApi(id);
      toast.success("Order deleted successfully");
      fetchOrders(); // Refresh the list
    } catch (error) {
      toast.error(error.message || "Failed to delete order");
    }
  };

  const updateFulfillmentField = (field, value) => {
    setSelectedOrder((current) => current ? {
      ...current,
      fulfillment: { ...(current.fulfillment || {}), [field]: value }
    } : current);
  };

  const handleFulfillmentSave = async () => {
    if (!selectedOrder) return;
    setFulfillmentSaving(true);
    try {
      const fulfillment = selectedOrder.fulfillment || {};
      const response = await updateOrderFulfillmentApi(selectedOrder._id, fulfillment);
      setSelectedOrder(response.data);
      setOrders((current) => current.map((order) => order._id === response.data._id ? response.data : order));
      toast.success("Fulfillment details updated");
    } catch (error) {
      toast.error(error.message || "Failed to update fulfillment details");
    } finally {
      setFulfillmentSaving(false);
    }
  };

  if (loading)
    return <div className="py-10 text-center">Loading orders...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-serif font-bold">Manage Orders</h1>
        {exportEnabled && (
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || orders.length === 0}
            title="Downloads the orders that match the filters below"
            className="inline-flex cursor-pointer items-center gap-2 bg-brand-dark px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-brand-dark"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M4 19h16" /></svg>
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
        )}
      </div>

      {/* NEW: Quick Filter Pills with Counts */}
      {Object.keys(statusCounts).length > 0 && (
        <div className="flex flex-wrap gap-2 pb-2">
          {["Total", "Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"].map((stat) => (
            <button
              key={stat}
              onClick={() => { setStatus(stat === "Total" ? "" : stat); setPage(1); }}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                (stat === "Total" && status === "") || status === stat
                  ? "bg-neutral-900 text-white shadow-md"
                  : "bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-100"
              }`}
            >
              {stat} <span className="ml-1 opacity-75">({statusCounts[stat] || 0})</span>
            </button>
          ))}
        </div>
      )}
      
      {/* NEW: Search & Sorting Controls */}
      <button type="button" onClick={() => setShowFilters((open) => !open)} className="mb-3 w-full rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-700 md:hidden">
        {showFilters ? "Hide Search & Filters" : "Search & Filter"}
      </button>
      <div className={`${showFilters ? "flex" : "hidden md:flex"} flex-col lg:flex-row justify-between items-start lg:items-center bg-white p-4 rounded-lg shadow-sm border border-neutral-200 gap-4`}>
        
        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex w-full lg:w-auto flex-1 max-w-md">
          <input 
            type="text" 
            placeholder="Search Order ID, Name, or Phone..." 
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-neutral-300 rounded-l-md focus:outline-none focus:border-neutral-500"
          />
          <button type="submit" className="bg-neutral-900 text-white px-3 py-1.5 rounded-r-md text-sm hover:bg-neutral-800 transition">
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-neutral-600">Show:</label>
            <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} className="border rounded px-2 py-1 text-sm outline-none">
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm font-medium text-neutral-600" htmlFor="order-date-filter">Date Filter:</label>
            <select
              id="order-date-filter"
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value);
                setPage(1);
              }}
              className="border rounded px-2 py-1 text-sm outline-none"
            >
              <option value="">All Time</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="this_year">This Year</option>
              <option value="custom">Custom</option>
            </select>
            {dateRange === "custom" && (
              <>
                <input
                  type="date"
                  aria-label="Orders from date"
                  value={dateFrom}
                  onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                  className="border rounded px-2 py-1 text-sm outline-none"
                />
                <input
                  type="date"
                  aria-label="Orders to date"
                  value={dateTo}
                  onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                  className="border rounded px-2 py-1 text-sm outline-none"
                />
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-neutral-600">Sort by:</label>
            <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="border rounded px-2 py-1 text-sm outline-none">
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount_high">Highest Amount</option>
              <option value="amount_low">Lowest Amount</option>
            </select>
          </div>
          {hasActiveFilters && (
            <button type="button" onClick={handleClearFilters} className="text-sm text-red-600 font-medium hover:text-red-800 hover:bg-red-50 px-3 py-2 rounded-md transition">
              Clear Filters
            </button>
          )}
        </div>
      </div>

  

      {loading ? (
        <div className="py-10 text-center">Loading orders...</div>
      ) : (
        <>
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  <th className="px-6 py-3 font-medium text-neutral-500">
                    Order No.
                  </th>
                  <th className="px-6 py-3 font-medium text-neutral-500">
                    Customer
                  </th>
                  <th className="px-6 py-3 font-medium text-neutral-500">
                    Total
                  </th>
                  <th className="px-6 py-3 font-medium text-neutral-500">
                    Date
                  </th>
                  <th className="px-6 py-3 font-medium text-neutral-500">
                    Status
                  </th>
                  <th className="px-6 py-3 font-medium text-neutral-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {orders.map((order) => (
                  <tr key={order._id} onClick={() => setSelectedOrder(order)} className="cursor-pointer hover:bg-neutral-50">
                    <td className="px-6 py-4 font-medium">
                      {order.orderNumber}
                      <button onClick={(e) => { e.stopPropagation(); setSelectedOrder(order); }}
                        className="block text-xs text-indigo-600 hover:underline mt-1"
                      >
                        <ActionIcon type="view" label="View Details" />
                      </button>
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <p>{order.customerInfo.name}</p>
                      <p className="text-xs text-neutral-500">
                        {order.customerInfo.email}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-neutral-900">
                        {formatPrice(order.pricing?.total)}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1 text-[11px]">
                        {order.paymentMethod === "BANK_TRANSFER" ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium border border-blue-200">
                            Bank{getBankDiscount(order) > 0 && ` (-${formatPrice(getBankDiscount(order))})`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-medium">
                            COD
                          </span>
                        )}
                        {order.coupon?.code && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
                            Coupon: {order.coupon.code}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-neutral-500">
                      {new Date(order.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={order.status}
                        disabled={order.status === "Delivered" || order.status === "Cancelled"}
                        onChange={(e) =>
                          handleStatusChange(order._id, e.target.value, order.status)
                        }
                        className="border border-neutral-300 rounded px-2 py-1 text-sm bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Processing">Processing</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Out for Delivery">Out for Delivery</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      {order.status === "Cancelled" && <button onClick={() => handleDelete(order._id)} className="text-red-600 hover:underline text-xs text-left">
                        <ActionIcon type="delete" label="Delete Order" />
                      </button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination page={page} pages={totalPages} onPageChange={setPage} />
        </>
      )}

      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Order Details: ${selectedOrder?.orderNumber}`}
      >
        {selectedOrder && (
          <div className="space-y-6 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-neutral-50 p-4 rounded border border-neutral-200">
                <h4 className="font-bold border-b pb-2 mb-3">Customer Info</h4>
                <p>
                  <span className="font-medium">Name:</span>{" "}
                  {selectedOrder.customerInfo.name}
                </p>
                <p>
                  <span className="font-medium">Email:</span>{" "}
                  {selectedOrder.customerInfo.email}
                </p>
                <p>
                  <span className="font-medium">Phone:</span>{" "}
                  {selectedOrder.customerInfo.phone}
                </p>
              </div>
              <div className="bg-neutral-50 p-4 rounded border border-neutral-200">
                <h4 className="font-bold border-b pb-2 mb-3">Shipping Info</h4>
                <p>{selectedOrder.shippingInfo.address}</p>
                <p>
                  {selectedOrder.shippingInfo.city}
                  {selectedOrder.shippingInfo.postalCode ? `, ${selectedOrder.shippingInfo.postalCode}` : ""}
                </p>
                <p className="mt-2 text-neutral-600">
                  Method: {selectedOrder.shippingMethod?.name || "Standard Delivery"}
                  {selectedOrder.pricing?.shippingCost != null && ` — ${formatPrice(selectedOrder.pricing.shippingCost)}`}
                </p>
                {selectedOrder.shippingMethod?.minDays != null && (
                  <p className="text-xs text-neutral-500">
                    Estimate: {selectedOrder.shippingMethod.minDays}–{selectedOrder.shippingMethod.maxDays} business days
                  </p>
                )}
                {selectedOrder.shippingInfo.notes && (
                  <p className="mt-2 text-neutral-500 italic">
                    Note: {selectedOrder.shippingInfo.notes}
                  </p>
                )}
              </div>
              <div className="bg-neutral-50 p-4 rounded border border-neutral-200">
                <h4 className="font-bold border-b pb-2 mb-3">Billing Info</h4>
                {selectedOrder.billingInfo?.address ? (
                  <>
                    <p>{selectedOrder.billingInfo.address}</p>
                    <p>
                      {selectedOrder.billingInfo.city}
                      {selectedOrder.billingInfo.postalCode ? `, ${selectedOrder.billingInfo.postalCode}` : ""}
                    </p>
                    {selectedOrder.billingInfo.phone && <p>Phone: {selectedOrder.billingInfo.phone}</p>}
                  </>
                ) : (
                  <p className="text-neutral-500">Same as shipping address / not recorded on this order.</p>
                )}
              </div>
            </div>

            <p className="text-xs text-neutral-500">
              Terms & Conditions: {selectedOrder.termsAccepted ? "Accepted" : "Not recorded on this order"}
              {selectedOrder.termsAcceptedAt && ` on ${new Date(selectedOrder.termsAcceptedAt).toLocaleString()}`}
              {selectedOrder.inventoryRestoredAt && ` · Inventory restored on ${new Date(selectedOrder.inventoryRestoredAt).toLocaleString()}`}
            </p>

            <div className="rounded border border-neutral-200 bg-white p-4">
              <h4 className="mb-3 border-b pb-2 font-bold">Fulfillment</h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Courier / delivery partner"
                  value={selectedOrder.fulfillment?.courier || ""}
                  onChange={(e) => updateFulfillmentField("courier", e.target.value)}
                  className="rounded border border-neutral-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Tracking number"
                  value={selectedOrder.fulfillment?.trackingNumber || ""}
                  onChange={(e) => updateFulfillmentField("trackingNumber", e.target.value)}
                  className="rounded border border-neutral-300 px-3 py-2 text-sm"
                />
                <label className="text-xs text-neutral-500">
                  Shipped at
                  <input
                    type="datetime-local"
                    value={selectedOrder.fulfillment?.shippedAt ? new Date(selectedOrder.fulfillment.shippedAt).toISOString().slice(0, 16) : ""}
                    onChange={(e) => updateFulfillmentField("shippedAt", e.target.value)}
                    className="mt-1 block w-full rounded border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
                  />
                </label>
                <label className="text-xs text-neutral-500">
                  Delivered at
                  <input
                    type="datetime-local"
                    value={selectedOrder.fulfillment?.deliveredAt ? new Date(selectedOrder.fulfillment.deliveredAt).toISOString().slice(0, 16) : ""}
                    onChange={(e) => updateFulfillmentField("deliveredAt", e.target.value)}
                    className="mt-1 block w-full rounded border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
                  />
                </label>
              </div>
              <textarea
                placeholder="Internal fulfillment notes"
                value={selectedOrder.fulfillment?.internalNotes || ""}
                onChange={(e) => updateFulfillmentField("internalNotes", e.target.value)}
                className="mt-3 min-h-20 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={handleFulfillmentSave}
                disabled={fulfillmentSaving}
                className="mt-3 rounded bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary disabled:opacity-50"
              >
                {fulfillmentSaving ? "Saving..." : "Save Fulfillment"}
              </button>
            </div>

            <div>
              <h4 className="font-bold border-b pb-2 mb-3">Order Items</h4>
             <div className="space-y-3">
                {selectedOrder.items.map((item) => (
                  <div
                    key={item._id}
                    className="flex gap-4 items-start border p-3 rounded bg-white shadow-sm"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-12 h-16 object-cover rounded mt-1"
                    />
                    <div className="flex-1">
                      <p className="font-bold">{item.name}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {item.color} / Size: <span className={item.size === "CUSTOM" ? "font-bold text-indigo-600" : ""}>{item.size}</span> / SKU: {item.sku}
                      </p>

                      {item.bundle?.title && <p className="mt-0.5 text-xs text-brand-primary">Part of bundle: {item.bundle.title}</p>}

                      {/* NEW: Custom Measurements Display */}
                      {item.size === "CUSTOM" && item.customMeasurements && (
                        <div className="mt-2 p-2 bg-indigo-50 border border-indigo-100 rounded-md inline-block">
                          <p className="text-[10px] font-bold text-indigo-800 uppercase tracking-wider mb-1 border-b border-indigo-200 pb-1">
                            Custom Measurements (inches)
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-indigo-900">
                            {toMeasurementList(item.customMeasurements).map(({ name, value }) => (
                              <span key={name} className="font-medium whitespace-nowrap">
                                {name}: <span className="font-bold">{value}</span>"
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      
                    </div>
                    <div className="text-right pt-1">
                      <p className="text-xs">Qty: {item.quantity}</p>
                      <p className="font-bold mt-1">
                        {item.isGift ? "Free gift" : formatPrice(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {(() => {
              const isBankTransfer = selectedOrder.paymentMethod === "BANK_TRANSFER";
              const bankDiscount = getBankDiscount(selectedOrder);
              const bundleDiscount = selectedOrder.pricing?.bundleDiscount || 0;
              const couponDiscount = selectedOrder.coupon?.discountAmount != null
                ? selectedOrder.coupon.discountAmount
                : selectedOrder.coupon?.code
                ? Math.max(0, (selectedOrder.pricing?.discount || 0) - bankDiscount - bundleDiscount)
                : 0;

              return (
                <div className="bg-neutral-900 text-white p-5 rounded-lg space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-neutral-800 text-xs">
                    <div>
                      <span className="text-neutral-400 block mb-1">Payment Method & Status</span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-white text-sm">
                          {isBankTransfer ? "Bank Transfer" : selectedOrder.paymentMethod || "COD"}
                        </span>
                        {bankDiscount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 font-medium">
                            -{formatPrice(bankDiscount)} (Bank Discount)
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700">
                          Status: {selectedOrder.status}
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-neutral-400 block mb-1">Coupon Details</span>
                      {selectedOrder.coupon?.code ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-xs">
                            Applied: {selectedOrder.coupon.code}
                          </span>
                          <span className="text-neutral-300 text-xs">
                            {selectedOrder.coupon.discountType === "percentage"
                              ? `(${selectedOrder.coupon.discountValue}% off)`
                              : selectedOrder.coupon.discountValue
                              ? `(${formatPrice(selectedOrder.coupon.discountValue)} off)`
                              : ""}
                          </span>
                        </div>
                      ) : (
                        <span className="text-neutral-400 italic">No coupon applied</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-sm max-w-xs ml-auto">
                    <div className="flex justify-between text-neutral-300">
                      <span>Subtotal:</span>
                      <span className="font-medium">{formatPrice(selectedOrder.pricing?.subtotal)}</span>
                    </div>

                    {bundleDiscount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Bundle savings:</span>
                        <span className="font-medium">-{formatPrice(bundleDiscount)}</span>
                      </div>
                    )}

                    {selectedOrder.coupon?.code && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Coupon ({selectedOrder.coupon.code}):</span>
                        <span className="font-medium">-{formatPrice(couponDiscount)}</span>
                      </div>
                    )}

                    {bankDiscount > 0 && (
                      <div className="flex justify-between text-blue-300">
                        <span>Bank Transfer Discount:</span>
                        <span className="font-medium">-{formatPrice(bankDiscount)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-neutral-300">
                      <span>Shipping Fee:</span>
                      <span className="font-medium">{formatPrice(selectedOrder.pricing?.shippingCost)}</span>
                    </div>

                    <div className="border-t border-neutral-700 pt-2 mt-2 flex justify-between items-baseline font-bold text-white">
                      <span className="text-base">Resultant Total:</span>
                      <span className="text-xl text-white">{formatPrice(selectedOrder.pricing?.total)}</span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}
