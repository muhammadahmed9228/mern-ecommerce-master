import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { getShippingPolicy } from "../../config/policies";
import { getShippingOptionsApi } from "../checkout/api/checkoutApi";
import PolicyPage from "./components/PolicyPage";

export default function ShippingPolicy() {
  const freeShippingThreshold = useSelector((state) => state.settings.freeShippingThreshold);
  const [shipping, setShipping] = useState(null);

  useEffect(() => {
    let active = true;
    getShippingOptionsApi()
      .then(({ data }) => {
        if (active) setShipping(data?.[0] || null);
      })
      .catch(() => {}); // The policy then refers to the checkout
    return () => {
      active = false;
    };
  }, []);

  return <PolicyPage policy={getShippingPolicy({ shipping, freeShippingThreshold })} />;
}
