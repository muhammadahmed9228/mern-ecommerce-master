import PolicyPage from "./components/PolicyPage";
import { policies } from "../../config/policies";

export default function ShippingPolicy() {
  return <PolicyPage policy={policies.shipping} />;
}
