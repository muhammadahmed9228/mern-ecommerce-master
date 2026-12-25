import { Link } from "react-router-dom";
import { storeConfig } from "../../../config/storeConfig";
import { getImageAttributes } from "../../../utils/image";
import useFeature from "../../settings/hooks/useFeature";
import { revealOnScroll } from "../../../utils/reveal";

// The store's own words (storeConfig) beside one of its collection pictures
export default function BrandStory({ image }) {
  const journalEnabled = useFeature("blog");

  return (
    <section aria-labelledby="brand-story-title" className="page-width brand-story" ref={revealOnScroll}>
      {image && (
        <div className="brand-story__media">
          <img {...getImageAttributes(image, "(min-width: 64rem) 58vw, (min-resolution: 2.5dppx) 74vw, 100vw")} alt="" loading="lazy" />
        </div>
      )}
      <div className="brand-story__body">
        <h2 id="brand-story-title" className="section-title">{storeConfig.tagline}</h2>
        <div>
          <p className="brand-story__text">{storeConfig.about}</p>
          <Link to={journalEnabled ? "/journal" : "/products"} className="text-link">
            <span>{journalEnabled ? "Read our journal" : "See all products"}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
