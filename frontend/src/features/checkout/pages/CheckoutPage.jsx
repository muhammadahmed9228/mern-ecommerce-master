import { useState, useEffect, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate, Navigate } from "react-router-dom";
import { toast } from "react-toastify";
import { applyCoupon, clearCart, refreshPrices, removeCoupon, removeFromCart, toggleCart } from "../../cart/cartSlice";
import GiftLine from "../../cart/components/GiftLine";
import useCartSummary from "../../cart/hooks/useCartSummary";
import { calculateItemPrice } from "../../cart/cartPricing";
import { createOrderApi, getShippingOptionsApi, validateCouponApi } from "../api/checkoutApi";
import logoImg from "../../../assets/logo.png";
import DeleteIcon from "../../../components/DeleteIcon";
import SEO from "../../../components/SEO";
import { getSettingsApi } from "../../settings/api/settingsApi";
import useFeature from "../../settings/hooks/useFeature";
import { setSettings } from "../../settings/settingsSlice";
import useTurnstile from "../../../hooks/useTurnstile";
import { storeConfig } from "../../../config/storeConfig";
import { toTrackedItems, trackInitiateCheckout } from "../../../utils/analytics";
import { clearCheckoutId } from "../../abandonedCart/checkoutId";
import useSaveAbandonedCart from "../../abandonedCart/hooks/useSaveAbandonedCart";
import ChargeNote from "../../currency/components/ChargeNote";
import useCurrency from "../../currency/hooks/useCurrency";
import { getCheckoutTotal, getCouponDiscount } from "../checkoutTotals";
import CouponLine from "../components/CouponLine";
import { toOrderItems } from "../orderItems";

const { bankTransfer, market } = storeConfig;

