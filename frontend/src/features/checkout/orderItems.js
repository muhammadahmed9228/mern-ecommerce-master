import { toMeasurementList } from "../cart/measurements.js";

// The parts of a cart line the server needs. Prices are left out: it works
// them out itself.
export const toOrderItems = (items) =>
  items.map(({ productId, name, sku, color, size, quantity, image, customMeasurements, bundle }) => ({
    productId, name, sku, color, size, quantity, image,
    ...(size === "CUSTOM" && { customMeasurements: toMeasurementList(customMeasurements) }),
    ...(bundle && { bundle: { ruleId: bundle.ruleId, groupId: bundle.groupId } }),
  }));
