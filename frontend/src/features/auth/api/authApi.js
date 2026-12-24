import apiClient from "../../../services/apiClient";

export const registerApi = (data) => apiClient.post("/auth/register", data);
export const loginApi = (data) => apiClient.post("/auth/login", data);
export const googleLoginApi = (token) => apiClient.post("/auth/google", { token });
export const logoutApi = () => apiClient.post("/auth/logout");
export const getMeApi = () => apiClient.get("/auth/me");
export const updateProfileApi = (data) => apiClient.patch("/auth/update-profile", data);
export const changePasswordApi = (data) => apiClient.post("/auth/change-password", data);
export const forgotPasswordApi = (data) => apiClient.post("/auth/forgot-password", data);
export const resetPasswordApi = (token, newPassword) =>
  apiClient.post(`/auth/reset-password/${encodeURIComponent(token)}`, { newPassword });
export const verifyEmailApi = (token) => apiClient.get(`/auth/verify-email/${token}`);
export const resendVerificationApi = (email) => apiClient.post("/auth/resend-verification", { email });
