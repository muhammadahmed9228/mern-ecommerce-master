import { Fragment, useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getPublicHeroSlidesApi } from "../features/homepage/api/homeApi";
import { getPublicHomeSectionsWithProductsApi } from "../features/admin/api/adminApi";
import { getPublicCollectionsApi } from "../features/products/api/productsApi";
import HeroCarousel from "../features/homepage/components/HeroCarousel";
import ProductCarousel from "../features/products/components/ProductCarousel";
import ProductShowcase from "../features/products/components/ProductShowcase";
import LookbookSection from "../features/lookbooks/components/LookbookSection";
import RecentlyViewed from "../features/products/components/RecentlyViewed";
import ProductGridSkeleton from "../components/ProductGridSkeleton";
import SEO from "../components/SEO";
import ArrowButton from "../components/ArrowButton";
import BrandStory from "../features/homepage/components/BrandStory";
import StoreOffers from "../features/homepage/components/StoreOffers";
import { useThemeLayout } from "../features/settings/hooks/useThemePreset";
import { takeHeroSlidesRequest } from "../utils/heroPreload";
import { getImageAttributes } from "../utils/image";
import { revealOnScroll } from "../utils/reveal";
import { storeConfig } from "../config/storeConfig";
import { pageSeo } from "../config/seo";

const loadHeroSlides = () => {
  const request = () => getPublicHeroSlidesApi({ limit: 10 });
  return takeHeroSlidesRequest()?.catch(request) ?? request();
};

