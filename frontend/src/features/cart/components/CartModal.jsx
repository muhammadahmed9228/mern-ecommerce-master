import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import useCurrency from "../../currency/hooks/useCurrency";
import { calculateItemPrice, getBundleDiscount, getItemsTotal, groupCartItems } from "../cartPricing";
import { closeCart, removeFromCart, updateQuantity } from "../cartSlice";
import { toMeasurementList } from "../measurements";
import useCartSummary from "../hooks/useCartSummary";
import CartProgress from "./CartProgress";
import CartUpsell from "./CartUpsell";
import GiftLine from "./GiftLine";

const getUnitPrice = (item) => item.price ?? item.unitPrice ?? calculateItemPrice(item);

const STEP_BUTTON =
  "flex h-9 w-9 cursor-pointer items-center justify-center text-brand-dark transition-colors hover:bg-brand-secondary/40 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

function CartLine({ item, onNavigate }) {
  const { formatPrice } = useCurrency();
  const dispatch = useDispatch();
  const atStockLimit = item.stock > 0 && item.quantity >= item.stock;
  const setQuantity = (quantity) =>
    dispatch(updateQuantity({ cartItemId: item.cartItemId, quantity }));

  return (
    <li className="flex gap-4 py-5">
      <Link to={`/products/${item.productId}`} onClick={onNavigate} className="shrink-0">
        <img src={item.image} alt={item.name} className="h-28 w-[5.25rem] bg-brand-secondary/30 object-cover" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/products/${item.productId}`} onClick={onNavigate} className="text-sm font-medium leading-snug text-brand-dark hover:text-brand-primary">
            {item.name}
          </Link>
          <span className="shrink-0 text-sm font-medium tabular-nums text-brand-dark">
            {formatPrice(getUnitPrice(item) * item.quantity)}
          </span>
        </div>
        <p className="mt-1 text-xs text-neutral-600">
          {item.color}, {item.size === "CUSTOM" ? "Custom size" : item.size}
        </p>
        {item.size === "CUSTOM" && item.customMeasurements && (
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
            {toMeasurementList(item.customMeasurements).map(({ name, value }) => `${name} ${value}"`).join(", ")}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-center border border-brand-secondary">
            <button type="button" onClick={() => setQuantity(item.quantity - 1)} disabled={item.quantity <= 1} aria-label={`Decrease quantity of ${item.name}`} className={STEP_BUTTON}>
              −
            </button>
            <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">{item.quantity}</span>
            <button type="button" onClick={() => setQuantity(item.quantity + 1)} disabled={atStockLimit} aria-label={`Increase quantity of ${item.name}`} className={STEP_BUTTON}>
              +
            </button>
          </div>
          <button
            type="button"
            onClick={() => dispatch(removeFromCart(item.cartItemId))}
            aria-label={`Remove ${item.name} from cart`}
            className="cursor-pointer text-xs text-neutral-600 underline underline-offset-4 transition-colors hover:text-red-700"
          >
            Remove
          </button>
        </div>
        {atStockLimit && <p className="mt-2 text-xs text-brand-primary">Only {item.stock} available</p>}
      </div>
    </li>
  );
}

