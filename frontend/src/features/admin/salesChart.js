const STEPS = [1, 2, 2.5, 5, 10];

// Round axis values from 0 up to at least `max`
export const getTicks = (max, count = 4) => {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = STEPS.map((value) => value * power).find((value) => value >= rough - 1e-9);
  const ticks = [0];
  while (ticks.at(-1) < max - 1e-9) ticks.push(Math.round((ticks.length * step) * 1e6) / 1e6);
  return ticks;
};

// Indexes of the days to label: evenly spaced and always including the last
export const getLabelIndexes = (length, maxLabels) => {
  const step = Math.max(1, Math.ceil(length / Math.max(1, maxLabels)));
  return Array.from({ length }, (_, index) => index).filter((index) => (length - 1 - index) % step === 0);
};

// How `value` compares with the period before, or null when that was empty
export const getChange = (value, previous) =>
  (previous > 0 ? Math.round(((value - previous) / previous) * 100) : null);

// Days are plain dates, so they are read and shown as UTC
const formatDay = (date, options) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(date));

export const formatShortDay = (date) => formatDay(date, { day: "numeric", month: "short" });
export const formatLongDay = (date) => formatDay(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const formatOrders = (count) => `${count} ${count === 1 ? "order" : "orders"}`;