export default function CheckoutPage() {
  const { items, coupon: savedCoupon } = useSelector((state) => state.cart);
  const couponsEnabled = useFeature("coupons");
  const { subtotal, bundleDiscount, cartAmount, freeShipping } = useCartSummary();
  const coupon = couponsEnabled ? savedCoupon : null;
  const remindersEnabled = useFeature("abandonedCart");
  const bankTransferDiscount = useSelector((state) => state.settings.bankTransferDiscount);
  const { user, isAuthenticated } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { formatPrice } = useCurrency();

  const [submitting, setSubmitting] = useState(false);
  const [priceNotice, setPriceNotice] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const turnstile = useTurnstile();
  const [formData, setFormData] = useState({
    name: "",
    lastName: "",
    email: "",
    phone: "",
    address: "",
    apartment: "",
    city: "",
    postalCode: "",
    country: market.country,
    paymentMethod: "COD",
    billingOption: "same",
    billingAddress: {
      firstName: "",
      lastName: "",
      address: "",
      apartment: "",
      city: "",
      postalCode: "",
      country: market.country,
      phone: "",
    },
    notes: "",
    termsAccepted: false,
  });
  const [couponInput, setCouponInput] = useState("");
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [isMobileSummaryExpanded, setIsMobileSummaryExpanded] = useState(false);
  const [shippingOptions, setShippingOptions] = useState([]);
  const [shippingLoading, setShippingLoading] = useState(true);
  const [isBankNumberCopied, setIsBankNumberCopied] = useState(false);
  const idempotencyKeyRef = useRef(null);
  const copyTimeoutRef = useRef(null);
  const isCheckoutTracked = useRef(false);

  useSaveAbandonedCart({ email: formData.email, phone: formData.phone, items, paused: submitting || isSuccess });

  useEffect(() => {
    if (isCheckoutTracked.current || !items.length) return;
    isCheckoutTracked.current = true;
    trackInitiateCheckout(toTrackedItems(items), cartAmount);
  }, [items, cartAmount]);

  useEffect(() => {
    let active = true;
    getShippingOptionsApi()
      .then((response) => {
        if (active) setShippingOptions(response.data || []);
      })
      .catch((error) => {
        if (active) toast.error(error.message || "Unable to load shipping options");
      })
      .finally(() => {
        if (active) setShippingLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => () => {
    if (copyTimeoutRef.current) {
      window.clearTimeout(copyTimeoutRef.current);
    }
  }, []);

  // Pre-fill customer data if logged in
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
      }));
    }
  }, [user]);

  if (items.length === 0 && !isSuccess) {
  return <Navigate to="/cart" replace />;
}

  const { applies: couponApplies, discount } = getCouponDiscount(coupon, cartAmount);

  const shippingOption = shippingOptions[0];
  const hasFreeShipping = freeShipping.unlocked;
  const shippingCost = hasFreeShipping ? 0 : shippingOption?.cost ?? 0;
  const shippingLabel = hasFreeShipping ? "Free" : formatPrice(shippingCost);
  
  const paymentDiscount = formData.paymentMethod === "BANK_TRANSFER" ? bankTransferDiscount : 0;
  const total = getCheckoutTotal({ cartAmount, couponDiscount: discount, paymentDiscount, shippingCost });

  // The server refused the order because its total differs. Takes over its
  // prices and offers, so that the total shown here is the right one.
  const refreshOffers = async ({ items: currentPrices, cartAmount: currentAmount }) => {
    dispatch(refreshPrices(currentPrices));
    await Promise.all([
      getSettingsApi().then(({ data }) => dispatch(setSettings(data))).catch(() => {}),
      getShippingOptionsApi().then(({ data }) => setShippingOptions(data || [])).catch(() => {}),
      couponApplies && validateCouponApi(coupon.code, currentAmount)
        .then(({ data }) => dispatch(applyCoupon(data)))
        .catch((error) => {
          if (error.statusCode === 400) dispatch(removeCoupon());
        }),
    ]);
  };

  const handleApplyCoupon = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!couponInput.trim()) return;
    // Prevent applying the same coupon twice.
    if (coupon && coupon.code?.toUpperCase() === couponInput.trim().toUpperCase()) {
      toast.error('Coupon already applied');
      return;
    }
    setIsValidatingCoupon(true);
    try {
      const res = await validateCouponApi(couponInput, cartAmount);
      dispatch(applyCoupon(res.data));
      setCouponInput("");
      toast.success("Coupon applied successfully!");
    } catch (error) {
      toast.error(error.message || error.data?.message || "Invalid coupon code");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      if (name.startsWith("billingAddress.")) {
        const field = name.split(".")[1];
        return {
          ...prev,
          billingAddress: { ...prev.billingAddress, [field]: value },
        };
      }
      return {
        ...prev,
        [name]: type === "checkbox" ? checked : value,
      };
    });
  };

  const handleCopyBankNumber = async () => {
    const bankContactNumber = bankTransfer.contactPhone;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(bankContactNumber);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = bankContactNumber;
        textArea.setAttribute("readonly", "");
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.select();
        const copied = document.execCommand("copy");
        textArea.remove();

        if (!copied) {
          throw new Error("Copy command failed");
        }
      }

      setIsBankNumberCopied(true);
      toast.success("Number copied to clipboard");
      if (copyTimeoutRef.current) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setIsBankNumberCopied(false);
      }, 2000);
    } catch {
      toast.error("Unable to copy number");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const customerName = [formData.name, formData.lastName].map((value) => value.trim()).filter(Boolean).join(" ");
    if (customerName.length < 2) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!formData.email.trim()) {
      toast.error("Please enter your email address.");
      return;
    }
    if (!/^[+\d][\d\s().-]{6,}$/.test(formData.phone.trim())) {
      toast.error("Please enter a valid phone number.");
      return;
    }
    if (!formData.address.trim() || !formData.city.trim()) {
      toast.error("Please complete your shipping address.");
      return;
    }
    if (formData.billingOption === "different" && (!formData.billingAddress.address.trim() || !formData.billingAddress.city.trim())) {
      toast.error("Please complete your billing address.");
      return;
    }
    if (!formData.termsAccepted) {
      toast.error("Please agree to the Terms & Conditions before completing your order.");
      return;
    }
    if (shippingLoading || !shippingOption) {
      toast.error("Shipping options are still loading. Please try again shortly.");
      return;
    }
    if (!turnstile.token) {
      toast.error("Please complete the security check.");
      return;
    }
    setSubmitting(true);
    setPriceNotice(null);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;
    }

    const payload = {
      customerInfo: {
        name: customerName,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
      },
      shippingInfo: {
        address: formData.address + (formData.apartment ? ` ${formData.apartment}` : ""),
        city: formData.city,
        postalCode: formData.postalCode,
        country: formData.country,
        notes: formData.notes,
      },
      shippingMethod: shippingOption.code,
      billingInfo: formData.billingOption === "same"
        ? {
            address: formData.address + (formData.apartment ? ` ${formData.apartment}` : ""),
            city: formData.city,
            postalCode: formData.postalCode,
            country: formData.country,
            phone: formData.phone.trim(),
          }
        : {
            address: formData.billingAddress.address.trim() + (formData.billingAddress.apartment ? ` ${formData.billingAddress.apartment.trim()}` : ""),
            city: formData.billingAddress.city.trim(),
            postalCode: formData.billingAddress.postalCode.trim(),
            country: formData.billingAddress.country,
            phone: formData.billingAddress.phone.trim(),
          },
      items: toOrderItems(items),
      turnstileToken: turnstile.token,
      couponCode: couponApplies ? coupon.code : null,
      expectedTotal: total,
      paymentMethod: formData.paymentMethod,
      termsAccepted: formData.termsAccepted,
      idempotencyKey: idempotencyKeyRef.current,
    };

    try {
  const response = await createOrderApi(payload);
  
  setIsSuccess(true); // 1. Bypass the empty cart redirect
  dispatch(clearCart()); // 2. Clear the cart safely
  clearCheckoutId();
  toast.success("Order placed successfully!");
  
  const { orderNumber, pricing, coupon: usedCoupon, items: orderedItems } = response.data;
  navigate("/order-success", {
    state: {
      orderNumber,
      purchase: {
        orderId: orderNumber,
        total: pricing.total,
        shipping: pricing.shippingCost,
        coupon: usedCoupon?.code,
        items: toTrackedItems(orderedItems.filter((item) => !item.isGift)),
      },
    },
  });
} catch (error) {
  turnstile.reset();
  const current = error.statusCode === 409 ? error.data?.errors?.[0] : null;
  if (current?.items) {
    await refreshOffers(current);
    setPriceNotice(error.message);
  } else {
    toast.error(error.message || "Failed to place order.");
  }
} finally {
  setSubmitting(false);
}
  };

  return (
    <div className="min-h-screen bg-brand-background">
      <SEO title={`Checkout | ${storeConfig.name}`} description={`Complete your ${storeConfig.name} order securely with delivery and payment details.`} noindex />
      <header className="sticky top-0 z-40 border-b border-brand-secondary bg-brand-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label={`${storeConfig.name} home`} className="flex items-center gap-2">
            <img src={logoImg} alt={`${storeConfig.name} logo`} className="h-10 w-auto object-contain" />
            <span className="hidden text-sm font-semibold uppercase tracking-[0.2em] text-brand-dark sm:inline">{storeConfig.name}</span>
          </Link>

          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-brand-dark sm:gap-5">
            <button
              type="button"
              onClick={() => dispatch(toggleCart())}
              aria-label="Open cart"
              className="relative flex h-9 w-9 items-center justify-center text-brand-dark transition hover:text-brand-primary"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l1.4 11.2a2 2 0 0 0 2 1.8h7.8a2 2 0 0 0 2-1.6L20.5 8H5.4" />
                <path strokeLinecap="round" d="M9 20h.01M17 20h.01" />
              </svg>
              {items.length > 0 && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-brand-primary px-1 text-center text-[9px] font-bold text-white">{items.reduce((total, item) => total + item.quantity, 0)}</span>}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-8">
      <h2 className="text-3xl font-serif font-bold mb-8">Checkout</h2>
      
      <div className="flex flex-col lg:flex-row gap-10">
        {/* Checkout Form */}
        <div className="flex-1">
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Contact Information */}
            <div className="bg-white p-6 rounded-lg border border-neutral-200 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-semibold">Contact</h3>
                {!isAuthenticated && (
                  <Link to="/login" className="text-sm text-brand-primary hover:underline">Sign in</Link>
                )}
              </div>
              <div className="space-y-4">
                <div>
                  <input type="email" placeholder="Email address" aria-label="Email address" autoComplete="email" name="email" required value={formData.email} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" aria-describedby={remindersEnabled ? "email-notice" : undefined} />
                  {remindersEnabled && (
                    <p id="email-notice" className="mt-2 text-xs leading-relaxed text-neutral-600">
                      We save your cart and contact details as you type, and may email you one reminder if you don't finish your order. You can unsubscribe at any time. <Link to="/privacy-policy" className="underline underline-offset-2 hover:text-brand-primary">Privacy policy</Link>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Delivery/ Shipping Address */}
            <div className="bg-white p-6 rounded-lg border border-neutral-200 shadow-sm mt-8">
              <h3 className="text-xl font-semibold mb-4">Delivery</h3>
              <div className="space-y-3 flex flex-col">
                <div>
                  <select name="country" value={formData.country} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary">
                    <option value={market.country}>{market.country}</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input type="text" placeholder="First name (optional)" name="name" value={formData.name} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                  <input type="text" placeholder="Last name" name="lastName" value={formData.lastName} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                </div>
                <div>
                  <input type="text" placeholder="Address" name="address" required value={formData.address} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                </div>
                <div>
                  <input type="text" placeholder="Apartment, suite, etc. (optional)" name="apartment" value={formData.apartment} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input type="text" placeholder="City" name="city" required value={formData.city} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                  <input type="text" placeholder="Postal code (optional)" name="postalCode" value={formData.postalCode} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                </div>
                <div>
                  <input type="text" placeholder="Phone" name="phone" required value={formData.phone} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                </div>
              </div>
            </div>

            {/* Shipping method */}
            <div className="mt-8">
              <h3 className="text-xl font-semibold mb-4">Shipping method</h3>
              <div className="bg-neutral-50 p-4 border border-brand-primary/50 rounded-md bg-blue-50/30">
                <div className="flex justify-between items-center gap-4">
                  <span className="text-sm text-neutral-700">{shippingLoading ? "Loading shipping options..." : shippingOption?.name || "Unavailable"}</span>
                  <span className="text-sm font-semibold">{shippingOption ? shippingLabel : "—"}</span>
                </div>
                {shippingOption && <p className="mt-1 text-xs text-neutral-500">Estimated delivery: {shippingOption.minDays}–{shippingOption.maxDays} business days.</p>}
              </div>
            </div>

            {/* Payment Method */}
            <div className="mt-8">
              <h3 className="text-xl font-semibold mb-2">Payment</h3>
              <p className="text-xs text-neutral-500 mb-4">All transactions are secure and encrypted.</p>
              
              <div className="bg-white border border-neutral-200 rounded-md overflow-hidden">
                <label className={`flex items-center space-x-3 p-4 border-b border-neutral-200 cursor-pointer ${formData.paymentMethod === 'COD' ? 'bg-neutral-50/50' : ''}`}>
                  <input type="radio" name="paymentMethod" value="COD" checked={formData.paymentMethod === 'COD'} onChange={handleChange} className="w-4 h-4 text-brand-primary focus:ring-brand-primary" />
                  <span className="font-medium text-sm">Cash on Delivery (COD)</span>
                </label>
                
                {bankTransfer.accountNumber && <div className="flex flex-col">
                  <label className={`flex items-center space-x-3 p-4 cursor-pointer ${formData.paymentMethod === 'BANK_TRANSFER' ? 'bg-blue-50 border-b border-blue-100' : ''}`}>
                    <input type="radio" name="paymentMethod" value="BANK_TRANSFER" checked={formData.paymentMethod === 'BANK_TRANSFER'} onChange={handleChange} className="w-4 h-4 text-brand-primary focus:ring-brand-primary" />
                    <span className="font-medium text-sm">Bank Transfer (prepaid){bankTransferDiscount > 0 && `, get ${formatPrice(bankTransferDiscount)} off`}</span>
                  </label>
                  {formData.paymentMethod === 'BANK_TRANSFER' && (
                    <div className="bg-neutral-50 p-5 text-sm text-neutral-700 leading-relaxed border-t border-neutral-200">
                      <p className="mb-2 font-semibold text-brand-dark">Pay by Bank Transfer</p>
                      Bank: {bankTransfer.bankName}<br />
                      Account Title: {bankTransfer.accountTitle}<br />
                      Account Number: {bankTransfer.accountNumber}<br />
                      {bankTransfer.contactPhone && <span className="mt-1 flex flex-wrap items-center gap-2">
                        <span>Share Screenshot Back of Payment on this number:</span>
                        <button
                          type="button"
                          onClick={handleCopyBankNumber}
                          className="font-semibold text-brand-dark underline decoration-brand-primary underline-offset-2 transition-colors hover:text-brand-primary"
                          aria-label="Copy payment contact number"
                        >
                          {bankTransfer.contactPhone}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyBankNumber}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            isBankNumberCopied
                              ? "border-green-600 bg-green-600 text-white"
                              : "border-brand-primary text-brand-dark hover:bg-brand-secondary"
                          }`}
                          aria-label={isBankNumberCopied ? "Number copied" : "Copy payment contact number"}
                        >
                          {isBankNumberCopied ? (
                            "Copied ✓"
                          ) : (
                            <>
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              >
                                <rect width="13" height="13" x="9" y="9" rx="2" />
                                <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                              </svg>
                              Copy
                            </>
                          )}
                        </button>
                      </span>}
                    </div>
                  )}
                </div>}
              </div>
            </div>

            {/* Billing address */}
            <div className="mt-8">
              <h3 className="text-xl font-semibold mb-4">Billing address</h3>
              <div className="bg-white border border-neutral-200 rounded-md overflow-hidden">
                <label className={`flex items-center space-x-3 p-4 border-b border-neutral-200 cursor-pointer ${formData.billingOption === 'same' ? 'bg-neutral-50/50' : ''}`}>
                  <input type="radio" name="billingOption" value="same" checked={formData.billingOption === 'same'} onChange={handleChange} className="w-4 h-4 text-brand-primary focus:ring-brand-primary" />
                  <span className="font-medium text-sm">Same as shipping address</span>
                </label>
                
                <div className="flex flex-col">
                  <label className={`flex items-center space-x-3 p-4 cursor-pointer ${formData.billingOption === 'different' ? 'bg-blue-50 border-b border-blue-100' : ''}`}>
                    <input type="radio" name="billingOption" value="different" checked={formData.billingOption === 'different'} onChange={handleChange} className="w-4 h-4 text-brand-primary focus:ring-brand-primary" />
                    <span className="font-medium text-sm">Use a different billing address</span>
                  </label>
                  {formData.billingOption === 'different' && (
                    <div className="bg-neutral-50 p-5 space-y-3 flex flex-col border-t border-neutral-200">
                      <div>
                        <select name="billingAddress.country" value={formData.billingAddress.country} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary">
                          <option value={market.country}>{market.country}</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input type="text" placeholder="First name (optional)" name="billingAddress.firstName" value={formData.billingAddress.firstName} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                        <input type="text" placeholder="Last name" name="billingAddress.lastName" value={formData.billingAddress.lastName} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                      </div>
                      <div>
                        <input type="text" placeholder="Address" name="billingAddress.address" required value={formData.billingAddress.address} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                      </div>
                      <div>
                        <input type="text" placeholder="Apartment, suite, etc. (optional)" name="billingAddress.apartment" value={formData.billingAddress.apartment} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input type="text" placeholder="City" name="billingAddress.city" required value={formData.billingAddress.city} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                        <input type="text" placeholder="Postal code (optional)" name="billingAddress.postalCode" value={formData.billingAddress.postalCode} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                      </div>
                      <div>
                        <input type="text" placeholder="Phone (optional)" name="billingAddress.phone" value={formData.billingAddress.phone} onChange={handleChange} className="w-full px-4 py-3 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Mobile Order Summary (Visible on mobile screens < lg) */}
            <div className="block lg:hidden bg-white rounded-lg border border-neutral-200 p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-neutral-900">Order Summary</h3>
                  <span className="text-xs bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full font-medium">
                    {items.reduce((total, item) => total + item.quantity, 0)} {items.reduce((total, item) => total + item.quantity, 0) === 1 ? "item" : "items"}
                  </span>
                </div>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setIsMobileSummaryExpanded(!isMobileSummaryExpanded)}
                    className="text-xs font-semibold text-brand-primary hover:underline flex items-center gap-1 focus:outline-none"
                  >
                    <span>{isMobileSummaryExpanded ? "Show 1 item" : `View all (${items.length})`}</span>
                    <svg
                      className={`w-4 h-4 transform transition-transform duration-200 ${isMobileSummaryExpanded ? "rotate-180" : ""}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Items List (1 item default vs expanded scrollable list) */}
              {isMobileSummaryExpanded ? (
                <div className="space-y-3 max-h-60 overflow-y-auto pr-1 divide-y divide-neutral-100">
                  {items.map((item) => (
                    <div key={item.cartItemId} className="flex gap-3 text-sm pt-3 first:pt-0">
                      <div className="relative flex-shrink-0">
                        <Link to={`/products/${item.productId}`}>
                          <img src={item.image} alt={item.name} className="w-16 h-20 object-cover rounded border border-neutral-200" />
                        </Link>
                        <span className="absolute -top-2 -right-2 bg-neutral-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                          {item.quantity}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/products/${item.productId}`}>
                          <p className="font-semibold text-neutral-900 truncate hover:text-brand-primary">{item.name}</p>
                        </Link>
                        <p className="text-neutral-500 text-xs mt-0.5">{item.color} / {item.size}</p>
                        {item.bundle && <p className="text-brand-primary text-xs">Part of {item.bundle.title}</p>}
                        <p className="font-medium text-neutral-900 mt-1">{formatPrice(calculateItemPrice(item) * item.quantity)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dispatch(removeFromCart(item.cartItemId))}
                        aria-label={`Remove ${item.name} from order summary`}
                        title="Remove item"
                        className="self-start text-red-600 transition hover:text-red-800"
                      >
                        <DeleteIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  {items[0] && (
                    <div className="flex gap-3 text-sm">
                      <div className="relative flex-shrink-0">
                        <Link to={`/products/${items[0].productId}`}>
                          <img src={items[0].image} alt={items[0].name} className="w-16 h-20 object-cover rounded border border-neutral-200" />
                        </Link>
                        <span className="absolute -top-2 -right-2 bg-neutral-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                          {items[0].quantity}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/products/${items[0].productId}`}>
                          <p className="font-semibold text-neutral-900 truncate hover:text-brand-primary">{items[0].name}</p>
                        </Link>
                        <p className="text-neutral-500 text-xs mt-0.5">{items[0].color} / {items[0].size}</p>
                        {items[0].bundle && <p className="text-brand-primary text-xs">Part of {items[0].bundle.title}</p>}
                        <p className="font-medium text-neutral-900 mt-1">{formatPrice(calculateItemPrice(items[0]) * items[0].quantity)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dispatch(removeFromCart(items[0].cartItemId))}
                        aria-label={`Remove ${items[0].name} from order summary`}
                        title="Remove item"
                        className="self-start text-red-600 transition hover:text-red-800"
                      >
                        <DeleteIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setIsMobileSummaryExpanded(true)}
                      className="mt-2 text-xs text-neutral-500 hover:text-brand-primary underline block text-left"
                    >
                      +{items.length - 1} more {items.length - 1 === 1 ? "item" : "items"} in your order (Click to view)
                    </button>
                  )}
                </div>
              )}

              <GiftLine />

              {/* Price Breakdown */}
              <div className="border-t border-neutral-200 pt-3 space-y-2 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>

                {bundleDiscount > 0 && (
                  <div className="flex justify-between text-green-700 font-medium">
                    <span>Bundle savings</span>
                    <span>-{formatPrice(bundleDiscount)}</span>
                  </div>
                )}

                {coupon && <CouponLine coupon={coupon} cartAmount={cartAmount} />}

                {paymentDiscount > 0 && (
                  <div className="flex justify-between text-blue-600 font-medium">
                    <span>Bank transfer discount</span>
                    <span>-{formatPrice(paymentDiscount)}</span>
                  </div>
                )}

                <div className="flex justify-between text-neutral-600">
                  <span>Shipping</span>
                  <span>{shippingLabel}</span>
                </div>

                <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-lg text-neutral-900">
                  <span>Total</span>
                  <span>{formatPrice(total)}</span>
                </div>
                <ChargeNote amount={total} />
              </div>

              {/* Coupon Code Input for Mobile */}
              {couponsEnabled && <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  placeholder="Coupon Code"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyCoupon(e);
                    }
                  }}
                  className="w-full border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none rounded-md focus:bg-white focus:border-brand-primary"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={isValidatingCoupon || !couponInput.trim()}
                  className="bg-neutral-900 px-4 py-2 text-sm font-medium text-white rounded-md transition hover:bg-neutral-800 disabled:opacity-50 flex-shrink-0"
                >
                  {isValidatingCoupon ? "Applying..." : "Apply"}
                </button>
              </div>}
            </div>

            <div className="py-2 flex justify-center">
              {turnstile.widget}
            </div>

            <p className="text-sm text-neutral-600">
              Estimated delivery: <strong className="text-brand-dark">2–5 business days</strong> after order confirmation. Custom or made-to-order items may require additional processing time.
            </p>

            <label className="flex items-start gap-3 text-sm text-neutral-700">
              <input type="checkbox" name="termsAccepted" checked={formData.termsAccepted} onChange={handleChange} className="mt-1 h-4 w-4 rounded border-neutral-300 accent-brand-dark" />
              <span>I agree to the <Link to="/terms-and-conditions" className="font-semibold text-brand-primary hover:underline">Terms & Conditions</Link>.</span>
            </label>

            <p className="text-xs leading-relaxed text-neutral-500">
              Please review our <Link to="/shipping-policy" className="text-brand-primary hover:underline">Shipping Policy</Link>, <Link to="/refund-policy" className="text-brand-primary hover:underline">Returns & Refunds</Link>, and <Link to="/privacy-policy" className="text-brand-primary hover:underline">Privacy Policy</Link> before completing your order.
            </p>

            {priceNotice && (
              <p role="alert" className="border-l-2 border-brand-primary bg-brand-secondary/30 px-4 py-3 text-sm text-brand-dark">{priceNotice}</p>
            )}

            <button type="submit" disabled={submitting} className="w-full bg-brand-dark text-white py-4 rounded-md hover:bg-brand-primary transition font-bold text-lg disabled:opacity-50">
              {submitting ? "Processing Order..." : "Complete order"}
            </button>
          </form>
        </div>

        {/* Order Summary (Desktop Sidebar only) */}
        <div className="hidden lg:block lg:w-96 h-fit bg-neutral-50 border-l border-neutral-200 p-6 space-y-4">
          <h3 className="text-lg font-bold border-b border-neutral-200 pb-3">Order Summary</h3>
          <div className="space-y-4 mb-4 max-h-80 overflow-y-auto pt-2 pr-2">
            {items.map((item) => (
              <div key={item.cartItemId} className="flex gap-3 text-sm">
                <div className="relative">
                  <Link to={`/products/${item.productId}`}>
                    <img src={item.image} alt={item.name} className="w-16 h-20 object-cover rounded border border-neutral-200 hover:opacity-80 transition" />
                  </Link>
                  <span className="absolute -top-2 -right-2 bg-neutral-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">{item.quantity}</span>
                </div>
                <div className="flex-1">
                  <Link to={`/products/${item.productId}`}>
                    <p className="font-semibold line-clamp-1 hover:text-brand-primary">{item.name}</p>
                  </Link>
                  <p className="text-neutral-500 text-xs">{item.color} / {item.size}</p>
                  {item.bundle && <p className="text-brand-primary text-xs">Part of {item.bundle.title}</p>}
                  <p className="font-medium mt-1">{formatPrice(calculateItemPrice(item) * item.quantity)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dispatch(removeFromCart(item.cartItemId))}
                  aria-label={`Remove ${item.name} from order summary`}
                  title="Remove item"
                  className="self-start text-red-600 transition hover:text-red-800"
                >
                  <DeleteIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <GiftLine />
          <div className="flex justify-between text-neutral-600 border-t border-neutral-200 pt-4">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>

          {bundleDiscount > 0 && (
            <div className="flex justify-between text-green-700 font-medium">
              <span>Bundle savings</span>
              <span>-{formatPrice(bundleDiscount)}</span>
            </div>
          )}

          {coupon && <CouponLine coupon={coupon} cartAmount={cartAmount} />}

          {paymentDiscount > 0 && (
            <div className="flex justify-between text-blue-600 font-medium">
              <span>Bank transfer discount</span>
              <span>-{formatPrice(paymentDiscount)}</span>
            </div>
          )}

          <div className="flex justify-between text-neutral-600">
            <span>Shipping</span>
            <span>{shippingLabel}</span>
          </div>
          <div className="border-t border-neutral-200 pt-3 flex justify-between font-bold text-xl">
            <span>Total</span>
            <span>{formatPrice(total)}</span>
          </div>
          <ChargeNote amount={total} />

          {/* Coupon Input Form */}
          {couponsEnabled && <form onSubmit={handleApplyCoupon} className="mt-4 flex gap-2">
            <input
              type="text"
              placeholder="Coupon Code"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              className="w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none rounded-md"
            />
            <button
              type="submit"
              disabled={isValidatingCoupon || !couponInput.trim()}
              className="bg-neutral-900 px-4 py-2 text-sm font-medium text-white rounded-md transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {isValidatingCoupon ? "Applying..." : "Apply"}
            </button>
          </form>}
        </div>
      </div>
    </div>
    </div>
  );
}
