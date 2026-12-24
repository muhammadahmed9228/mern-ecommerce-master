import PolicyPage from "./components/PolicyPage";
import { policies } from "../../config/policies";

export default function Disclaimer() {
  return <PolicyPage policy={policies.disclaimer} />;
}
