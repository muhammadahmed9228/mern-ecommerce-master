import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  notice: null, // { message, isAdmin }, shown on the sign-in page
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (state, action) => {
      state.user = action.payload;
      state.notice = null;
      state.isAuthenticated = true;
      state.isLoading = false;
    },
    logoutSuccess: (state, action) => {
      if (action.payload?.notice) state.notice = action.payload.notice;
      state.user = null;
      state.isAuthenticated = false;
      state.isLoading = false;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
  },
});

export const { setCredentials, logoutSuccess, setLoading } = authSlice.actions;
export default authSlice.reducer;