import { initiatePaymentApi } from "./api/paymentsApi";
import { isCheckoutUrl } from "./paymentStatus";

// The provider's page where this order can be paid. It works for one hour.
export const getCheckoutUrl = async (orderNumber) => {
  const { data } = await initiatePaymentApi(orderNumber);
  if (!isCheckoutUrl(data?.checkoutUrl)) throw new Error("The payment page couldn't be opened. Please try again.");
  return data.checkoutUrl;
};
