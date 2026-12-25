const withoutQuery = (url) => url.split("?")[0];

// The name the file had on the admin's computer. ImageKit adds a random ending,
// so the same photo uploaded twice has two addresses: "coat_x7Kd2mQ9a.jpg".
const originalName = (url) => withoutQuery(url).split("/").pop().replace(/_[\w-]{8,10}(?=\.\w+$)/, "");

// The picture a product card changes to: another view of the same color if there
// is one, otherwise another color. Null if the product has only one picture.
export const getSecondImage = ({ thumbnail, variants = [] }) => {
  if (!thumbnail?.url) return null;
  const isThumbnail = ({ url }) => withoutQuery(url) === withoutQuery(thumbnail.url);
  const showsSamePhoto = (image) => isThumbnail(image) || originalName(image.url) === originalName(thumbnail.url);

  const colors = variants.map(({ images }) => (images || []).filter((image) => image?.url));
  const ownColor = colors.find((images) => images.some(showsSamePhoto)) || colors[0] || [];
  const candidates = [...ownColor, ...colors.filter((images) => images !== ownColor).flat()].filter((image) => !isThumbnail(image));

  // Every file may be called "image.jpg". The first is then likely the thumbnail again.
  return (candidates.find((image) => !showsSamePhoto(image)) || (candidates.length > 1 ? candidates[1] : null))?.url || null;
};
