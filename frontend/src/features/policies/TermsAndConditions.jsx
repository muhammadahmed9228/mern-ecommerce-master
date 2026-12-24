import PolicyPage from "./components/PolicyPage";
import { policies } from "../../config/policies";

export default function TermsAndConditions() {
  return <PolicyPage policy={policies.terms} />;
}
