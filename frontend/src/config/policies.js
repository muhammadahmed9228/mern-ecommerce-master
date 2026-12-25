import { storeConfig } from "./storeConfig.js";
import { pageSeo } from "./seo.js";
import { formatDeliveryTime } from "../utils/deliveryTime.js";
import { formatPrice } from "../utils/formatPrice.js";

// Default policy text. Have it reviewed for each client before launch.
// Inline markup: **bold**, and {contact} for the store's email/WhatsApp details.
const { name, market } = storeConfig;
const LAST_UPDATED = "September 2026";
const PRIVACY_LAST_UPDATED = "December 2026";
const RETURN_WINDOW = "7 calendar days";

// Describes only what this store does: `trackingServices` lists the tracking it
// uses, and `cartReminders` is true if it emails about unfinished orders. The same goes for
// `onlinePayments` and `whatsappUpdates`.
export const getPrivacyPolicy = ({ trackingServices = [], cartReminders = false, onlinePayments = false, whatsappUpdates = false } = {}) => {
  const hasTracking = trackingServices.length > 0;
  const services = trackingServices.join(" and ");
  return {
    path: "/privacy-policy",
    seo: pageSeo.privacy,
    eyebrow: "Trust & Confidentiality",
    title: "Privacy Policy",
    lastUpdated: PRIVACY_LAST_UPDATED,
    sections: [
      {
        heading: "Our Commitment to Your Privacy",
        body: [`At **${name}**, we value and respect your trust. This Privacy Policy outlines how we collect, use, protect, and handle your personal information when you visit our website, register an account, or make a purchase with us.`],
      },
      {
        heading: "Information We Collect",
        body: ["We may collect personal details when you interact with our platform, including:"],
        list: [
          "**Personal Identification:** Full name, email address, contact phone number, and delivery address.",
          "**Order & Custom Sizing Details:** Product choices, sizing specifications, and custom measurement records.",
          "**Technical Data:** IP address and browser details, used to keep the site secure and working.",
          ...(cartReminders ? ["**Unfinished Orders:** The items in your cart and the email address and phone number you type at checkout, saved as you type them."] : []),
          ...(hasTracking ? [`**Usage Data, if you accept tracking:** The pages, products and ads that led to a visit or an order, collected by ${services}.`] : []),
        ],
      },
      {
        heading: "How We Use Your Information",
        body: ["We use your information for:"],
        list: [
          "Processing, verifying, and dispatching your orders.",
          "Communicating tracking updates, delivery status, and order confirmations via SMS, email, or WhatsApp.",
          ...(whatsappUpdates ? ["Sending automatic order updates on WhatsApp, only for orders where you asked for them at checkout."] : []),
          "Making custom-sized items to your specific measurements.",
          "Providing responsive customer support and addressing inquiries.",
          "Preventing fraudulent activities and misuse of the site.",
          ...(cartReminders ? ["Reminding you by email about an order you didn't finish."] : []),
          ...(hasTracking ? ["Measuring, with your consent, how the shop is used and how well our ads work."] : []),
        ],
      },
      ...(cartReminders ? [{
        heading: "Cart Reminders",
        body: ["If you enter your email address at checkout but don't complete the order, we may send one reminder with a link back to your cart, and no more than one in 7 days. Every reminder has an unsubscribe link, which stops them for good. Saved carts are deleted 90 days after their last change."],
      }] : []),
      {
        heading: "Cookies & Similar Storage",
        body: [
          "Essential cookies keep you signed in and protect our forms from misuse. Your cart and preferences are kept in your own browser. The site needs these to work, so they are always on.",
          hasTracking
            ? `With your consent, we also load ${services}, which set their own cookies and receive details of your visit, such as the products you view and buy. Nothing is loaded before you accept, and declining doesn't affect your shopping. You can change your mind at any time through **Cookie choices** at the bottom of the page.`
            : "We don't use advertising or analytics cookies.",
        ],
      },
      {
        heading: "Information Sharing & Third Parties",
        body: [`${name} does not sell or rent your personal data. We share it only with partners who need it to provide our service:`],
        list: [
          `**Logistics & Couriers:** Delivery address and contact number are provided to our trusted courier partners${market.couriers.length ? ` (e.g., ${market.couriers.join(", ")})` : ""} solely for fulfillment.`,
          "**Service Providers:** The companies that host our website, database and images, and send our emails.",
          ...(onlinePayments ? ["**Payment Provider:** If you pay online, you enter your card or wallet details on our payment provider's own page. We never receive or store them, only whether the payment succeeded."] : []),
          ...(whatsappUpdates ? ["**WhatsApp (Meta):** If you ask for order updates on WhatsApp, your phone number, name and order details are sent through it."] : []),
          "**Security & Sign-In:** Cloudflare checks that forms are submitted by people. If you choose to sign in with Google, Google confirms your name and email address to us.",
          ...(hasTracking ? [`**Analytics & Advertising:** ${services}, only if you accept tracking.`] : []),
        ],
      },
      {
        heading: "Data Security & Storage",
        body: ["We implement technical and organizational security measures, including encrypted connections and restricted administrative access, to safeguard your personal data from unauthorized access, alteration, or disclosure."],
      },
      {
        heading: "Contact Our Privacy Team",
        body: ["If you wish to review, update, or request deletion of your personal records, please reach out to us at {contact}."],
      },
    ],
  };
};

