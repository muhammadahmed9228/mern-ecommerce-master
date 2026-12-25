// Names and descriptions for the flags in backend/src/config/features.js.
// A flag missing here still shows on the settings page, under its code name.
export const featureDetails = {
  coupons: { label: "Coupons", description: "Discount codes at checkout." },
  announcements: { label: "Announcement bar", description: "Messages across the top of the store." },
  wishlist: { label: "Wishlist", description: "Customers can save products for later." },
  recentlyViewed: { label: "Recently viewed", description: "Shows customers the products they last looked at." },
  shoppableLookbook: { label: "Shoppable lookbook", description: "Styled photos on the home page with products pinned to them." },
  photoReviews: { label: "Photo reviews", description: "Product reviews with customer photos." },
  stockAlerts: { label: "Back in stock alerts", description: "Emails customers when a sold out product returns." },
  abandonedCart: { label: "Abandoned cart emails", description: "Reminds customers about items they left behind." },
  bundleBuilder: { label: "Bundle builder", description: "Sells products together at a set price." },
  multiCurrency: { label: "Multiple currencies", description: "Shows prices in the customer's currency." },
  courierExport: { label: "Courier export", description: "Exports orders in your courier's format." },
  advancedAnalytics: { label: "Advanced analytics", description: "Deeper sales and customer reports." },
  onlinePayments: { label: "Online payments", description: "Customers can pay by card or wallet at checkout." },
  courierBooking: { label: "Courier booking", description: "Books deliveries, prints labels and follows parcels from the orders page." },
  whatsappNotifications: { label: "WhatsApp order updates", description: "Messages customers who ask for it when an order is placed, sent and delivered." },
  blog: { label: "Journal", description: "Articles on your store, with their own pages for search engines." },
};

export const planLabels = { standard: "Standard", pro: "Pro", enterprise: "Enterprise" };
