import { useEffect, useRef } from "react";
import { toOrderItems } from "../../checkout/orderItems";
import useFeature from "../../settings/hooks/useFeature";
import { saveAbandonedCartApi } from "../api/abandonedCartApi";
import { getCheckoutId } from "../checkoutId";
import { getContact } from "../contact";

const SAVE_DELAY = 1500;

// Saves the cart shortly after the customer stops typing their contact details.
// `paused` cancels a waiting save, so none is sent while the order is placed.
export default function useSaveAbandonedCart({ email, phone, items, paused }) {
  const enabled = useFeature("abandonedCart");
  const contact = getContact(email, phone);
  const canSave = enabled && !paused && items.length > 0 && Boolean(contact.email || contact.phone);
  const cart = canSave ? JSON.stringify({ ...contact, items: toOrderItems(items) }) : null;
  const lastSaved = useRef(null);

  useEffect(() => {
    if (!cart || cart === lastSaved.current) return undefined;
    const timer = setTimeout(() => {
      lastSaved.current = cart;
      saveAbandonedCartApi({ checkoutId: getCheckoutId(), ...JSON.parse(cart) }).catch(() => {
        lastSaved.current = null; // Only a convenience, so the customer isn't told
      });
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [cart]);
}