const getShippingRates = (shipping, freeShippingThreshold) => {
  if (!shipping) return "The checkout shows the delivery charge before you place your order.";
  if (shipping.cost === 0) return "Delivery is free on every order.";
  const rate = `Delivery costs **${formatPrice(shipping.cost)}** per order.`;
  return freeShippingThreshold > 0
    ? `${rate} It is free once your cart reaches **${formatPrice(freeShippingThreshold)}**.`
    : rate;
};

// Describes the store's own settings: `shipping` is its delivery option from the
// API, or null while that isn't known.
export const getShippingPolicy = ({ shipping = null, freeShippingThreshold = 0 } = {}) => ({
  path: "/shipping-policy",
  seo: pageSeo.shipping,
  eyebrow: "Delivery & Logistics",
  title: "Shipping Policy",
  sections: [
    {
      heading: "Processing & Handling Times",
      body: ["Every order is carefully inspected and packaged prior to dispatch:"],
      list: [
        "**Standard In-Stock Items:** Packed and handed to the courier once the order is confirmed.",
        "**Custom Sizing & Made-to-Order Items:** Require 5 to 7 business days for production and quality finishing before dispatch.",
      ],
    },
    {
      heading: `Delivery Time (${market.country})`,
      body: [
        `We deliver across ${market.country}${market.majorCities.length ? `, including ${market.majorCities.join(", ")}` : ""}.`,
        shipping
          ? `Orders usually arrive within **${formatDeliveryTime(shipping)}** of being confirmed. Custom-sized and made-to-order items take longer, as described above.`
          : "The checkout shows the estimated delivery time before you place your order.",
      ],
    },
    {
      heading: "Shipping Rates",
      body: [getShippingRates(shipping, freeShippingThreshold)],
    },
    {
      heading: "Cash on Delivery (COD) & Verification",
      body: ["For Cash on Delivery (COD) orders, our customer experience team may contact you via phone or WhatsApp for address and order verification before fulfillment is initiated."],
    },
    {
      heading: "Tracking Your Shipment",
      body: ["Once your parcel is handed over to our courier partner, a tracking number and link will be shared via email and SMS/WhatsApp so you can monitor your shipment's journey in real-time."],
    },
    {
      heading: "Inquiries & Address Amendments",
      body: ["If you need to change your shipping address or have urgent delivery requirements, please contact us immediately at {contact}."],
    },
  ],
});

