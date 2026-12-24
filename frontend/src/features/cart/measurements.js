// Measurements are sent and stored as [{ name, value }]. Carts and orders from
// before that hold { name: value }, so both are read.
export const toMeasurementList = (measurements) => {
  if (Array.isArray(measurements)) return measurements;
  return Object.entries(measurements || {}).map(([name, value]) => ({ name, value }));
};
