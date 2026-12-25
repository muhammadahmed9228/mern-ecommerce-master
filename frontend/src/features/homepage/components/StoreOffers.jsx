import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { storeConfig } from "../../../config/storeConfig";
import useCurrency from "../../currency/hooks/useCurrency";
import { getImageAttributes } from "../../../utils/image";
import { revealOnScroll } from "../../../utils/reveal";
import { useThemeLayout } from "../../settings/hooks/useThemePreset";

// The offers set in the admin's settings. Without any, there is no section.
export default function StoreOffers() {
  const { formatPrice } = useCurrency();
  const { hasFeaturedOffers } = useThemeLayout();
  const { freeShippingThreshold, bankTransferDiscount, freeGift } = useSelector((state) => state.settings);

  const offers = [
    freeShippingThreshold > 0 && {
      title: "Free delivery",
      text: `On orders of ${formatPrice(freeShippingThreshold)} or more.`,
    },
    freeGift?.product && {
      title: "A gift with your order",
      text: <><Link to={`/products/${freeGift.product.productId}`}>{freeGift.product.name}</Link> is yours when you spend {formatPrice(freeGift.minCartAmount)}.</>,
      image: hasFeaturedOffers && freeGift.product.image,
    },
    bankTransferDiscount > 0 && storeConfig.bankTransfer.accountNumber && {
      title: `${formatPrice(bankTransferDiscount)} off by bank transfer`,
      text: "Choose bank transfer at checkout and the discount is taken off.",
    },
  ].filter(Boolean);
  if (offers.length === 0) return null;

  return (
    <section aria-label="Current offers" className="offers" ref={revealOnScroll}>
      <div className="page-width">
        <ul className="offers__list">
          {offers.map(({ title, text, image }) => (
            <li key={title} className="offers__item">
              {image && (
                <div className="offers__media">
                  <img {...getImageAttributes(image, "(min-width: 48rem) 42vw, (min-resolution: 2.5dppx) 74vw, 100vw")} alt="" loading="lazy" />
                </div>
              )}
              <p className="offers__title">{title}</p>
              <p className="offers__text">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