export const policies = {
  disclaimer: {
    path: "/disclaimer",
    seo: pageSeo.disclaimer,
    eyebrow: "Legal & Compliance",
    title: "Disclaimer",
    lastUpdated: LAST_UPDATED,
    sections: [
      {
        heading: "General Information",
        body: [`The information provided by **${name}** on our website and digital channels is for general informational and shopping purposes only. While we endeavor to keep the information up to date and correct, we make no representations or warranties of any kind, express or implied, regarding the completeness, accuracy, reliability, or availability of the website content, products, or related imagery.`],
      },
      {
        heading: "Product & Material Variations",
        body: ["Some of our products involve handwork and natural materials. Because of this:"],
        list: [
          "Slight variations in detailing, pattern, and texture are natural characteristics and make every piece unique.",
          "Colors may show subtle shade differences between production batches.",
          "We recommend following the care instructions supplied with each product to preserve its finish and quality.",
        ],
      },
      {
        heading: "Color Representation on Digital Displays",
        body: ["We take extensive care during photography and post-processing to ensure product colors are represented as accurately as possible. However, actual colors may vary slightly due to device screen calibrations, brightness settings, ambient lighting conditions, and display technologies."],
      },
      {
        heading: "Custom Sizing & Measurements",
        body: [`Items ordered with our **Custom Sizing** service are made specifically to the measurements submitted by the customer. ${name} cannot be held responsible for fit discrepancies resulting from inaccurate or miscalculated measurements provided during checkout. Custom orders cannot be returned or exchanged.`],
      },
      {
        heading: "Contact & Assistance",
        body: ["If you have questions regarding any product specifications or this Disclaimer, please reach out to us at {contact}."],
      },
    ],
  },

  refund: {
    path: "/refund-policy",
    seo: pageSeo.refund,
    eyebrow: "Customer Satisfaction",
    title: "Refund & Return Policy",
    sections: [
      {
        heading: "Overview & Return Window",
        body: [`At **${name}**, we stand behind the quality of our collections. If you are not completely satisfied with your purchase, we offer exchanges and returns within **${RETURN_WINDOW}** of receiving your parcel.`],
      },
      {
        heading: "Eligibility Criteria",
        body: ["To qualify for a return or exchange, the item must satisfy the following conditions:"],
        list: [
          "Items must be unused, unwashed, unaltered, and free from perfume, makeup, or stains.",
          "All original tags, packaging, and accessories must remain intact.",
          "Proof of purchase (order number or digital invoice) must be provided.",
        ],
      },
      {
        heading: "Non-Returnable & Non-Exchangeable Items",
        body: ["The following items are strictly non-refundable and non-exchangeable:"],
        list: [
          "**Custom Sizing Orders:** Items made or tailored to individual custom measurements.",
          "Items purchased during promotional flash sales, clearance, or marked as final sale.",
          `Items returned after the ${RETURN_WINDOW} eligibility period.`,
        ],
      },
      {
        heading: "Damaged or Incorrect Items",
        body: [`In the rare event that your item arrives damaged or an incorrect item is received, please notify us within **48 hours** of delivery along with photographic evidence. ${name} will promptly arrange a complimentary replacement or full refund with zero additional shipping charges.`],
      },
      {
        heading: "Refund Processing",
        body: ["Once your returned parcel is received and inspected at our fulfillment center, your refund will be processed within **5 to 7 business days** via original payment method or store credit voucher."],
      },
      {
        heading: "Initiating a Return",
        body: ["To begin a return or exchange, please have your Order ID ready and reach out to us at {contact}."],
      },
    ],
  },

  terms: {
    path: "/terms-and-conditions",
    seo: pageSeo.terms,
    eyebrow: "Terms of Service",
    title: "Terms & Conditions",
    sections: [
      {
        heading: "Introduction & Acceptance",
        body: [`Welcome to **${name}**. By accessing our website, browsing our collections, or making a purchase, you acknowledge and agree to be bound by these Terms and Conditions. Please review them carefully before placing an order.`],
      },
      {
        heading: "Intellectual Property Rights",
        body: [`All content on this website—including products, visual designs, imagery, photography, brand identity, text, logos, and graphics—is the exclusive intellectual property of ${name} and is protected by applicable copyright, trademark, and trade dress laws. Unauthorized reproduction, modification, or distribution is strictly prohibited.`],
      },
      {
        heading: "Product Pricing & Currency",
        body: [`All prices listed on the storefront are in **${market.currencyName}** unless stated otherwise. ${name} reserves the right to adjust pricing, revise promotions, or correct typographical errors at any time without prior notice.`],
      },
      {
        heading: "Order Placement & Acceptance",
        body: [`Receipt of an order confirmation does not signify our final acceptance of your order. ${name} reserves the right to accept or decline your order for any legitimate reason, including inventory unavailability, suspected fraud, or pricing inaccuracies.`],
      },
      {
        heading: "User Conduct & Accounts",
        body: ["When creating an account or placing an order, you agree to provide accurate, current, and complete information. You are solely responsible for maintaining the confidentiality of your credentials and account access."],
      },
      {
        heading: "Governing Law",
        body: [`These Terms & Conditions shall be governed by and construed in accordance with the laws of ${market.country}. Any disputes arising from the use of this website shall be subject to the exclusive jurisdiction of the competent courts in ${market.country}.`],
      },
      {
        heading: "Contact Information",
        body: ["For questions regarding our Terms and Conditions, please contact us at {contact}."],
      },
    ],
  },
};
