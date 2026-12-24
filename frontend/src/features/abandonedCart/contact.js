const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?\d{7,15}$/;

const toEmail = (value) => (EMAIL.test(value.trim()) ? value.trim() : "");
const toPhone = (value) => {
  const phone = value.replace(/[\s().-]/g, "");
  return PHONE.test(phone) ? phone : "";
};

// Only complete details, so half-typed ones are never sent
export const getContact = (email = "", phone = "") => ({
  email: toEmail(email),
  phone: toPhone(phone),
});
