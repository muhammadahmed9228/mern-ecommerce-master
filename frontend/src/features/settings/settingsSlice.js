import { createSlice } from "@reduxjs/toolkit";
import { defaultFeatures } from "../../config/features";

const settingsSlice = createSlice({
  name: "settings",
  initialState: {
    features: defaultFeatures,
    plan: null, // The backend's STORE_PLAN. Here it only picks the default design preset.
    freeShippingThreshold: 0,
    bankTransferDiscount: 0,
    freeGift: null, // { minCartAmount, maxQuantityPerOrder, product }
    currencyRates: null, // What one unit of the store's currency is worth in each currency
    onlinePaymentAvailable: false, // The feature is on and the server has the provider's keys
    isLoaded: false, // True once the request finishes, even if it failed
  },
  reducers: {
    setSettings: (state, action) => {
      state.features = { ...defaultFeatures, ...action.payload?.features };
      state.plan = action.payload?.plan ?? null;
      state.freeShippingThreshold = action.payload?.freeShippingThreshold ?? 0;
      state.bankTransferDiscount = action.payload?.bankTransferDiscount ?? 0;
      state.freeGift = action.payload?.freeGift ?? null;
      state.currencyRates = action.payload?.currencyRates ?? null;
      state.onlinePaymentAvailable = action.payload?.onlinePaymentAvailable === true;
      state.isLoaded = true;
    },
    settingsFailed: (state) => {
      state.isLoaded = true;
    },
  },
});

export const { setSettings, settingsFailed } = settingsSlice.actions;
export default settingsSlice.reducer;
