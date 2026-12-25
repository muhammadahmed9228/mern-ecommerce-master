// The homepage's largest picture can only be known once the API has listed the
// slides, and the app can only ask for them once it has loaded. This asks while
// the page is still being read, and starts the picture as soon as it is known.
//
// Has to work on its own: vite.config.js copies this function into index.html.
export function preloadHero(slidesUrl, sizesByTheme, getImageAttributes) {
  if (window.location.pathname !== "/") return;

  window.heroSlidesRequest = fetch(slidesUrl, { credentials: "include" })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then((body) => {
      const image = (body.data.slides || body.data)[0]?.image?.url;
      if (image) {
        const { src, srcSet, sizes } = getImageAttributes(image, sizesByTheme[document.documentElement.dataset.theme]);
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.fetchPriority = "high";
        if (srcSet) {
          link.imageSrcset = srcSet;
          link.imageSizes = sizes;
        } else {
          link.href = src;
        }
        document.head.appendChild(link);
      }
      return body;
    });
  window.heroSlidesRequest.catch(() => {}); // The homepage asks again
}

// The answer to that request, once: later visits to the homepage ask again
export const takeHeroSlidesRequest = () => {
  const request = window.heroSlidesRequest;
  delete window.heroSlidesRequest;
  return request;
};

export const getHeroPreloadScript = ({ slidesUrl, sizesByTheme, getImageAttributes }) =>
  `(${preloadHero})(${JSON.stringify(slidesUrl)}, ${JSON.stringify(sizesByTheme)}, ${getImageAttributes})`
    .replaceAll("</", "<\\/");
