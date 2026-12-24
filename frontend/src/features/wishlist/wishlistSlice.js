import { createSlice } from "@reduxjs/toolkit";

const wishlistSlice = createSlice({
  name: "wishlist",
  initialState: {
    ids: [], // Oldest first
    // Whose list `ids` is: null until loaded, then "guest" or a user id
    owner: null,
  },
  reducers: {
    setWishlist: (state, action) => {
      state.ids = action.payload.ids;
      state.owner = action.payload.owner;
    },
    addWishlistId: (state, action) => {
      if (!state.ids.includes(action.payload)) state.ids.push(action.payload);
    },
    removeWishlistId: (state, action) => {
      state.ids = state.ids.filter((id) => id !== action.payload);
    },
  },
});

export const { setWishlist, addWishlistId, removeWishlistId } = wishlistSlice.actions;
export default wishlistSlice.reducer;
