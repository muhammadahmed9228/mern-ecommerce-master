import { useState, useEffect, useReducer } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { formatPrice } from "../../../utils/formatPrice";
import { getBankDiscount, getStockWarning } from "../orderDetails";
import { getDashboardStatsApi, getAdminOrdersApi, updateOrderStatusApi, deleteOrderApi } from "../api/adminApi";
import Pagination from "../components/Pagination";
import ActionIcon from "../components/ActionIcon";

const StatCard = ({ title, value, subtitle }) => (
  <div className="bg-white p-6 rounded-lg shadow-sm border border-neutral-200">
    <h3 className="text-sm font-medium text-neutral-500 mb-1">{title}</h3>
    <p className="text-3xl font-bold text-neutral-900">{value}</p>
    {subtitle && <p className="text-xs text-neutral-400 mt-2">{subtitle}</p>}
  </div>
);

export default function DashboardPage() {
  // Stats State
  const [statsData, setStatsData] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Orders Table State
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(5); // Default to 5 for dashboard
  const [sort, setSort] = useState("newest");
  const [status, setStatus] = useState("");
  const [totalPages, setTotalPages] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const navigate = useNavigate();

  // Fetch Stats (Only runs once on mount)
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await getDashboardStatsApi();
        setStatsData(response.data.stats); // Ignore recentOrders from this endpoint now
      } catch {
        toast.error("Failed to load dashboard statistics");
      } finally {
        setStatsLoading(false);
      }
    };
    fetchStats();
  }, []);

  // Fetch Paginated Orders (Runs when controls change)
  const [reloadKey, reload] = useReducer((count) => count + 1, 0);

  useEffect(() => {
    let active = true; // A slower, older answer must not replace a newer one
    const load = async () => {
      setOrdersLoading(true);
      try {
        const response = await getAdminOrdersApi({ page, limit, sort, ...(status && { status }) });
        if (!active) return;
        setOrders(response.data.orders || response.data);
        setTotalPages(response.data.pages || 1);
      } catch {
        if (active) toast.error("Failed to load orders");
      } finally {
        if (active) setOrdersLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [page, limit, sort, status, reloadKey]);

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
      reload(); // Refresh table
    } catch (error) {
      toast.error(error.message || "Failed to update status");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this cancelled order for good? Its record can't be brought back.")) return;
    try {
      await deleteOrderApi(id);
      toast.success("Order deleted successfully");
      reload();
    } catch (error) {
      toast.error(error.message || "Failed to delete order");
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-serif font-bold">Dashboard Overview</h1>

      {/* Top Stats Row */}
      {statsLoading ? (
        <div className="py-10 text-center text-neutral-500 animate-pulse">Loading statistics...</div>
      ) : statsData ? (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          <StatCard 
            title="Delivered revenue"
            value={formatPrice(statsData.revenue)}
            subtitle="From delivered orders only"
          />
          <StatCard 
            title="Total Orders" 
            value={statsData.orders.total} 
            subtitle={`${statsData.orders.pending} pending, ${statsData.orders.processing} processing`} 
          />
          <StatCard 
            title="Total Customers" 
            value={statsData.customers} 
          />
          <StatCard 
            title="Total Products" 
            value={statsData.products} 
          />
        </div>
      ) : (
        <div className="text-red-500">Failed to load statistics.</div>
      )}

      {/* Order Management Area */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-serif font-bold">Recent Orders</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((open) => !open)}
              className="inline-flex items-center gap-2 rounded border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
              </svg>
              <span>{showFilters ? "Hide Filters" : "Filters"}</span>
            </button>
            <button type="button" onClick={() => navigate("/admin/orders")} className="rounded bg-brand-dark px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-primary">
              View All Orders
            </button>
          </div>
        </div>
        
        {/* Sorting, Status, & Limit Controls */}
        {showFilters && (
          <div className="flex flex-wrap justify-between items-center bg-white p-4 rounded-lg shadow-sm border border-neutral-200 gap-4">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-neutral-600">Show:</label>
              <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }} className="border rounded px-2 py-1 text-sm outline-none">
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </div>
            
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-neutral-600">Status:</label>
                <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="border rounded px-2 py-1 text-sm outline-none">
                  <option value="">All</option>
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Processing">Processing</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Out for Delivery">Out for Delivery</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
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
            </div>
          </div>
        )}

        {/* Order Table */}
        {ordersLoading ? (
          <div className="py-10 text-center text-neutral-500 animate-pulse">Loading orders...</div>
        ) : (
          <>
            <div className="bg-white rounded-lg shadow-sm border border-neutral-200 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-neutral-50 border-b border-neutral-200">
                  <tr>
                    <th className="px-6 py-3 font-medium text-neutral-500">Order No.</th>
                    <th className="px-6 py-3 font-medium text-neutral-500">Customer</th>
                    <th className="px-6 py-3 font-medium text-neutral-500">Total</th>
                    <th className="px-6 py-3 font-medium text-neutral-500">Date</th>
                    <th className="px-6 py-3 font-medium text-neutral-500">Status</th>
                    <th className="px-6 py-3 font-medium text-neutral-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {orders.length > 0 ? (
                    orders.map((order) => (
                      <tr key={order._id} className="hover:bg-neutral-50">
                        <td className="px-6 py-4 font-medium">{order.orderNumber}</td>
                        <td className="px-6 py-4">
                          <p>{order.customerInfo.name}</p>
                          <p className="text-xs text-neutral-500">{order.customerInfo.email}</p>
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
                        <td className="px-6 py-4 text-neutral-500">{new Date(order.createdAt).toLocaleString()}</td>
                        <td className="px-6 py-4">
                          <select
                            value={order.status}
                            disabled={order.status === "Delivered" || order.status === "Cancelled"}
                            onChange={(e) => handleStatusChange(order._id, e.target.value, order.status)}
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
                        <td className="px-6 py-4">
                          {order.status === "Cancelled" && <button onClick={() => handleDelete(order._id)} className="text-red-600 hover:underline text-xs">
                            <ActionIcon type="delete" label="Delete" />
                          </button>}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="px-6 py-8 text-center text-neutral-500">
                        No orders found matching your criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            
            {/* Pagination Component */}
            <Pagination page={page} pages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
