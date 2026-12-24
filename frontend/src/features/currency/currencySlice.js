import { createSlice } from "@reduxjs/toolkit";
import { BASE_CURRENCY, currencies } from "../../utils/formatPrice";

const STORAGE_KEY = "currency";

const loadCurrency = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return Object.hasOwn(currencies, saved ?? "") ? saved : BASE_CURRENCY;
  } catch {
    return BASE_CURRENCY;
  }
};

const currencySlice = createSlice({
  name: "currency",
  initialState: { selected: loadCurrency() },
  reducers: {
    selectCurrency: (state, action) => {
      state.selected = action.payload;
      try {
        localStorage.setItem(STORAGE_KEY, action.payload);
      } catch {
        // Storage is blocked: the choice lasts until the page is closed
      }
    },
  },
});

export const { selectCurrency } = currencySlice.actions;
export default currencySlice.reducer;
