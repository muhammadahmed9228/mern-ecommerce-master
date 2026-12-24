import { getStoreTimeZone } from "../../config/store.config.js";
import { Order } from "../orders/order.model.js";
import { Product } from "../products/product.model.js";

export const ANALYTICS_RANGES = { "7d": 7, "30d": 30, "90d": 90 };
export const LOW_STOCK_LIMIT = 5;
const MAX_LOW_STOCK_ROWS = 50;
const DAY = 24 * 60 * 60 * 1000;

const roundMoney = (value) => Math.round(value * 100) / 100;

// The store's calendar days as YYYY-MM-DD, oldest first and ending today
export const listDays = (count, now, timeZone) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    const end = Date.parse(`${today}T00:00:00Z`);
    return Array.from({ length: count }, (_, index) => new Date(end - (count - 1 - index) * DAY).toISOString().slice(0, 10));
};

const toTotals = ({ revenue = 0, orders = 0 } = {}) => ({
    totalRevenue: roundMoney(revenue),
    orderCount: orders,
    averageOrderValue: orders ? roundMoney(revenue / orders) : 0
});

const getLowStock = async () => {
    const [result] = await Product.aggregate([
        { $match: { published: true, isDeleted: { $ne: true }, "variants.sizes.stock": { $lte: LOW_STOCK_LIMIT } } },
        { $project: { name: 1, thumbnail: "$thumbnail.url", "variants.colorName": 1, "variants.sizes": 1 } },
        { $unwind: "$variants" },
        { $unwind: "$variants.sizes" },
        { $match: { "variants.sizes.stock": { $lte: LOW_STOCK_LIMIT } } },
        {
            $facet: {
                rows: [
                    { $sort: { "variants.sizes.stock": 1, name: 1, "variants.sizes.sku": 1 } },
                    { $limit: MAX_LOW_STOCK_ROWS },
                    {
                        $project: {
                            _id: 0, productId: "$_id", name: 1, thumbnail: 1,
                            color: "$variants.colorName", size: "$variants.sizes.size",
                            sku: "$variants.sizes.sku", stock: "$variants.sizes.stock"
                        }
                    }
                ],
                count: [{ $count: "value" }]
            }
        }
    ]);
    return { lowStockVariants: result.rows, lowStockCount: result.count[0]?.value || 0 };
};

// Sales are orders placed in the period, whatever their payment state, without
// the cancelled ones. Days follow the store's time zone.
export const getAnalytics = async (range, now = new Date()) => {
    const timeZone = getStoreTimeZone();
    const length = ANALYTICS_RANGES[range];
    const days = listDays(length * 2, now, timeZone); // This period and the one before it
    const [start, firstDay] = [days[0], days[length]];

    const [[sales], lowStock] = await Promise.all([
        Order.aggregate([
            // Two days wider than needed, so no time zone is cut off; the exact
            // days are matched below.
            { $match: { status: { $ne: "Cancelled" }, createdAt: { $gte: new Date(Date.parse(start) - 2 * DAY), $lte: now } } },
            { $set: { day: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: timeZone } } } },
            { $match: { day: { $gte: start } } },
            {
                $facet: {
                    daily: [
                        { $group: { _id: "$day", revenue: { $sum: "$pricing.total" }, orders: { $sum: 1 } } }
                    ],
                    topProducts: [
                        { $match: { day: { $gte: firstDay } } },
                        { $unwind: "$items" },
                        { $match: { "items.isGift": { $ne: true } } },
                        { $sort: { createdAt: 1 } },
                        {
                            $group: {
                                _id: "$items.productId",
                                name: { $last: "$items.name" },
                                image: { $last: "$items.image" },
                                quantity: { $sum: "$items.quantity" },
                                revenue: { $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] } }
                            }
                        },
                        { $sort: { quantity: -1, revenue: -1, _id: 1 } },
                        { $limit: 5 },
                        { $project: { _id: 0, productId: "$_id", name: 1, image: 1, quantity: 1, revenue: { $round: ["$revenue", 2] } } }
                    ],
                    couponUsage: [
                        { $match: { day: { $gte: firstDay }, "coupon.code": { $type: "string" } } },
                        {
                            $group: {
                                _id: "$coupon.code",
                                orders: { $sum: 1 },
                                totalDiscount: { $sum: { $ifNull: ["$coupon.discountAmount", 0] } },
                                revenue: { $sum: "$pricing.total" }
                            }
                        },
                        { $sort: { orders: -1, totalDiscount: -1, _id: 1 } },
                        { $limit: 10 },
                        {
                            $project: {
                                _id: 0, code: "$_id", orders: 1,
                                totalDiscount: { $round: ["$totalDiscount", 2] }, revenue: { $round: ["$revenue", 2] }
                            }
                        }
                    ]
                }
            }
        ]),
        getLowStock()
    ]);

    const byDay = new Map(sales.daily.map(({ _id, revenue, orders }) => [_id, { revenue, orders }]));
    const sumDays = (list) => toTotals(list.reduce((sum, day) => ({
        revenue: sum.revenue + (byDay.get(day)?.revenue || 0),
        orders: sum.orders + (byDay.get(day)?.orders || 0)
    }), { revenue: 0, orders: 0 }));

    return {
        range,
        timeZone,
        ...sumDays(days.slice(length)),
        previousPeriod: sumDays(days.slice(0, length)),
        // Days without orders are included, so the chart has no gaps
        dailySales: days.slice(length).map((date) => ({
            date,
            revenue: roundMoney(byDay.get(date)?.revenue || 0),
            orders: byDay.get(date)?.orders || 0
        })),
        topProducts: sales.topProducts,
        couponUsage: sales.couponUsage,
        ...lowStock
    };
};