function BundleLine({ bundle, items, onNavigate }) {
  const { formatPrice } = useCurrency();
  const dispatch = useDispatch();
  const total = getItemsTotal(items);
  const discount = getBundleDiscount(bundle, total);

  return (
    <li className="py-5">
      <div className="flex items-start justify-between gap-3 text-sm font-medium text-brand-dark">
        <p>{bundle.title}</p>
        <p className="shrink-0 text-right tabular-nums">
          {formatPrice(total - discount)}
          {discount > 0 && <s className="ml-2 text-xs font-normal text-neutral-500">{formatPrice(total)}</s>}
        </p>
      </div>
      <ul className="mt-3 space-y-3 border-l border-brand-secondary pl-4">
        {items.map((item) => (
          <li key={item.cartItemId}>
            <Link to={`/products/${item.productId}`} onClick={onNavigate} className="group flex items-center gap-3">
              <img src={item.image} alt="" className="h-16 w-12 shrink-0 bg-brand-secondary/30 object-cover" />
              <span className="min-w-0 text-sm text-brand-dark group-hover:text-brand-primary">
                <span className="block truncate">{item.name}</span>
                <span className="block text-xs text-neutral-600">{item.color}, {item.size}{item.quantity > 1 && `, quantity ${item.quantity}`}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => dispatch(removeFromCart(items[0].cartItemId))}
        className="mt-3 cursor-pointer text-xs text-neutral-600 underline underline-offset-4 transition-colors hover:text-red-700"
      >
        Remove bundle
      </button>
    </li>
  );
}

export default function CartModal() {
  const { formatPrice } = useCurrency();
  const { items, isCartOpen } = useSelector((state) => state.cart);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const [hasOpened, setHasOpened] = useState(isCartOpen);
  if (isCartOpen && !hasOpened) setHasOpened(true);

  const close = useCallback(() => dispatch(closeCart()), [dispatch]);

  // While open: move focus in and keep it there, close on Escape, and stop the
  // page behind from scrolling. All of it is undone on close.
  useEffect(() => {
    if (!isCartOpen) return undefined;

    const previousFocus = document.activeElement;
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    closeButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const focusable = panelRef.current.querySelectorAll("a[href], button:not(:disabled)");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [isCartOpen, close]);

  const goTo = (path) => {
    close();
    navigate(path);
  };

  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const { bundleDiscount, cartAmount, freeShipping, gift } = useCartSummary();

  return (
    // Sits above the floating WhatsApp and scroll buttons (z-9999)
    <div inert={!isCartOpen} className={`fixed inset-0 z-[10000] overflow-hidden ${isCartOpen ? "" : "pointer-events-none"}`}>
      <div
        onClick={close}
        className={`absolute inset-0 bg-brand-dark/50 transition-opacity duration-300 motion-reduce:transition-none ${isCartOpen ? "opacity-100" : "opacity-0"}`}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-brand-background transition-transform duration-300 ease-out motion-reduce:transition-none ${isCartOpen ? "translate-x-0 shadow-2xl" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-brand-secondary py-4 pl-6 pr-4">
          <h2 id="cart-drawer-title" className="text-2xl font-medium text-brand-dark">
            Your Cart{itemCount > 0 && ` (${itemCount})`}
          </h2>
          <button ref={closeButtonRef} type="button" onClick={close} aria-label="Close cart" className="flex h-10 w-10 cursor-pointer items-center justify-center text-brand-dark transition-colors hover:text-brand-primary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-6 w-6" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-start justify-center px-6">
            <p className="font-serif text-2xl font-medium text-brand-dark">Your cart is empty</p>
            <p className="mt-2 text-sm text-neutral-600">Items you add will appear here.</p>
            <button type="button" onClick={() => goTo("/products")} className="mt-6 cursor-pointer bg-brand-dark px-8 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-primary">
              Shop all products
            </button>
          </div>
        ) : (
          <>
            <CartProgress />

            <div className="flex-1 overflow-y-auto overscroll-contain">
              <ul className="divide-y divide-brand-secondary/70 border-b border-brand-secondary/70 px-6">
                {groupCartItems(items).map((group) =>
                  group.bundle
                    ? <BundleLine key={group.key} bundle={group.bundle} items={group.items} onNavigate={close} />
                    : <CartLine key={group.key} item={group.items[0]} onNavigate={close} />,
                )}
                {gift.quantity > 0 && <li><GiftLine className="py-5" /></li>}
              </ul>
              {hasOpened && <CartUpsell cartItems={items} onNavigate={close} />}
            </div>

            <div className="border-t border-brand-secondary px-6 pb-6 pt-5">
              <div className="flex items-baseline justify-between text-brand-dark">
                <span className="text-sm">Subtotal</span>
                <span className="text-xl font-semibold tabular-nums">{formatPrice(cartAmount)}</span>
              </div>
              {bundleDiscount > 0 && <p className="mt-1 text-xs text-brand-primary">Includes {formatPrice(bundleDiscount)} bundle savings.</p>}
              <p className="mt-1 text-xs text-neutral-600">
                {freeShipping.unlocked ? "Free delivery is applied at checkout." : "Delivery is calculated at checkout."}
              </p>
              <button type="button" onClick={() => goTo("/checkout")} className="mt-4 w-full cursor-pointer bg-brand-dark py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary">
                Proceed to Checkout
              </button>
              <button type="button" onClick={() => goTo("/cart")} className="mt-3 w-full cursor-pointer text-center text-sm text-neutral-600 underline-offset-4 hover:text-brand-dark hover:underline">
                View full cart
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
