// Uploaded pictures are kept on ImageKit, which resizes them and picks the
// format (AVIF, WebP or JPEG) from the address alone. The API marks them with a
// `tr` parameter, also on a custom domain. Other addresses are left as they are.
//
//   <img {...getImageAttributes(url, "(min-width: 48rem) 50vw, 100vw")} alt="" />
//
// Only for pictures whose size is set in CSS: `sizes` becomes the natural width.
//
// Has to work on its own: vite.config.js copies this function into index.html.
export function getImageAttributes(url, sizes) {
  const WIDTHS = [320, 480, 640, 800, 960, 1280, 1600];
  const DEFAULT_WIDTH = 960; // For browsers that can't choose from a srcset
  let address;
  try {
    address = new URL(url);
  } catch {
    return { src: url };
  }
  if (address.hostname !== "ik.imagekit.io" && !address.searchParams.has("tr")) return { src: url };

  const atWidth = (width) => {
    address.searchParams.set("tr", `w-${width},q-75,f-auto,c-at_max`); // Never enlarged
    return address.href;
  };
  // In this order: Safari would fetch `src` before it sees the others
  return {
    sizes,
    srcSet: WIDTHS.map((width) => `${atWidth(width)} ${width}w`).join(", "),
    src: atWidth(DEFAULT_WIDTH),
  };
}
