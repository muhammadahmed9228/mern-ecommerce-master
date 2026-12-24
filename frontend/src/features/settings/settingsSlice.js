import { createSlice } from "@reduxjs/toolkit";
import { defaultFeatures } from "../../config/features";

const settingsSlice = createSlice({
  name: "settings",
  initialState: {
    features: defaultFeatures,
    freeShippingThreshold: 0,
    bankTransferDiscount: 0,
    freeGift: null, // { minCartAmount, maxQuantityPerOrder, product }
    currencyRates: null, // What one unit of the store's currency is worth in each currency
    isLoaded: false, // True once the request finishes, even if it failed
  },
  reducers: {
    setSettings: (state, action) => {
      state.features = { ...defaultFeatures, ...action.payload?.features };
      state.freeShippingThreshold = action.payload?.freeShippingThreshold ?? 0;
      state.bankTransferDiscount = action.payload?.bankTransferDiscount ?? 0;
      state.freeGift = action.payload?.freeGift ?? null;
      state.currencyRates = action.payload?.currencyRates ?? null;
      state.isLoaded = true;
    },
    settingsFailed: (state) => {
      state.isLoaded = true;
    },
  },
});

export const { setSettings, settingsFailed } = settingsSlice.actions;
export default settingsSlice.reducer;
