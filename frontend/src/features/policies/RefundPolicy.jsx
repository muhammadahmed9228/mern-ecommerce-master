import PolicyPage from "./components/PolicyPage";
import { policies } from "../../config/policies";

export default function RefundPolicy() {
  return <PolicyPage policy={policies.refund} />;
}
