import { getShowcaseLayout } from "../showcaseLayout";
import ProductCard from "./ProductCard";

const LEAD_IMAGE_SIZES = "(min-width: 96rem) 46rem, (min-width: 48rem) 50vw, (min-resolution: 2.5dppx) 74vw, 100vw";

// A homepage section as a grid that shows its products at once, instead of a
// slider. `prefersLead` gives the first product a large picture.
export default function ProductShowcase({ products = [], prefersLead = false, ...cardProps }) {
  if (products.length === 0) return <div className="py-8 text-center text-neutral-500">Coming soon...</div>;

  const { layout, count } = getShowcaseLayout(products.length, prefersLead);
  return (
    <div className="product-grid showcase" data-layout={layout}>
      {products.slice(0, count).map((product, index) => (
        <ProductCard
          key={product._id}
          product={product}
          imageSizes={layout === "lead" && index === 0 ? LEAD_IMAGE_SIZES : undefined}
          {...cardProps}
        />
      ))}
    </div>
  );
}
