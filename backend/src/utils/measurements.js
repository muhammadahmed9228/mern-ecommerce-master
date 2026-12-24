export const MAX_MEASUREMENT_LENGTH = 40;

// Measurements are sent as [{ name, value }], because request sanitizing drops
// object keys that contain a dot. Carts saved earlier hold { name: value }.
const toList = (measurements) => {
    if (Array.isArray(measurements)) return measurements;
    if (!measurements || typeof measurements !== "object") return [];
    return Object.entries(measurements).map(([name, value]) => ({ name, value }));
};

// The measurements this product asks for that were filled in, in its own order
export const pickMeasurements = (product, measurements) => {
    const values = new Map(toList(measurements).map((entry) => [entry?.name, entry?.value]));
    return (product.customSizing?.requiredMeasurements || [])
        .map((name) => {
            const value = values.get(name);
            return { name, value: ["string", "number"].includes(typeof value) ? String(value).trim() : "" };
        })
        .filter(({ value }) => value);
};