export default function HomePage() {
  const [slides, setSlides] = useState(null); // Null until they arrive
  const [collections, setCollections] = useState([]);
  const [dynamicSections, setDynamicSections] = useState([]); // Array of { sectionData, products }
  const [collectionPosition, setCollectionPosition] = useState(0);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const { productsPerView, hasSecondImage, collectionsPerView, showsNextCollection, hasFeaturedOffers, hasBrandStory } = useThemeLayout();
  const visibleCollectionCount = isMobile ? collectionsPerView.mobile : collectionsPerView.desktop;
  const [loading, setLoading] = useState(true);
  const collectionTouchStartX = useRef(null);

  useEffect(() => {
    const fetchHomeData = async () => {
      try {
        // 1. Fetch foundational data
        const [collectionsRes, sectionsRes] = await Promise.all([
          getPublicCollectionsApi({ limit: 10 }),
          getPublicHomeSectionsWithProductsApi(),
        ]);

        setCollections(collectionsRes.data.collections || collectionsRes.data);

        // Products for dynamic sections are returned by the same backend
        // request, avoiding one API/database query per section.
        const sectionsData = sectionsRes.data.sections || sectionsRes.data;
        setDynamicSections(sectionsData);
      } catch {
        console.error("Failed to load homepage data");
      } finally {
        setLoading(false);
      }
    };
    // The hero is what people see first, so it doesn't wait for the rest
    loadHeroSlides()
      .then(({ data }) => setSlides(data.slides || data))
      .catch(() => {
        console.error("Failed to load the hero slides");
        setSlides([]);
      });
    fetchHomeData();
  }, []);

  useEffect(() => {
    const updateCollectionLayout = () => {
      setIsMobile(window.innerWidth < 768);
      setCollectionPosition((position) =>
        Math.min(position, Math.max(0, collections.length - visibleCollectionCount)),
      );
    };

    updateCollectionLayout();
    window.addEventListener("resize", updateCollectionLayout);
    return () => {
      window.removeEventListener("resize", updateCollectionLayout);
    };
  }, [collections.length, visibleCollectionCount]);

  const handleCollectionTouchStart = (event) => {
    collectionTouchStartX.current = event.touches[0].clientX;
  };

  const handleCollectionTouchEnd = (event) => {
    if (collectionTouchStartX.current === null || collections.length < 2) return;

    const distance =
      event.changedTouches[0].clientX - collectionTouchStartX.current;
    if (Math.abs(distance) > 45) {
      if (distance < 0) {
        setCollectionPosition((position) =>
          Math.min(collectionMaxPosition, position + 1),
        );
      } else {
        setCollectionPosition((position) => Math.max(0, position - 1));
      }
    }
    collectionTouchStartX.current = null;
  };

  const collectionMaxPosition = Math.max(
    0,
    collections.length - visibleCollectionCount,
  );
  const visibleCollections = collections.slice(
    collectionPosition,
    collectionPosition + visibleCollectionCount + (showsNextCollection ? 1 : 0),
  );
  const collectionImageSizes = `(min-width: 48rem) 50vw, ${collectionsPerView.mobile === 2 ? "50vw" : "82vw"}`;

  const collectionSection = collections.length > 0 && (
    <section className="page-width collections" ref={revealOnScroll}>
      <div className="section-head">
        <div>
          <p className="section-head__eyebrow">Explore the edit</p>
          <h2 className="section-title">Shop by Collection</h2>
        </div>
        {collectionMaxPosition > 0 && (
          <div className="collections__arrows">
            <ArrowButton
              direction="previous"
              label="Previous collection"
              disabled={collectionPosition === 0}
              onClick={() => setCollectionPosition((position) => Math.max(0, position - 1))}
            />
            <ArrowButton
              direction="next"
              label="Next collection"
              disabled={collectionPosition >= collectionMaxPosition}
              onClick={() => setCollectionPosition((position) => Math.min(collectionMaxPosition, position + 1))}
            />
          </div>
        )}
      </div>
      <div
        className="collections__track"
        onTouchStart={handleCollectionTouchStart}
        onTouchEnd={handleCollectionTouchEnd}
      >
        {visibleCollections.map((col) => (
          <article key={col._id} className="collection-tile">
            <div className="collection-tile__media">
              {col.image?.url && <img {...getImageAttributes(col.image.url, collectionImageSizes)} alt="" loading="lazy" />}
            </div>
            <div className="collection-tile__body">
              <h3 className="collection-tile__name">{col.name}</h3>
              <Link to={`/collections/${col.slug}`} className="text-link">
                <span>See More<span className="sr-only"> in {col.name}</span></span>
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
  const storyImage = collections.findLast((collection) => collection.image?.url)?.image.url;
  const collectionInsertIndex = Math.ceil(dynamicSections.length / 2);

  // Shown together with the hero at the earliest, or its arrival would move them
  const isReady = slides !== null && !loading;
  const Products = productsPerView ? ProductCarousel : ProductShowcase;

  return (
    <div className="home">
      <SEO
        {...pageSeo.home}
        canonicalPath="/"
      />
      {slides ? <HeroCarousel slides={slides} /> : <div className="skeleton h-[72vh]" />}

      {!isReady && (
        <div key={slides ? "loading-products" : "loading"} role="status" className="page-width">
          <ProductGridSkeleton count={4} />
          <span className="sr-only">Loading homepage content...</span>
        </div>
      )}

      {/* Render Dynamic Sections created by Admin */}
      {isReady && dynamicSections.map((section, sectionIndex) => {
        const viewMorePath =
          section.criteria === "collection" && section.collectionRef
            ? `/collections/${section.collectionRef.slug}`
            : `/products?sort=${
                section.criteria === "featured"
                  ? "featured"
                  : section.criteria === "bestselling"
                  ? "bestselling"
                  : "createdAt"
              }`;

        return (
          <Fragment key={section._id}>
            <section className="page-width product-section" ref={revealOnScroll}>
              <div className="section-head">
                <div>
                  <p className="section-head__eyebrow">The {storeConfig.name} edit</p>
                  <h2 className="section-title">{section.title}</h2>
                  {section.subtitle && <p className="section-head__text">{section.subtitle}</p>}
                </div>
                <Link to={viewMorePath} className="text-link">
                  <span>View More<span className="sr-only"> of {section.title}</span></span>
                </Link>
              </div>

              <Products products={section.products || []} {...(productsPerView ? {} : { prefersLead: sectionIndex % 2 === 1 })} hasSecondImage={hasSecondImage} />
            </section>
            {sectionIndex + 1 === collectionInsertIndex && collectionSection}
            {sectionIndex + 1 === (hasFeaturedOffers ? collectionInsertIndex : 1) && <StoreOffers />}
          </Fragment>
        );
      })}

      {isReady && (
        <>
          {dynamicSections.length === 0 && collectionSection}
          {dynamicSections.length === 0 && <StoreOffers />}

          {hasBrandStory && <BrandStory image={storyImage} />}

          <LookbookSection className="page-width" />

          <RecentlyViewed className="page-width" hasSecondImage={hasSecondImage} />
        </>
      )}
    </div>
  );
}