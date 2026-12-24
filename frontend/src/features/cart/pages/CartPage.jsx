import useFeature from "../../settings/hooks/useFeature";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { updateQuantity, removeFromCart } from "../cartSlice";
import { calculateItemPrice } from "../cartPricing";
import { toMeasurementList } from "../measurements";
import { getCheckoutTotal, getCouponDiscount } from "../../checkout/checkoutTotals";
import CouponLine from "../../checkout/components/CouponLine";
import GiftLine from "../components/GiftLine";
import useCartSummary from "../hooks/useCartSummary";
import ChargeNote from "../../currency/components/ChargeNote";
import useCurrency from "../../currency/hooks/useCurrency";
import DeleteIcon from "../../../components/DeleteIcon";
import { useState } from "react";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";
// import { toast } from "react-toastify";
// import { validateCouponApi } from "../../checkout/api/checkoutApi";

export default function CartPage() {
  const { items, coupon: savedCoupon } = useSelector((state) => state.cart);
  const couponsEnabled = useFeature("coupons");
  const coupon = couponsEnabled ? savedCoupon : null;
  const dispatch = useDispatch();
  const { formatPrice } = useCurrency();
  const navigate = useNavigate();
  // const [couponInput, setCouponInput] = useState("");
  // const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

  const { subtotal, bundleDiscount, cartAmount } = useCartSummary();

  const { discount } = getCouponDiscount(coupon, cartAmount);
  const estimatedTotal = getCheckoutTotal({ cartAmount, couponDiscount: discount });

  // const handleApplyCoupon = async (e) => {
  //   e.preventDefault();
  //   if (!couponInput.trim()) return;
  //   setIsValidatingCoupon(true);
  //   try {
  //     const res = await validateCouponApi(couponInput, subtotal);
  //     dispatch(applyCoupon(res.data.coupon));
  //     setCouponInput("");
  //     toast.success("Coupon applied successfully!");
  //   } catch (error) {
  //     toast.error(error.response?.data?.message || "Invalid coupon code");
  //   } finally {
  //     setIsValidatingCoupon(false);
  //   }
  // };

  if (items.length === 0) {
    return (
      <div className="py-20 text-center">
        <h2 className="mb-4 text-3xl font-medium text-brand-dark">
          Your Cart is Empty
        </h2>
        <p className="mb-8 text-neutral-600">
          Looks like you haven't added anything yet.
        </p>
        <Link
          to="/products"
          className="bg-brand-dark px-6 py-3 text-white transition hover:bg-brand-primary"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl py-5 md:py-8">
      <SEO title={`Shopping Cart | ${storeConfig.name}`} description={`Review your selected ${storeConfig.name} items before checkout.`} noindex />
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-primary">Your {storeConfig.name} edit</p>
      <h2 className="mb-8 text-4xl font-medium text-brand-dark">Shopping Cart</h2>

      <div className="flex flex-col lg:flex-row gap-10">
        <div className="flex-1 space-y-6">
          {items.map((item) => (
            <div
              key={item.cartItemId}
              className="flex gap-4 border border-brand-secondary bg-white p-3 md:p-4"
            >
              <Link to={`/products/${item.productId}`}>
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-32 w-24 object-cover hover:opacity-80 transition"
                />
              </Link>

              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start">
                    <Link to={`/products/${item.productId}`}>
                      <h3 className="text-lg font-medium text-brand-dark hover:text-brand-primary">{item.name}</h3>
                    </Link>
                    <button
                      onClick={() => dispatch(removeFromCart(item.cartItemId))}
                      type="button"
                      aria-label={item.bundle ? `Remove the ${item.bundle.title} bundle from cart` : `Remove ${item.name} from cart`}
                      title={item.bundle ? "Remove bundle" : "Remove item"}
                      className="text-red-600 transition hover:text-red-800"
                    >
                      <DeleteIcon />
                    </button>
                  </div>
                  <p className="text-sm text-neutral-600">
                    Color: {item.color} | Size: {item.size}
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    SKU: {item.sku}
                  </p>

                  {item.bundle && <p className="mt-1 text-xs text-brand-primary">Part of {item.bundle.title}</p>}

                  {/* NEW: Render Custom Measurements */}
                  {item.size === "CUSTOM" && item.customMeasurements && (
                    <div className="mt-2 inline-flex flex-wrap gap-2 border border-brand-secondary bg-brand-secondary/20 p-2 text-xs text-brand-dark">
                      <span className="font-bold">Custom Fit:</span>
                      {toMeasurementList(item.customMeasurements).map(
                        ({ name, value }) => (
                          <span key={name}>
                            {name}: {value}"
                          </span>
                        ),
                      )}
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center mt-4">
                  {item.bundle ? <span className="text-sm text-neutral-600">Quantity {item.quantity}</span> : <div className="flex items-center border border-brand-secondary">
                    <button
                      onClick={() =>
                        dispatch(
                          updateQuantity({
                            cartItemId: item.cartItemId,
                            quantity: item.quantity - 1,
                          }),
                        )
                      }
                      className="px-3 py-1 transition hover:bg-brand-background"
                      disabled={item.quantity <= 1}
                    >
                      -
                    </button>
                    <span className="px-3 py-1 font-medium text-sm">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() =>
                        dispatch(
                          updateQuantity({
                            cartItemId: item.cartItemId,
                            quantity: item.quantity + 1,
                          }),
                        )
                      }
                      disabled={item.stock > 0 && item.quantity >= item.stock}
                      className="px-3 py-1 transition hover:bg-brand-background"
                    >
                      +
                    </button>
                  </div>}
                  {!item.bundle && item.stock > 0 && item.quantity >= item.stock && (
                    <span className="text-xs text-brand-primary">
                      Availability: {item.stock}
                    </span>
                  )}
                  <span className="font-semibold">
                    {formatPrice(calculateItemPrice(item) * item.quantity)}
                  </span>
                </div>
              </div>
            </div>
          ))}
          <GiftLine className="border border-brand-secondary bg-white p-3 md:p-4" />
        </div>

        <div className="h-fit w-full space-y-4 border border-brand-secondary bg-brand-secondary/20 p-5 lg:w-80">
          <h3 className="border-b border-brand-secondary pb-3 text-lg font-medium text-brand-dark">
            Order Summary
          </h3>
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal ({items.length} items)</span>
            <span>{formatPrice(subtotal)}</span>
          </div>

          {bundleDiscount > 0 && (
            <div className="flex justify-between text-green-700 font-medium">
              <span>Bundle savings</span>
              <span>-{formatPrice(bundleDiscount)}</span>
            </div>
          )}

          {coupon && <CouponLine coupon={coupon} cartAmount={cartAmount} />}

          <div className="flex justify-between text-neutral-600">
            <span>Shipping</span>
            <span>Calculated at checkout</span>
          </div>
          <div className="flex justify-between border-t border-brand-secondary pt-3 text-lg font-bold text-brand-dark">
            <span>Estimated Total</span>
            <span>{formatPrice(estimatedTotal)}</span>
          </div>
          <ChargeNote amount={estimatedTotal} />

          {/* Coupon Input Form */}
          {/* <form onSubmit={handleApplyCoupon} className="mt-4 flex gap-2">
            <input
              type="text"
              placeholder="Coupon Code"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              className="w-full border border-brand-secondary bg-white px-3 py-2 text-sm text-brand-dark outline-none focus:border-brand-primary"
            />
            <button
              type="submit"
              disabled={isValidatingCoupon || !couponInput.trim()}
              className="bg-brand-dark px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-primary disabled:opacity-50"
            >
              {isValidatingCoupon ? "Applying..." : "Apply"}
            </button>
          </form> */}

          <button
            onClick={() => navigate("/checkout")}
            className="mt-4 w-full bg-brand-dark py-3 font-medium text-white transition hover:bg-brand-primary"
          >
            Proceed to Checkout
          </button>
        </div>
      </div>
    </div>
  );
}
