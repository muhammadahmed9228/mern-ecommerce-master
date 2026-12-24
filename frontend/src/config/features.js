// Fallbacks used until the backend's /settings response arrives, or if it
// fails. Every other flag stays off until the backend confirms it. Flags are defined in
// backend/src/config/features.js.
export const defaultFeatures = {
  coupons: true,
  announcements: true,
};
